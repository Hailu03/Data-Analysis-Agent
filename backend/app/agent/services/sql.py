import logging
from app.agent.providers.factory import LLMFactory
from app.agent.providers.base import BaseLLMProvider
from app.db.database import AsyncSessionLocal
from app.db.crud.datasource import datasource_crud
from app.db.crud.workspace_file import workspace_file_crud
from app.services.duckdb_service import DuckDBService

logger = logging.getLogger(__name__)

class SQLService:
    def __init__(self, provider: BaseLLMProvider = None):
        self.provider = provider or LLMFactory.get_provider()

    async def generate_sql(self, question: str, schema_context: str, engine_type: str = "DuckDB", sql_error: str = None, instructions: str = None, sql_samples: list[dict] = None) -> str:
        if engine_type.lower() == "powerbi":
            dialect = "DAX"
        else:
            dialect = "Semantic SQL"
        
        prompt = f"""
        You are an expert data analyst and {dialect} developer. 
        You are given a semantic database schema context containing Models, Views, and Metrics, along with a user question.
        Your task is to write a purely valid {dialect} query to answer the question.
        
        THINK STEP BY STEP before providing the final query. Analyze the schema, relationships, and naming conventions carefully to answer the business logic.
        """

        if instructions:
            prompt += f"\n[ADDITIONAL INSTRUCTIONS]\n{instructions}\n"
        
        if sql_samples:
            prompt += "\n[FEW-SHOT EXAMPLES]\n"
            for sample in sql_samples:
                prompt += f"Question: {sample.get('question')}\n{dialect}: {sample.get('sql')}\n\n"

        if dialect == "DAX":
            prompt += """
            IMPORTANT for DAX:
            - Always start with `EVALUATE`.
            - Use `SUMMARIZECOLUMNS` or `SELECTCOLUMNS` for complex queries.
            - Ensure table and column names are correctly escaped with single quotes for tables and brackets for columns, e.g., 'Table'[Column].
            - If the user asks for a simple list, `EVALUATE 'TableName'` is enough.
            """
        else:
            prompt += """
            IMPORTANT for Semantic SQL:
            - Write clean, standard ANSI SQL that focuses entirely on the BUSINESS LOGIC defined in the Schema Context.
            - You are querying a Semantic Layer directly. Use the exact Model names, View names, and Metrics listed.
            - [ENTITY FILTERING] When the user asks for a specific entity (e.g., a person's name, a product, a store), look for Sample Values in the column Descriptions.
            - Always use case-insensitive comparison for names/titles: use `ILIKE` (if supported) or `LOWER(column) = LOWER('value')`.
            - You can select or filter on predefined Metrics directly as if they are columns.
            - DO NOT over-complicate JOINs if relationships are inherently semantic. 
            - Keep the SQL straightforward and simple for Wren Engine to parse, validate, and rewrite into the target underlying Native DB dialect.
            - Always gracefully handle NULL values if sorting explicitly (e.g. use `NULLS LAST`).
            """

        prompt += f"""
        Only return the {dialect} code. Do not include markdown code block formatting like ```sql...```, just the raw code.

        [SCHEMA CONTEXT]
        {schema_context}
        
        [QUESTION]
        {question}
        """
        
        if sql_error:
            prompt += f"""
            
            [PREVIOUS ERROR]
            The previous {dialect} you generated caused this error:
            {sql_error}
            Please fix the query to resolve this error.
            """
            
        full_response = ""
        async for chunk in self.provider.astream(prompt, config={"run_name": "sql_generator"}):
            full_response += chunk
        
        sql = full_response.strip()
        
        # Clean up markdown if present
        if sql.startswith("```"):
            # skip the language tag
            lines = sql.split("\n")
            if len(lines) > 1 and not lines[0].strip().isalnum():
                 sql = "\n".join(lines[1:-1])
            else:
                 sql = sql.strip("`").strip()
        
        return sql.strip()

    async def execute_sql(self, datasource_id: str, sql: str) -> dict:
        async with AsyncSessionLocal() as session:
            ds_info = await datasource_crud.get_with_password(session, datasource_id)
            if not ds_info:
                return {"sql_error": "Datasource not found."}
            ds, plain_pw = ds_info
            files = await workspace_file_crud.get_by_datasource(session, datasource_id)

        if ds.engine.lower() == "powerbi":
            from app.services.powerbi_service import PowerBIService
            try:
                # Power BI uses extra_params for IDs
                workspace_id = ds.extra_params.get("workspace_id") if ds.extra_params else ds.port
                dataset_id = ds.extra_params.get("dataset_id") if ds.extra_params else ds.database
                tenant_id = ds.host
                client_id = ds.username
                client_secret = plain_pw
                
                token = await PowerBIService.get_access_token(tenant_id, client_id, client_secret)
                results = await PowerBIService.execute_query(workspace_id, dataset_id, sql, token)
                return {"sql_results": results[:700], "sql_error": None}
            except Exception as e:
                logger.error(f"Power BI execution error: {e}")
                return {"sql_error": str(e)}

        if ds.engine.lower() == "bigquery":
            from google.cloud import bigquery
            import json
            try:
                key_info = json.loads(plain_pw)
                client = bigquery.Client.from_service_account_info(key_info)
                query_job = client.query(sql)
                results = [dict(row) for row in query_job.result()]
                return {"sql_results": results[:700], "sql_error": None}
            except Exception as e:
                logger.error(f"BigQuery execution error: {e}")
                return {"sql_error": str(e)}

        if ds.engine.lower() == "snowflake":
            import snowflake.connector
            try:
                ctx = snowflake.connector.connect(
                    user=ds.username, password=plain_pw, account=ds.host,
                    warehouse=ds.extra_params.get("warehouse") if ds.extra_params else None,
                    database=ds.database, schema=ds.schema_name
                )
                cursor = ctx.cursor()
                cursor.execute(sql)
                columns = [col[0] for col in cursor.description]
                results = [dict(zip(columns, row)) for row in cursor.fetchall()]
                ctx.close()
                return {"sql_results": results[:700], "sql_error": None}
            except Exception as e:
                logger.error(f"Snowflake execution error: {e}")
                return {"sql_error": str(e)}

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

        try:
            with DuckDBService.execution_context([ds_dict], files) as conn:
                if ds.engine.lower() not in ["duckdb", "workspace"]:
                    alias = ds.name.replace(" ", "_").lower()
                    schema_filter = ds.schema_name or "public"
                    try:
                        conn.execute(f"USE \"{alias}\".\"{schema_filter}\"")
                    except Exception as ex:
                        logger.warning(f"Failed to switch to {alias}.{schema_filter}: {ex}")
                else:
                    # For DuckDB (local files), ensure we are in the 'public' schema context
                    try:
                        conn.execute("SET search_path = 'public,main'")
                    except Exception as ex:
                        logger.warning(f"Failed to set search_path for DuckDB: {ex}")

                results = DuckDBService.execute_query(conn, sql)
                return {"sql_results": results[:700], "sql_error": None}
        except Exception as e:
            logger.warning(f"SQL execution error: {e}")
            return {"sql_error": str(e)}
