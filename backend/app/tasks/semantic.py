import asyncio
import logging
from app.core.celery_app import celery_app
from app.db.database import AsyncSessionLocal
from app.services.rag_indexer import index_datasource, index_columns_for_table

logger = logging.getLogger(__name__)

@celery_app.task(
    bind=True,
    max_retries=3,
    default_retry_delay=60, # 1 minute
)
def index_datasource_task(self, datasource_id: str):
    """
    Background task to index a full datasource.
    """
    logger.info(f"Starting indexing for datasource: {datasource_id}")
    try:
        async def run_indexing():
            async with AsyncSessionLocal() as db:
                await index_datasource(db, datasource_id)
        
        asyncio.run(run_indexing())
        logger.info(f"Successfully indexed datasource: {datasource_id}")
    except Exception as exc:
        logger.error(f"Error indexing datasource {datasource_id}: {exc}")
        # Retry for LLM or DB temporary issues
        raise self.retry(exc=exc)

@celery_app.task(
    bind=True,
    max_retries=3,
    default_retry_delay=30,
)
def index_table_task(self, datasource_id: str, table_id: str):
    """
    Background task to index a specific table and its columns.
    """
    logger.info(f"Starting indexing for table: {table_id} in datasource: {datasource_id}")
    try:
        async def run_indexing():
            async with AsyncSessionLocal() as db:
                await index_columns_for_table(db, datasource_id, table_id)
        
        asyncio.run(run_indexing())
        logger.info(f"Successfully indexed table: {table_id}")
    except Exception as exc:
        logger.error(f"Error indexing table {table_id}: {exc}")
        raise self.retry(exc=exc)
