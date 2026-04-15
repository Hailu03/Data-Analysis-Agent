import logging
from sqlalchemy import select
from sqlalchemy.orm import selectinload
from app.db.database import AsyncSessionLocal
from app.db.models.semantic import (
    SemanticEmbedding, 
    SemanticColumn, 
    SemanticTable, 
    SemanticRelationship,
    SemanticMetric,
    SemanticCalculationGroup,
    SemanticCalculationItem,
    SemanticView
)
from app.db.crud.datasource import datasource_crud
from app.services.rag_indexer import get_embedder
from app.db.models.datasource import DataSource

logger = logging.getLogger(__name__)

class SchemaService:
    async def search_relevant_tables(self, datasource_id: str, question: str, limit: int = 50) -> list[str]:
        """Performs vector search to find candidate tables based on metadata similarity."""
        embedder = get_embedder()
        if not embedder:
            return []
            
        try:
            query_vector = embedder.embed_query(question)
        except Exception as e:
            logger.error(f"Failed to embed question for table search: {e}")
            return []

        async with AsyncSessionLocal() as session:
            # Search ONLY for table-level embeddings (column_id is None)
            stmt = (
                select(SemanticEmbedding.table_id)
                .where(
                    SemanticEmbedding.datasource_id == datasource_id,
                    SemanticEmbedding.column_id.is_(None)
                )
                .order_by(SemanticEmbedding.embedding.cosine_distance(query_vector))
                .limit(limit)
            )
            res = await session.execute(stmt)
            table_ids = res.scalars().all()
            
            if not table_ids:
                # If no table-level embeddings, return []. 
                # Node will decide what to do (e.g. fallback to all or log).
                return []
                
            # Fetch names of these tables
            stmt_names = select(SemanticTable.name).where(SemanticTable.id.in_(table_ids))
            res_names = await session.execute(stmt_names)
            return list(res_names.scalars().all())

    async def retrieve_context(self, datasource_id: str, question: str, relevant_tables: list[str]) -> str:
        embedder = get_embedder()
        if not embedder:
            return "No embedder configured. Cannot retrieve schema."
            
        try:
            query_vector = embedder.embed_query(question)
        except Exception as e:
            logger.error(f"Failed to embed question: {e}")
            return ""

        async with AsyncSessionLocal() as session:
            ds = await datasource_crud.get(session, datasource_id)
            schema_name = getattr(ds, "schema_name", None) if ds else None

            # 1. Resolve table IDs
            valid_table_ids = []
            if relevant_tables:
                stmt_t = select(SemanticTable.id).where(
                    SemanticTable.datasource_id == datasource_id,
                    SemanticTable.name.in_(relevant_tables)
                )
                res_t = await session.execute(stmt_t)
                valid_table_ids = res_t.scalars().all()

            # 2. Vector Search for columns
            stmt = select(SemanticEmbedding).where(SemanticEmbedding.datasource_id == datasource_id)
            if valid_table_ids:
                stmt = stmt.where(SemanticEmbedding.table_id.in_(valid_table_ids))
            
            stmt = stmt.order_by(SemanticEmbedding.embedding.cosine_distance(query_vector)).limit(15)
            res = await session.execute(stmt)
            embeddings = res.scalars().all()
            
            if not embeddings:
                return "No schema information found."
                
            table_ids = list(set([emb.table_id for emb in embeddings]))
            matched_col_ids = [emb.column_id for emb in embeddings]
            
            # 3. Fetch full table metadata
            stmt_tables = (
                select(SemanticTable)
                .options(selectinload(SemanticTable.columns))
                .where(SemanticTable.id.in_(table_ids))
            )
            res_tables = await session.execute(stmt_tables)
            tables = res_tables.scalars().all()
            
            stmt_rels = select(SemanticRelationship).where(
                SemanticRelationship.from_table_id.in_(table_ids),
                SemanticRelationship.to_table_id.in_(table_ids)
            )
            res_rels = await session.execute(stmt_rels)
            rels = res_rels.scalars().all()
            
            # 4. Format context string
            context_parts = []
            for t in tables:
                full_table_name = f"{schema_name}.{t.name}" if schema_name else t.name
                lines = [f"Table Name: {full_table_name}"]
                if t.description:
                    lines.append(f"Description: {t.description}")
                
                lines.append("Columns:")
                for c in t.columns:
                    if c.id in matched_col_ids or c.is_primary_key:
                        pk_flag = "[PRIMARY KEY]" if c.is_primary_key else ""
                        null_flag = "" if c.is_nullable else "[NOT NULL]"
                        desc = f"\n    - DESCRIPTION: {c.description}" if c.description else ""
                        modifiers = " ".join(filter(None, [pk_flag, null_flag]))
                        lines.append(f"  - {c.name} ({c.data_type}) {modifiers}{desc}")
                
                outgoing_rels = [r for r in rels if r.from_table_id == t.id]
                if outgoing_rels:
                    lines.append("Foreign Keys:")
                    for r in outgoing_rels:
                        to_t = next((tbl for tbl in tables if tbl.id == r.to_table_id), None)
                        to_name = to_t.name if to_t else r.to_table_id
                        full_to_name = f"{schema_name}.{to_name}" if schema_name else to_name
                        rel_desc = f" ({r.description})" if r.description else ""
                        lines.append(f"  - {r.from_column} -> {full_to_name}.{r.to_column} (Type: {r.relation_type}){rel_desc}")
                        
                context_parts.append("\n".join(lines))

            # 5. Fetch Metrics
            stmt_metrics = select(SemanticMetric).where(SemanticMetric.datasource_id == datasource_id)
            res_metrics = await session.execute(stmt_metrics)
            metrics = res_metrics.scalars().all()
            if metrics:
                metric_lines = ["\n--- AVAILABLE METRICS ---"]
                for m in metrics:
                    table_hint = ""
                    if m.table_id:
                        t = next((tbl for tbl in tables if tbl.id == m.table_id), None)
                        if t: table_hint = f" (Primary Table: {t.name})"
                    metric_lines.append(f"- Name: {m.name}{table_hint}")
                    metric_lines.append(f"  Description: {m.description}")
                    metric_lines.append(f"  Formula/Expression: {m.expression}")
                context_parts.append("\n".join(metric_lines))

            # 6. Check engine type to include Views or Calculation Groups
            stmt_ds = select(DataSource).where(DataSource.id == datasource_id)
            res_ds = await session.execute(stmt_ds)
            ds = res_ds.scalar_one_or_none()
            engine_str = (ds.engine or "DuckDB").lower() if ds else "duckdb"

            if engine_str == "powerbi":
                # For PowerBI, include Calculation Groups
                stmt_groups = (
                    select(SemanticCalculationGroup)
                    .options(selectinload(SemanticCalculationGroup.items))
                    .where(SemanticCalculationGroup.datasource_id == datasource_id)
                )
                res_groups = await session.execute(stmt_groups)
                groups = res_groups.scalars().all()
                if groups:
                    calc_lines = ["\n--- CALCULATION GROUPS ---"]
                    calc_lines.append("Use these templates to transform measurements (replace {{METRIC}} with the actual metric formula).")
                    for g in groups:
                        calc_lines.append(f"Group: {g.name} - {g.description}")
                        for item in g.items:
                            calc_lines.append(f"  * {item.name}: {item.expression}")
                    context_parts.append("\n".join(calc_lines))
            else:
                # For SQL engines (Postgres, DuckDB, etc.), include Views
                stmt_views = select(SemanticView).where(SemanticView.datasource_id == datasource_id)
                res_views = await session.execute(stmt_views)
                views = res_views.scalars().all()
                if views:
                    view_lines = ["\n--- VIEWS ---"]
                    for v in views:
                        view_lines.append(f"View: {v.name} - {v.description}")
                        view_lines.append(f"  Query: {v.query}")
                    context_parts.append("\n".join(view_lines))

            logger.info(f"Retrieved schema for datasource {datasource_id}: {context_parts}")
                
            return "\n\n---\n\n".join(context_parts)
