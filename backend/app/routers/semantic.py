"""
Semantic Layer router:
  GET    /api/semantic/{datasource_id}
  PUT    /api/semantic/tables/{table_id}
  PUT    /api/semantic/columns/{column_id}
  POST   /api/semantic/relationships
  DELETE /api/semantic/relationships/{id}
"""
from fastapi import APIRouter, Depends, HTTPException, status, BackgroundTasks
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.db.database import get_db
from app.db.models.semantic import SemanticColumn, SemanticRelationship, SemanticTable
from app.dependencies.auth import get_current_user
from app.models.auth import UserRead
from app.models.connections import (
    ColumnRead,
    ColumnUpdate,
    RelationshipCreate,
    RelationshipRead,
    RelationshipUpdate,
    SchemaResponse,
    TableRead,
    TableUpdate,
    DataPreviewResponse,
)

router = APIRouter(prefix="/api/semantic", tags=["semantic"])


# ── Get full schema ───────────────────────────────────────────────────────────
@router.get("/{datasource_id}", response_model=SchemaResponse)
async def get_schema(
    datasource_id: str,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(
        select(SemanticTable)
        .where(SemanticTable.datasource_id == datasource_id)
        .options(selectinload(SemanticTable.columns))
        .order_by(SemanticTable.name)
    )
    tables = result.scalars().all()

    # Fetch relationships for all tables in this datasource
    table_ids = [t.id for t in tables]
    rels_result = await db.execute(
        select(SemanticRelationship).where(SemanticRelationship.from_table_id.in_(table_ids))
    )
    relationships = rels_result.scalars().all()

    return SchemaResponse(
        datasource_id=datasource_id,
        tables=[TableRead.model_validate(t) for t in tables],
        relationships=[RelationshipRead.model_validate(r) for r in relationships],
    )


# ── Update table (description / position) ────────────────────────────────────
@router.put("/tables/{table_id}", response_model=TableRead)
async def update_table(
    table_id: str,
    body: TableUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(
        select(SemanticTable)
        .where(SemanticTable.id == table_id)
        .options(selectinload(SemanticTable.columns))
    )
    tbl = result.scalar_one_or_none()
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")

    if body.description is not None:
        tbl.description = body.description
    if body.pos_x is not None:
        tbl.pos_x = body.pos_x
    if body.pos_y is not None:
        tbl.pos_y = body.pos_y

    await db.commit()
    await db.refresh(tbl)
    
    if body.description is not None:
        from app.db.database import AsyncSessionLocal
        from app.services.rag_indexer import index_columns_for_table
        async def _async_index():
            async with AsyncSessionLocal() as session:
                await index_columns_for_table(session, tbl.datasource_id, tbl.id)
        background_tasks.add_task(_async_index)

    return TableRead.model_validate(tbl)


# ── Update column description ─────────────────────────────────────────────────
@router.put("/columns/{column_id}", response_model=ColumnRead)
async def update_column(
    column_id: str,
    body: ColumnUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticColumn).where(SemanticColumn.id == column_id))
    col = result.scalar_one_or_none()
    if not col:
        raise HTTPException(status_code=404, detail="Column not found")

    col.description = body.description
    await db.commit()
    await db.refresh(col)

    from app.db.database import AsyncSessionLocal
    from app.services.rag_indexer import index_columns_for_table
    async def _async_index():
        async with AsyncSessionLocal() as session:
            # We need to fetch table to get datasource_id, or just look it up inside index_table if we modify index_table signature.
            # But col.table_id is known. Wait, index_table needs datasource_id. 
            pass # We'll do a quick fetch
            stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == col.table_id)
            res = await session.execute(stmt)
            ds_id = res.scalar_one_or_none()
            if ds_id:
                await index_columns_for_table(session, ds_id, col.table_id)
    background_tasks.add_task(_async_index)

    return ColumnRead.model_validate(col)


# ── Create relationship ───────────────────────────────────────────────────────
@router.post("/relationships", response_model=RelationshipRead, status_code=status.HTTP_201_CREATED)
async def create_relationship(
    body: RelationshipCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    rel = SemanticRelationship(
        from_table_id=body.from_table_id,
        from_column=body.from_column,
        to_table_id=body.to_table_id,
        to_column=body.to_column,
        relation_type=body.relation_type,
        description=body.description,
    )
    db.add(rel)
    await db.commit()
    await db.refresh(rel)

    from app.db.database import AsyncSessionLocal
    from app.services.rag_indexer import index_columns_for_table
    async def _async_index():
        async with AsyncSessionLocal() as session:
            stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == body.from_table_id)
            res = await session.execute(stmt)
            ds_id = res.scalar_one_or_none()
            if ds_id:
                await index_columns_for_table(session, ds_id, body.from_table_id)
    background_tasks.add_task(_async_index)

    return RelationshipRead.model_validate(rel)


