import logging
import httpx
import json
import os
from typing import Dict, List, Any
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.orm import selectinload

from app.core.config import settings
from app.db.models.semantic import SemanticTable, SemanticColumn, SemanticRelationship, SemanticMetric, SemanticView
from app.db.models.datasource import DataSource

logger = logging.getLogger(__name__)

class WrenCompiler:
    def __init__(self):
        self.wren_url = settings.wren_engine_url

    def _map_to_wren_datasource(self, engine_str: str) -> str:
        """Map generic engine name to Wren Engine supported DataSource enum"""
        if not engine_str:
            return "DUCKDB"
        e = str(engine_str).lower()
        if "postgres" in e: return "POSTGRES"
        if "mysql" in e: return "MYSQL"
        if "bigquery" in e: return "BIGQUERY"
        if "snowflake" in e: return "SNOWFLAKE"
        if "mssql" in e: return "MSSQL"
        if "oracle" in e: return "ORACLE"
        if "clickhouse" in e: return "CLICKHOUSE"
        if "trino" in e: return "TRINO"
        return "DUCKDB"

    async def compile_datasource_to_mdl(self, db: AsyncSession, datasource_id: str) -> Dict[str, Any]:
        """
        Gathers all semantic metadata for a datasource and converts it to Wren MDL JSON.
        """
        # Fetch DataSource for catalog/schema defaults
        stmt_ds = select(DataSource).where(DataSource.id == datasource_id)
        res_ds = await db.execute(stmt_ds)
        ds = res_ds.scalar_one_or_none()
        if not ds:
            raise ValueError(f"DataSource {datasource_id} not found")

        # Fetch all tables with columns
        stmt_tables = (
            select(SemanticTable)
            .where(SemanticTable.datasource_id == datasource_id)
            .options(selectinload(SemanticTable.columns))
        )
        res_tables = await db.execute(stmt_tables)
        tables = res_tables.scalars().all()

        # Fetch all relationships
        stmt_rel = select(SemanticRelationship).where(SemanticRelationship.from_table_id.in_([t.id for t in tables]))
        res_rel = await db.execute(stmt_rel)
        relationships = res_rel.scalars().all()

        # Fetch all metrics
        stmt_metrics = select(SemanticMetric).where(SemanticMetric.datasource_id == datasource_id)
        res_metrics = await db.execute(stmt_metrics)
        metrics = res_metrics.scalars().all()

        # Fetch all views
        stmt_views = select(SemanticView).where(SemanticView.datasource_id == datasource_id)
        res_views = await db.execute(stmt_views)
        views = res_views.scalars().all()

        # Build MDL Full Skeleton
        ds_engine = getattr(ds, "engine", "DUCKDB")
        alias = ds.name.replace(" ", "_").lower()
        mdl = {
            "$schema": "https://raw.githubusercontent.com/Canner/WrenAI/main/wren-mdl/mdl.schema.json",
            "catalog": alias,
            "schema": ds.schema_name or "public",
            "dataSource": self._map_to_wren_datasource(ds_engine),
            "sampleDataFolder": "data",
            "models": [],
            "relationships": [],
            "metrics": [],
            "views": [],
            "enumDefinitions": []
        }

        # 1. Prepare table mapping
        table_id_to_name = {table.id: table.name for table in tables}

        # 2. Relationships & Relationship Columns Mapping
        mdl["relationships"] = []
        relationships_columns_map = {}
        for rel in relationships:
            to_table_stmt = select(SemanticTable.name).where(SemanticTable.id == rel.to_table_id)
            to_table_res = await db.execute(to_table_stmt)
            to_name = to_table_res.scalar_one_or_none()
            
            if to_name:
                from_name = table_id_to_name.get(rel.from_table_id)
                rel_name = f"rel_{str(rel.id).replace('-', '')[:8]}"
                mdl["relationships"].append({
                    "name": rel_name,
                    "models": [from_name, to_name],
                    "joinType": self._map_relation_type(rel.relation_type),
                    "condition": f"{from_name}.{rel.from_column} = {to_name}.{rel.to_column}",
                    "properties": {}
                })
                
                # Tạo Relationship column cho from_table (MANY side) trỏ tới to_table (ONE side)
                to_alias = to_name.replace('dim_', '').replace('fact_', '').rstrip('s')
                if rel.from_table_id not in relationships_columns_map:
                    relationships_columns_map[rel.from_table_id] = []
                relationships_columns_map[rel.from_table_id].append({
                    "name": to_alias,
                    "type": to_name,
                    "relationship": rel_name,
                    "properties": {
                        "displayName": f"Thông tin {to_alias.capitalize()}",
                        "description": f"Quan hệ trỏ tới bảng {to_name}"
                    }
                })

                # Tạo Relationship column ngược lại cho to_table (ONE side) trỏ ngược về from_table (MANY side)
                from_alias = from_name.replace('dim_', '').replace('fact_', '')
                # Nếu là MANY side (ví dụ: contracts) thì thường là list nhìu, cứ thêm hậu tố "s" để tự nhiên
                if not from_alias.endswith('s'):
                    from_alias += 's'
                if rel.to_table_id not in relationships_columns_map:
                    relationships_columns_map[rel.to_table_id] = []
                relationships_columns_map[rel.to_table_id].append({
                    "name": from_alias,
                    "type": from_name,
                    "relationship": rel_name,
                    "properties": {
                        "displayName": f"Danh sách {from_alias.capitalize()}",
                        "description": f"Quan hệ danh sách trỏ tới bảng {from_name}"
                    }
                })

        # 3. Models
        for table in tables:
            # Identify primary key
            pk_column = next((col.name for col in table.columns if getattr(col, 'is_primary_key', False)), None)
            
            # Khởi tạo danh sách các cột vật lý
            mdl_columns = [
                {
                    "name": col.name,
                    "type": self._map_type(col.data_type),
                    "properties": {
                        "displayName": getattr(col, 'display_name', None) or col.name.replace('_', ' ').capitalize(),
                        "description": col.description or ""
                    }
                } for col in table.columns
            ]
            
            # Bổ sung các cột quan hệ (Relationship Columns)
            if table.id in relationships_columns_map:
                mdl_columns.extend(relationships_columns_map[table.id])
            
            model = {
                "name": table.name,
                "tableReference": {
                    "catalog": alias,
                    "schema": ds.schema_name or "public",
                    "table": table.name
                },
                "cached": False,
                "refreshTime": "30m",
                "rowLevelAccessControls": [],
                "columns": mdl_columns,
                "properties": {
                    "displayName": getattr(table, 'display_name', None) or table.name.replace('_', ' ').capitalize(),
                    "description": table.description or ""
                }
            }
            
            if pk_column:
                model["primaryKey"] = pk_column
                
            mdl["models"].append(model)

        # 3. Metrics
        for metric in metrics:
            # Get model name if table_id is provided
            model_name = table_id_to_name.get(metric.table_id) if metric.table_id else None
            
            mdl["metrics"].append({
                "name": metric.name,
                "baseObject": model_name or "unknown", # Changed from 'model' to 'baseObject' based on metrics schema
                "dimension": [], # Add empty lists for required fields
                "measure": [{
                    "name": "measure",
                    "type": "INTEGER", 
                    "expression": metric.expression
                }],
                "properties": {"description": metric.description}
            })

        # 4. Views
        for v in views:
            mdl["views"].append({
                "name": v.name,
                "statement": v.query,
                "properties": {
                    "description": v.description or ""
                }
            })

        # Save to local storage (source code)
        try:
            # Inside docker, cwd is /app. We want to save to /app/app/modeling
            storage_path = os.path.join(os.getcwd(), "app", "modeling")
            os.makedirs(storage_path, exist_ok=True)
            file_path = os.path.join(storage_path, f"mdl_{datasource_id}.json")
            with open(file_path, "w", encoding="utf-8") as f:
                json.dump(mdl, f, indent=4, ensure_ascii=False)
            logger.info(f"Saved MDL to {file_path}")
        except Exception as e:
            logger.error(f"Failed to save MDL to disk: {e}")

        return mdl

    async def deploy_to_wren(self, mdl: Dict[str, Any]) -> bool:
        """
        Deploys the MDL JSON to Wren Engine container.
        """
        # Ghi chú: Chúng ta không gửi HTTP qua Wren nữa, vì Wren sẽ nhận manifest tĩnh trong hàm transpile_sql
        return True

    async def transpile_sql(self, datasource_id: str, semantic_sql: str, engine: str = None) -> Dict[str, Any]:
        """
        Sends Semantic SQL to Wren Ibis Server (V3) and returns Native SQL.
        Uses Base64 encoded manifest as required by V3 API.
        """
        import os
        import json
        import base64
        
        mdl_path = os.path.join(os.getcwd(), "app", "modeling", f"mdl_{datasource_id}.json")
        if not os.path.exists(mdl_path):
            return {"status": "error", "error_message": f"MDL file not found for datasource: {datasource_id}"}
            
        with open(mdl_path, "r", encoding="utf-8") as f:
            mdl_content = f.read()
            
        # V3 requires Base64 encoded manifest string
        manifest_b64 = base64.b64encode(mdl_content.encode("utf-8")).decode("utf-8")
            
        # Map engine to Wren DataSource enum string
        wren_ds = "duckdb" # Fallback
        if engine:
            e_lower = engine.lower()
            if "postgres" in e_lower: wren_ds = "postgres"
            elif "mysql" in e_lower: wren_ds = "mysql"
            elif "bigquery" in e_lower: wren_ds = "bigquery"
            elif "snowflake" in e_lower: wren_ds = "snowflake"
            elif "duckdb" in e_lower or "workspace" in e_lower: wren_ds = "duckdb"
            elif "mssql" in e_lower: wren_ds = "mssql"
            elif "oracle" in e_lower: wren_ds = "oracle"
            elif "clickhouse" in e_lower: wren_ds = "clickhouse"
            elif "trino" in e_lower: wren_ds = "trino"

        async with httpx.AsyncClient() as client:
            try:
                # Wren V3 dry-plan with dialect support: POST /v3/connector/{data_source}/dry-plan
                payload = {
                    "manifestStr": manifest_b64,
                    "sql": semantic_sql
                }
                
                response = await client.post(
                    f"{self.wren_url}/v3/connector/{wren_ds}/dry-plan",
                    json=payload,
                    timeout=30.0
                )
                
                if response.status_code == 200:
                    # V3 returns the SQL string often wrapped in quotes if treated as JSON
                    # strip() and remove surrounding quotes if they exist
                    native_sql = response.text.strip()
                    if native_sql.startswith('"') and native_sql.endswith('"'):
                        native_sql = native_sql[1:-1].replace('\\"', '"')
                    
                    logger.info("Successfully transpiled via Wren V3")
                    return {
                        "status": "success", 
                        "native_sql": native_sql,
                        "explanation": None
                    }
                else:
                    logger.error(f"Wren V3 error {response.status_code}: {response.text}")
                    return {"status": "error", "error_message": response.text}
            except Exception as e:
                logger.error(f"Wren V3 transpilation exception: {str(e)}")
                return {"status": "error", "error_message": str(e)}

    def _map_type(self, data_type: str) -> str:
        # Simple mapping, can be expanded
        dt = data_type.lower()
        if "int" in dt: return "INTEGER"
        if "float" in dt or "decimal" in dt or "double" in dt: return "DOUBLE"
        if "bool" in dt: return "BOOLEAN"
        if "date" in dt or "time" in dt: return "TIMESTAMP"
        return "VARCHAR"

    def _map_relation_type(self, rel_type: str) -> str:
        rt = rel_type.lower()
        if "one-to-many" in rt: return "ONE_TO_MANY"
        if "many-to-one" in rt: return "MANY_TO_ONE"
        if "one-to-one" in rt: return "ONE_TO_ONE"
        return "MANY_TO_ONE"

wren_compiler = WrenCompiler()
