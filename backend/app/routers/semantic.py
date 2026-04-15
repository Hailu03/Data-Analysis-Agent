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
from app.services.wren_compiler import wren_compiler

from app.db.database import get_db
from app.db.models.semantic import (
    SemanticColumn, 
    SemanticRelationship, 
    SemanticTable,
    SemanticMetric,
    SemanticCalculationGroup,
    SemanticCalculationItem,
    SemanticView
)
from app.tasks.semantic import index_table_task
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
    MetricRead,
    MetricCreate,
    MetricUpdate,
    CalculationGroupRead,
    CalculationGroupCreate,
    CalculationGroupUpdate,
    CalculationItemCreate,
    CalculationItemRead,
    CalculationItemUpdate,
    ViewRead,
    ViewCreate,
    ViewUpdate,
)

router = APIRouter(prefix="/api/semantic", tags=["semantic"])

async def sync_mdl_background(datasource_id: str, db: AsyncSession):
    """Helper to compile and deploy MDL in the background."""
    try:
        mdl = await wren_compiler.compile_datasource_to_mdl(db, datasource_id)
        await wren_compiler.deploy_to_wren(mdl)
    except Exception as e:
        import logging
        logging.getLogger(__name__).error(f"MDL Sync failed: {e}")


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

    # Fetch metrics
    metrics_result = await db.execute(
        select(SemanticMetric).where(SemanticMetric.datasource_id == datasource_id)
    )
    metrics = metrics_result.scalars().all()

    # Fetch calculation groups
    groups_result = await db.execute(
        select(SemanticCalculationGroup)
        .where(SemanticCalculationGroup.datasource_id == datasource_id)
        .options(selectinload(SemanticCalculationGroup.items))
    )
    groups = groups_result.scalars().all()

    # Fetch views
    views_result = await db.execute(
        select(SemanticView).where(SemanticView.datasource_id == datasource_id)
    )
    views = views_result.scalars().all()

    return SchemaResponse(
        datasource_id=datasource_id,
        tables=[TableRead.model_validate(t) for t in tables],
        relationships=[RelationshipRead.model_validate(r) for r in relationships],
        metrics=[MetricRead.model_validate(m) for m in metrics],
        calculation_groups=[CalculationGroupRead.model_validate(g) for g in groups],
        views=[ViewRead.model_validate(v) for v in views],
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
        index_table_task.delay(tbl.datasource_id, tbl.id)
    
    # Sync MDL to Wren
    background_tasks.add_task(sync_mdl_background, tbl.datasource_id, db)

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

    if body.description is not None:
        col.description = body.description
    if body.is_primary_key is not None:
        col.is_primary_key = body.is_primary_key

    await db.commit()
    await db.refresh(col)

    # We need to fetch table to get datasource_id
    stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == col.table_id)
    res = await db.execute(stmt)
    ds_id = res.scalar_one_or_none()
    
    if ds_id:
        index_table_task.delay(ds_id, col.table_id)
        background_tasks.add_task(sync_mdl_background, ds_id, db)

    return ColumnRead.model_validate(col)


# ── Create relationship ───────────────────────────────────────────────────────
@router.post("/relationships", response_model=RelationshipRead, status_code=status.HTTP_201_CREATED)
async def create_relationship(
    body: RelationshipCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
) -> RelationshipRead:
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

    from app.tasks.semantic import index_table_task
    stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == body.from_table_id)
    res = await db.execute(stmt)
    ds_id = res.scalar_one_or_none()
    if ds_id:
        index_table_task.delay(ds_id, body.from_table_id)
        background_tasks.add_task(sync_mdl_background, ds_id, db)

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
    from app.tasks.semantic import index_table_task
    stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == rel.from_table_id)
    res = await db.execute(stmt)
    ds_id = res.scalar_one_or_none()
    if ds_id:
        index_table_task.delay(ds_id, rel.from_table_id)
        background_tasks.add_task(sync_mdl_background, ds_id, db)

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

    from app.tasks.semantic import index_table_task
    stmt = select(SemanticTable.datasource_id).where(SemanticTable.id == from_table_id)
    res = await db.execute(stmt)
    ds_id = res.scalar_one_or_none()
    if ds_id:
        index_table_task.delay(ds_id, from_table_id)
        background_tasks.add_task(sync_mdl_background, ds_id, db)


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


# ── Metrics CRUD ──────────────────────────────────────────────────────────────
@router.post("/metrics", response_model=MetricRead, status_code=status.HTTP_201_CREATED)
async def create_metric(
    body: MetricCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    metric = SemanticMetric(
        datasource_id=body.datasource_id,
        table_id=body.table_id,
        name=body.name,
        description=body.description,
        expression=body.expression,
        format_type=body.format_type,
    )
    db.add(metric)
    await db.commit()
    await db.refresh(metric)
    background_tasks.add_task(sync_mdl_background, body.datasource_id, db)
    return MetricRead.model_validate(metric)


@router.put("/metrics/{metric_id}", response_model=MetricRead)
async def update_metric(
    metric_id: str,
    body: MetricUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticMetric).where(SemanticMetric.id == metric_id))
    metric = result.scalar_one_or_none()
    if not metric:
        raise HTTPException(status_code=404, detail="Metric not found")

    if body.name is not None:
        metric.name = body.name
    if body.description is not None:
        metric.description = body.description
    if body.expression is not None:
        metric.expression = body.expression
    if body.format_type is not None:
        metric.format_type = body.format_type

    await db.commit()
    await db.refresh(metric)
    background_tasks.add_task(sync_mdl_background, metric.datasource_id, db)
    return MetricRead.model_validate(metric)


