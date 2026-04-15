import asyncio
import logging
from app.core.celery_app import celery_app
from sqlalchemy.ext.asyncio import create_async_engine, AsyncSession, async_sessionmaker
from app.core.config import settings
from app.services.rag_indexer import index_datasource, index_columns_for_table

logger = logging.getLogger(__name__)

async def get_task_db_session():
    """Helper to create a fresh session for a task."""
    engine = create_async_engine(settings.database_url, echo=False, future=True)
    session_factory = async_sessionmaker(engine, class_=AsyncSession, expire_on_commit=False)
    async with session_factory() as session:
        try:
            yield session
        finally:
            await session.close()
            await engine.dispose()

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
            async for db in get_task_db_session():
                await index_datasource(db, datasource_id)
        
        asyncio.run(run_indexing())
        logger.info(f"Successfully indexed datasource: {datasource_id}")
    except Exception as exc:
        logger.error(f"Error indexing datasource {datasource_id}: {exc}")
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
            async for db in get_task_db_session():
                await index_columns_for_table(db, datasource_id, table_id)
        
        asyncio.run(run_indexing())
        logger.info(f"Successfully indexed table: {table_id}")
    except Exception as exc:
        logger.error(f"Error indexing table {table_id}: {exc}")
        raise self.retry(exc=exc)
