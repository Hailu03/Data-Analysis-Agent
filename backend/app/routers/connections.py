"""
Connections router:
  POST   /api/connections/test
  GET    /api/connections
  POST   /api/connections
  DELETE /api/connections/{id}
  POST   /api/connections/{id}/introspect
"""
import time
import logging
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy import text
from sqlalchemy.ext.asyncio import AsyncSession, create_async_engine

from app.db.crud.datasource import DataSourceCreate as CRUDCreate
from app.db.crud.datasource import datasource_crud
from app.db.database import get_db
from app.db.models.semantic import SemanticColumn, SemanticTable, SemanticRelationship
from app.dependencies.auth import get_current_user
from app.services.duckdb_service import DuckDBService
from app.models.auth import UserRead
from app.models.connections import (
    ConnectionTestRequest,
    ConnectionTestResult,
    DataSourceCreate,
    DataSourceRead,
    SchemaResponse,
    TableRead,
    ColumnRead,
    RelationshipRead,
)

router = APIRouter(prefix="/api/connections", tags=["connections"])
logger = logging.getLogger(__name__)

_DRIVER_MAP = {
    "postgres": "postgresql+asyncpg",
    "mysql": "mysql+aiomysql",
}


def _build_test_url(req: ConnectionTestRequest) -> str:
    driver = _DRIVER_MAP.get(req.engine, "postgresql+asyncpg")
    ssl_arg = "?ssl=require" if req.ssl else ""
    return f"{driver}://{req.username}:{req.plain_password}@{req.host}:{req.port}/{req.database}{ssl_arg}"


# ── Test connection ───────────────────────────────────────────────────────────
@router.post("/test", response_model=ConnectionTestResult)
async def test_connection(
    body: ConnectionTestRequest,
    _: UserRead = Depends(get_current_user),
):
    ds_dict = body.model_dump()
    ds_dict["plain_password"] = body.plain_password
    
    t0 = time.monotonic()
    try:
        if body.engine.lower() == "powerbi":
            from app.services.powerbi_service import PowerBIService
            tenant_id = body.host
            client_id = body.username
            client_secret = body.plain_password
            await PowerBIService.get_access_token(tenant_id, client_id, client_secret)
        elif body.engine.lower() == "bigquery":
            from google.cloud import bigquery
            import json
            key_info = json.loads(body.plain_password)
            client = bigquery.Client.from_service_account_info(key_info)
            client.list_datasets(limit=1)
        elif body.engine.lower() == "snowflake":
            import snowflake.connector
            ctx = snowflake.connector.connect(
                user=body.username, password=body.plain_password, account=body.host,
                warehouse=body.extra_params.get("warehouse") if body.extra_params else None,
                database=body.database, schema=body.schema_name
            )
            ctx.close()
        else:
            with DuckDBService.execution_context([ds_dict]) as conn:
                conn.execute("SELECT 1")
            
        latency = round((time.monotonic() - t0) * 1000, 1)
        return ConnectionTestResult(success=True, latency_ms=latency)
    except Exception as exc:
        return ConnectionTestResult(success=False, error=str(exc))


