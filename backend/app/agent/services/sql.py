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

    async def generate_sql(self, question: str, schema_context: str, engine_type: str = "DuckDB", sql_error: str = None) -> str:
        prompt = f"""
        You are an expert {engine_type} developer. 
        You are given a database schema context and a user question.
        Your task is to write a purely valid {engine_type} query to answer the question.
        IMPORTANT: Always gracefully handle NULL values. When sorting explicitly to find Top/Bottom records, either use `IS NOT NULL` filters or `NULLS LAST` to prevent NULLs from appearing at the top of the results.
        Only return the SQL code. Do not include markdown code block formatting like ```sql...```, just the raw SQL.

        [SCHEMA CONTEXT]
        {schema_context}
        
        [QUESTION]
        {question}
        """
        
        if sql_error:
            prompt += f"""
            
            [PREVIOUS ERROR]
            The previous SQL you generated caused this error:
            {sql_error}
            Please fix the SQL query to resolve this error.
            """
            
        res = await self.provider.ainvoke(prompt, config={"run_name": "sql_generator"})
        sql = res.strip()
        
        # Clean up markdown if present
        if sql.startswith("```sql"):
            sql = sql[6:]
        if sql.endswith("```"):
            sql = sql[:-3]
        return sql.strip()

    async def execute_sql(self, datasource_id: str, sql: str) -> dict:
        async with AsyncSessionLocal() as session:
            ds_info = await datasource_crud.get_with_password(session, datasource_id)
            if not ds_info:
                return {"sql_error": "Datasource not found."}
            ds, plain_pw = ds_info
            files = await workspace_file_crud.get_by_datasource(session, datasource_id)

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
                if ds.engine != "duckdb":
                    alias = ds.name.replace(" ", "_").lower()
                    schema_filter = ds.schema_name or "public"
                    try:
                        conn.execute(f"USE \"{alias}\".\"{schema_filter}\"")
                    except Exception as ex:
                        logger.warning(f"Failed to switch to {alias}.{schema_filter}: {ex}")

                results = DuckDBService.execute_query(conn, sql)
                return {"sql_results": results[:700], "sql_error": None}
        except Exception as e:
            logger.warning(f"SQL execution error: {e}")
            return {"sql_error": str(e)}