# ── Update relationship ───────────────────────────────────────────────────────
@router.put("/relationships/{rel_id}", response_model=RelationshipRead)
async def update_relationship(
    rel_id: str,
    body: RelationshipUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticRelationship).where(SemanticRelationship.id == rel_id))
    rel = result.scalar_one_or_none()
    if not rel:
        raise HTTPException(status_code=404, detail="Relationship not found")

    if body.description is not None:
        rel.description = body.description
    if body.relation_type is not None:
        rel.relation_type = body.relation_type

    await db.commit()
    await db.refresh(rel)

    # Re-index for RAG context
    from app.db.database import AsyncSessionLocal
    from app.services.rag_indexer import index_columns_for_table
    async def _async_index():
        async with AsyncSessionLocal() as session:
            stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == rel.from_table_id)
            res = await session.execute(stmt)
            ds_id = res.scalar_one_or_none()
            if ds_id:
                await index_columns_for_table(session, ds_id, rel.from_table_id)
    background_tasks.add_task(_async_index)

    return RelationshipRead.model_validate(rel)


# ── Delete relationship ───────────────────────────────────────────────────────
@router.delete("/relationships/{rel_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_relationship(
    rel_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticRelationship).where(SemanticRelationship.id == rel_id))
    rel = result.scalar_one_or_none()
    if not rel:
        raise HTTPException(status_code=404, detail="Relationship not found")
    from_table_id = rel.from_table_id
    await db.delete(rel)
    await db.commit()

    from app.db.database import AsyncSessionLocal
    from app.services.rag_indexer import index_columns_for_table
    async def _async_index():
        async with AsyncSessionLocal() as session:
            stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == from_table_id)
            res = await session.execute(stmt)
            ds_id = res.scalar_one_or_none()
            if ds_id:
                await index_columns_for_table(session, ds_id, from_table_id)
    background_tasks.add_task(_async_index)


# ── Table Data Preview ────────────────────────────────────────────────────────
@router.get("/tables/{table_id}/preview", response_model=DataPreviewResponse)
async def preview_table_data(
    table_id: str,
    limit: int = 10,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    # 1. Fetch table to get its name and datasource 
    result = await db.execute(select(SemanticTable).where(SemanticTable.id == table_id))
    tbl = result.scalar_one_or_none()
    if not tbl:
        raise HTTPException(status_code=404, detail="Table not found")
    
    # 2. Fetch datasource with plain password
    from app.db.crud.datasource import datasource_crud
    ds_result = await datasource_crud.get_with_password(db, tbl.datasource_id)
    if not ds_result:
        raise HTTPException(status_code=404, detail="DataSource not found")
    ds, plain_pw = ds_result

    # 3. Setup connection dictionary for DuckDBService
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

    # 4. Handle files (duckdb engine)
    workspace_files = []
    if ds.engine == "duckdb":
        from app.db.crud.workspace_file import workspace_file_crud
        workspace_files = await workspace_file_crud.get_by_datasource(db, ds.id)

    # 5. Execute query using DuckDB context
    from app.services.duckdb_service import DuckDBService
    try:
        with DuckDBService.execution_context([ds_dict], workspace_files if ds.engine == "duckdb" else None) as conn:
            if ds.engine != "duckdb":
                schema_name = ds.schema_name or "public"
                fq_name = f'"{alias}"."{schema_name}"."{tbl.name}"'
                query = f"SELECT * FROM {fq_name} LIMIT {limit}"
            else:
                # For local files, the search_path set in execution_context handles 'public'
                query = f"SELECT * FROM \"{tbl.name}\" LIMIT {limit}"
            
            df = conn.execute(query).fetch_df()
            # Handle potential empty results
            if df.empty:
                return DataPreviewResponse(columns=[], rows=[])
            
            # Convert NaN to None for JSON compatibility
            import pandas as pd
            df = df.replace({pd.NA: None}).where(pd.notnull(df), None)
            
            return DataPreviewResponse(
                columns=df.columns.tolist(),
                rows=df.to_dict(orient="records")
            )
    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"Preview failed: {e}")
        raise HTTPException(status_code=500, detail=f"Failed to fetch data: {str(e)}")