# ── List connections ──────────────────────────────────────────────────────────
@router.get("", response_model=list[DataSourceRead])
async def list_connections(
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    items = await datasource_crud.list_all(db)
    return [DataSourceRead.model_validate(ds) for ds in items]


# ── Save connection ───────────────────────────────────────────────────────────
@router.post("", response_model=DataSourceRead, status_code=status.HTTP_201_CREATED)
async def save_connection(
    body: DataSourceCreate,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    ds = await datasource_crud.create(
        db,
        obj_in=CRUDCreate(**body.model_dump()),
    )
    return DataSourceRead.model_validate(ds)


# ── Update connection ─────────────────────────────────────────────────────────
@router.put("/{ds_id}", response_model=DataSourceRead)
async def update_connection(
    ds_id: str,
    body: DataSourceCreate,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    ds = await datasource_crud.get(db, ds_id)
    if not ds:
        raise HTTPException(status_code=404, detail="Connection not found")
        
    ds.name = body.name
    ds.engine = body.engine
    ds.host = body.host
    ds.port = body.port
    ds.database = body.database
    ds.schema_name = body.schema_name
    ds.username = body.username
    ds.extra_params = body.extra_params
    ds.ssl = body.ssl
    ds.instructions = body.instructions
    ds.sql_samples = body.sql_samples
    
    if body.plain_password:
        from app.db.crud.datasource import encrypt_password
        ds.encrypted_password = encrypt_password(body.plain_password)
    
    await db.commit()
    await db.refresh(ds)
    # dispose_engine no longer needed as we use DuckDB memory sessions
    return DataSourceRead.model_validate(ds)


# ── Add SQL Sample ────────────────────────────────────────────────────────────
@router.post("/{ds_id}/sql-samples", response_model=DataSourceRead)
async def add_sql_sample(
    ds_id: str,
    body: dict, # {question: str, sql: str}
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    ds = await datasource_crud.get(db, ds_id)
    if not ds:
        raise HTTPException(status_code=404, detail="Connection not found")
        
    samples = ds.sql_samples or []
    # Avoid duplicates
    if not any(s.get("question") == body.get("question") for s in samples):
        samples.append({
            "question": body.get("question"),
            "sql": body.get("sql")
        })
        ds.sql_samples = samples
        await db.commit()
        await db.refresh(ds)
        
    return DataSourceRead.model_validate(ds)


# ── Delete connection ─────────────────────────────────────────────────────────
@router.delete("/{ds_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_connection(
    ds_id: str,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    ds = await datasource_crud.get(db, ds_id)
    if not ds:
        raise HTTPException(status_code=404, detail="Connection not found")
    await datasource_crud.remove(db, id=ds_id)


# ── Introspect schema ─────────────────────────────────────────────────────────
@router.post("/{ds_id}/introspect", response_model=SchemaResponse)
async def introspect_schema(
    ds_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await datasource_crud.get_with_password(db, ds_id)
    if not result:
        raise HTTPException(status_code=404, detail="Connection not found")
    ds, plain_pw = result

    workspace_files = []
    if ds.engine.lower() in ["duckdb", "workspace"]:
        from app.db.crud.workspace_file import workspace_file_crud
        workspace_files = await workspace_file_crud.get_by_datasource(db, ds_id)
    
    # Wipe existing tables for this datasource (re-introspect)
    from sqlalchemy import delete as sa_delete
    await db.execute(sa_delete(SemanticTable).where(SemanticTable.datasource_id == ds_id))
    await db.commit()

    tables_out: list[TableRead] = []
    rels_out: list[RelationshipRead] = []
    
    # Dictionaries to map names to instantiated models for FK resolution later
    table_map = {}
    col_map = {}

    x, y = 50.0, 50.0

    ds_dict = {
        "engine": ds.engine,
        "name": ds.name,
        "host": ds.host,
        "port": ds.port,
        "username": ds.username,
        "plain_password": plain_pw,
        "database": ds.database,
        "ssl": ds.ssl,
    }
    alias = ds.name.replace(" ", "_").lower()

    # ── Power BI Introspection ──────────────────────────────────────────
    if ds.engine.lower() == "powerbi":
        from app.services.powerbi_service import PowerBIService
        try:
            workspace_id = ds.extra_params.get("workspace_id") if ds.extra_params else ds.port
            dataset_id = ds.extra_params.get("dataset_id") if ds.extra_params else ds.database
            tenant_id = ds.host
            client_id = ds.username
            client_secret = plain_pw
            
            token = await PowerBIService.get_access_token(tenant_id, client_id, client_secret)
            schema = await PowerBIService.introspect_schema(workspace_id, dataset_id, token)
            
            for tname, columns in schema.items():
                sem_table = SemanticTable(datasource_id=ds_id, name=tname, pos_x=x, pos_y=y)
                db.add(sem_table)
                await db.flush()
                table_map[tname] = sem_table
                
                cols_out = []
                for col in columns:
                    sem_col = SemanticColumn(
                        table_id=sem_table.id,
                        name=col["name"],
                        data_type=col["type"],
                        description="",
                        is_primary_key=False,
                        is_nullable=True
                    )
                    db.add(sem_col)
                    await db.flush()
                    cols_out.append(ColumnRead.model_validate(sem_col))
                
                tables_out.append(TableRead(
                    id=sem_table.id, name=sem_table.name, description="",
                    pos_x=sem_table.pos_x, pos_y=sem_table.pos_y, columns=cols_out
                ))
                x += 320
                if x > 1200: x = 50; y += 260
        except Exception as e:
            logger.error(f"Power BI introspection failed: {e}")
            raise HTTPException(status_code=500, detail=str(e))
    elif ds.engine.lower() == "bigquery":
        from google.cloud import bigquery
        import json
        try:
            key_info = json.loads(plain_pw)
            client = bigquery.Client.from_service_account_info(key_info)
            dataset_id = f"{client.project}.{ds.database}"
            tables = client.list_tables(dataset_id)
            
            for table_item in tables:
                t_full = client.get_table(table_item.reference)
                sem_table = SemanticTable(datasource_id=ds_id, name=t_full.table_id, pos_x=x, pos_y=y)
                db.add(sem_table)
                await db.flush()
                table_map[t_full.table_id] = sem_table
                
                cols_out = []
                for field in t_full.schema:
                    sem_col = SemanticColumn(
                        table_id=sem_table.id, name=field.name, data_type=field.field_type,
                        is_primary_key=False, is_nullable=field.is_nullable
                    )
                    db.add(sem_col)
                    await db.flush()
                    cols_out.append(ColumnRead.model_validate(sem_col))
                
                tables_out.append(TableRead(
                    id=sem_table.id, name=sem_table.name, description=t_full.description or "",
                    pos_x=sem_table.pos_x, pos_y=sem_table.pos_y, columns=cols_out
                ))
                x += 320
                if x > 1200: x = 50; y += 260
        except Exception as e:
            logger.error(f"BigQuery introspection failed: {e}")
            raise HTTPException(status_code=500, detail=str(e))
    elif ds.engine.lower() == "snowflake":
        import snowflake.connector
        try:
            ctx = snowflake.connector.connect(
                user=ds.username, password=plain_pw, account=ds.host,
                warehouse=ds.extra_params.get("warehouse") if ds.extra_params else None,
                database=ds.database, schema=ds.schema_name
            )
            cursor = ctx.cursor()
            cursor.execute(f"SHOW TABLES IN SCHEMA {ds.database}.{ds.schema_name}")
            table_rows = cursor.fetchall()
            
            for row in table_rows:
                tname = row[1] # Table name is usually index 1
                sem_table = SemanticTable(datasource_id=ds_id, name=tname, pos_x=x, pos_y=y)
                db.add(sem_table)
                await db.flush()
                table_map[tname] = sem_table
                
                # Fetch columns for this table
                cursor.execute(f"SHOW COLUMNS IN TABLE {ds.database}.{ds.schema_name}.{tname}")
                col_rows = cursor.fetchall()
                cols_out = []
                for c_row in col_rows:
                    # c_row: [table_name, column_name, data_type, is_nullable, ...]
                    cname = c_row[2]
                    ctype = c_row[3]
                    sem_col = SemanticColumn(
                        table_id=sem_table.id, name=cname, data_type=ctype,
                        is_primary_key=False, is_nullable=True
                    )
                    db.add(sem_col)
                    await db.flush()
                    cols_out.append(ColumnRead.model_validate(sem_col))
                
                tables_out.append(TableRead(
                    id=sem_table.id, name=sem_table.name, description="",
                    pos_x=sem_table.pos_x, pos_y=sem_table.pos_y, columns=cols_out
                ))
                x += 320
                if x > 1200: x = 50; y += 260
            ctx.close()
        except Exception as e:
            logger.error(f"Snowflake introspection failed: {e}")
            raise HTTPException(status_code=500, detail=str(e))
    else:
        # DuckDB / Workspace Introspection
        with DuckDBService.execution_context([ds_dict], workspace_files if ds.engine.lower() in ["duckdb", "workspace"] else None) as conn:
            if ds.engine.lower() not in ["duckdb", "workspace"]:
                schema_filter = ds.schema_name or "public"
                table_query = f"SELECT table_name FROM information_schema.tables WHERE table_catalog = '{alias}' AND table_schema = '{schema_filter}'"
                table_names = [r[0] for r in conn.execute(table_query).fetchall()]
            else:
                table_names = [f.table_name for f in workspace_files]
            
            for tname in table_names:
                sem_table = SemanticTable(
                    datasource_id=ds_id,
                    name=tname,
                    pos_x=x,
                    pos_y=y,
                )
                db.add(sem_table)
                await db.flush()
                
                table_map[tname] = sem_table
                col_map[sem_table.id] = {}
    
                # Introspect columns
                if ds.engine.lower() in ["duckdb", "workspace"]:
                    col_data = conn.execute(f"PRAGMA table_info(public.\"{tname}\")").fetchall()
                else:
                    schema_filter = ds.schema_name or "public"
                    fq_name = f'"{alias}"."{schema_filter}"."{tname}"'
                    col_data = conn.execute(f"PRAGMA table_info({fq_name})").fetchall()
                    
                col_infos = [{"name": c[1], "type": c[2], "nullable": c[3] == 0, "is_pk": c[5] == 1} for c in col_data]
    
                cols_out: list[ColumnRead] = []
                for col in col_infos:
                    sem_col = SemanticColumn(
                        table_id=sem_table.id,
                        name=col["name"],
                        data_type=str(col["type"]),
                        is_primary_key=col["is_pk"],
                        is_nullable=col["nullable"],
                    )
                    db.add(sem_col)
                    await db.flush()
                    
                    col_map[sem_table.id][col["name"]] = sem_col
                    cols_out.append(ColumnRead.model_validate(sem_col))
    
                tables_out.append(TableRead(
                    id=sem_table.id,
                    name=sem_table.name,
                    description=sem_table.description,
                    pos_x=sem_table.pos_x,
                    pos_y=sem_table.pos_y,
                    columns=cols_out,
                ))
                # Spread nodes in a grid
                x += 320
                if x > 1200:
                    x = 50
                    y += 260
            
            # ── Introspect Foreign Keys ──────────────────────────────────────────
            if ds.engine != "duckdb":
                schema_filter = ds.schema_name or "public"
                fk_query = ""
                
                if ds.engine in ["postgres", "postgresql"]:
                    fk_query = f"""
                        SELECT
                            kcu.table_name AS from_table,
                            kcu.column_name AS from_col,
                            ccu.table_name AS to_table,
                            ccu.column_name AS to_col
                        FROM "{alias}".information_schema.table_constraints AS tc
                        JOIN "{alias}".information_schema.key_column_usage AS kcu
                          ON tc.constraint_name = kcu.constraint_name
                          AND tc.table_schema = kcu.table_schema
                        JOIN "{alias}".information_schema.constraint_column_usage AS ccu
                          ON tc.constraint_name = ccu.constraint_name
                          AND tc.table_schema = ccu.table_schema
                        WHERE tc.constraint_type = 'FOREIGN KEY'
                          AND tc.table_schema = '{schema_filter}'
                    """
                elif ds.engine == "mysql":
                    fk_query = f"""
                        SELECT 
                            TABLE_NAME AS from_table, 
                            COLUMN_NAME AS from_col, 
                            REFERENCED_TABLE_NAME AS to_table, 
                            REFERENCED_COLUMN_NAME AS to_col 
                        FROM "{alias}".information_schema.KEY_COLUMN_USAGE 
                        WHERE REFERENCED_TABLE_SCHEMA = '{schema_filter}' 
                          AND TABLE_SCHEMA = '{schema_filter}'
                          AND REFERENCED_TABLE_NAME IS NOT NULL
                    """
                    
                if fk_query:
                    try:
                        fks = conn.execute(fk_query).fetchall()
                        for fk in fks:
                            f_table_name, f_col_name, t_table_name, t_col_name = fk
                            
                            f_table = table_map.get(f_table_name)
                            t_table = table_map.get(t_table_name)
                            
                            if f_table and t_table:
                                f_col = col_map[f_table.id].get(f_col_name)
                                t_col = col_map[t_table.id].get(t_col_name)
                                
                                if f_col and t_col:
                                    rel = SemanticRelationship(
                                        from_table_id=f_table.id,
                                        from_column=f_col.name,
                                        to_table_id=t_table.id,
                                        to_column=t_col.name,
                                        relation_type="FK"
                                    )
                                    db.add(rel)
                                    await db.flush()
                                    rels_out.append(RelationshipRead.model_validate(rel))
                    except Exception as e:
                        logger.error(f"FK discovery failed: {e}")   
        await db.commit()

    # Trigger async background task to re-index all semantic documents for RAG
    from app.tasks.semantic import index_datasource_task
    from app.routers.semantic import sync_mdl_background
    index_datasource_task.delay(ds_id)
    background_tasks.add_task(sync_mdl_background, ds_id, db)

    return SchemaResponse(datasource_id=ds_id, tables=tables_out, relationships=rels_out)