@router.delete("/metrics/{metric_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_metric(
    metric_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticMetric).where(SemanticMetric.id == metric_id))
    metric = result.scalar_one_or_none()
    if not metric:
        raise HTTPException(status_code=404, detail="Metric not found")
    ds_id = metric.datasource_id
    await db.delete(metric)
    await db.commit()
    background_tasks.add_task(sync_mdl_background, ds_id, db)


# ── Calculation Groups CRUD ───────────────────────────────────────────────────
@router.post("/calculation-groups", response_model=CalculationGroupRead, status_code=status.HTTP_201_CREATED)
async def create_calculation_group(
    body: CalculationGroupCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    group = SemanticCalculationGroup(
        datasource_id=body.datasource_id,
        name=body.name,
        description=body.description,
    )
    db.add(group)
    await db.commit()
    await db.refresh(group)
    background_tasks.add_task(sync_mdl_background, body.datasource_id, db)
    return CalculationGroupRead.model_validate(group)


@router.put("/calculation-groups/{group_id}", response_model=CalculationGroupRead)
async def update_calculation_group(
    group_id: str,
    body: CalculationGroupUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(
        select(SemanticCalculationGroup)
        .where(SemanticCalculationGroup.id == group_id)
        .options(selectinload(SemanticCalculationGroup.items))
    )
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")

    if body.name is not None:
        group.name = body.name
    if body.description is not None:
        group.description = body.description

    await db.commit()

    # Full reload to ensure items are present in the response
    final_stmt = (
        select(SemanticCalculationGroup)
        .where(SemanticCalculationGroup.id == group_id)
        .options(selectinload(SemanticCalculationGroup.items))
    )
    final_res = await db.execute(final_stmt)
    group = final_res.scalar_one_or_none()

    background_tasks.add_task(sync_mdl_background, group.datasource_id, db)
    return CalculationGroupRead.model_validate(group)


@router.post("/calculation-groups/{group_id}/items", response_model=CalculationItemRead, status_code=status.HTTP_201_CREATED)
async def add_calculation_item(
    group_id: str,
    body: CalculationItemCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    # Verify group exists
    res = await db.execute(select(SemanticCalculationGroup).where(SemanticCalculationGroup.id == group_id))
    if not res.scalar_one_or_none():
        raise HTTPException(status_code=404, detail="Group not found")

    item = SemanticCalculationItem(
        group_id=group_id,
        name=body.name,
        description=body.description,
        expression=body.expression,
    )
    db.add(item)
    await db.commit()
    await db.refresh(item)
    
    # We need datasource_id from group
    res_g = await db.execute(select(SemanticCalculationGroup.datasource_id).where(SemanticCalculationGroup.id == group_id))
    ds_id = res_g.scalar_one_or_none()
    if ds_id:
        background_tasks.add_task(sync_mdl_background, ds_id, db)

    return CalculationItemRead.model_validate(item)


@router.delete("/calculation-groups/{group_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_calculation_group(
    group_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticCalculationGroup).where(SemanticCalculationGroup.id == group_id))
    group = result.scalar_one_or_none()
    if not group:
        raise HTTPException(status_code=404, detail="Group not found")
    ds_id = group.datasource_id
    await db.delete(group)
    await db.commit()
    background_tasks.add_task(sync_mdl_background, ds_id, db)


@router.delete("/calculation-items/{item_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_calculation_item(
    item_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(
        select(SemanticCalculationItem)
        .where(SemanticCalculationItem.id == item_id)
        .options(selectinload(SemanticCalculationItem.group))
    )
    item = result.scalar_one_or_none()
    if not item:
        raise HTTPException(status_code=404, detail="Item not found")
    
    ds_id = item.group.datasource_id
    await db.delete(item)
    await db.commit()
    background_tasks.add_task(sync_mdl_background, ds_id, db)


# ── Views ─────────────────────────────────────────────────────────────
@router.post("/views", response_model=ViewRead, status_code=status.HTTP_201_CREATED)
async def create_view(
    body: ViewCreate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    pv = SemanticView(**body.model_dump())
    db.add(pv)
    await db.commit()
    await db.refresh(pv)
    
    background_tasks.add_task(sync_mdl_background, pv.datasource_id, db)
    return pv

@router.put("/views/{view_id}", response_model=ViewRead)
async def update_view(
    view_id: str,
    body: ViewUpdate,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticView).where(SemanticView.id == view_id))
    pv = result.scalar_one_or_none()
    if not pv:
        raise HTTPException(status_code=404, detail="View not found")

    update_data = body.model_dump(exclude_unset=True)
    for key, value in update_data.items():
        setattr(pv, key, value)

    await db.commit()
    await db.refresh(pv)
    
    background_tasks.add_task(sync_mdl_background, pv.datasource_id, db)
    return pv

@router.delete("/views/{view_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_view(
    view_id: str,
    background_tasks: BackgroundTasks,
    db: AsyncSession = Depends(get_db),
    _: UserRead = Depends(get_current_user),
):
    result = await db.execute(select(SemanticView).where(SemanticView.id == view_id))
    pv = result.scalar_one_or_none()
    if not pv:
        raise HTTPException(status_code=404, detail="View not found")

    datasource_id = pv.datasource_id
    await db.delete(pv)
    await db.commit()
    
    background_tasks.add_task(sync_mdl_background, datasource_id, db)

