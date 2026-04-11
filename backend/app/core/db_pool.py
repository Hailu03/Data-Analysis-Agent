import logging
from typing import Optional
from psycopg_pool import AsyncConnectionPool
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from app.core.config import settings

logger = logging.getLogger(__name__)

class ConnectionPoolManager:
    _instance: Optional['ConnectionPoolManager'] = None
    
    def __init__(self):
        self.pool: Optional[AsyncConnectionPool] = None
        self.checkpointer: Optional[AsyncPostgresSaver] = None
        
        # Format connection URL for psycopg (remove +asyncpg)
        self.conninfo = settings.database_url.replace("+asyncpg", "")
    
    @classmethod
    def get_instance(cls) -> 'ConnectionPoolManager':
        if cls._instance is None:
            cls._instance = ConnectionPoolManager()
        return cls._instance
    
    async def open(self):
        """Open the connection pool and initialize the checkpointer."""
        if self.pool is None:
            logger.info("Opening global DB connection pool...")
            self.pool = AsyncConnectionPool(
                conninfo=self.conninfo,
                max_size=10,
                kwargs={"autocommit": True}
            )
            # We don't need to await the pool opening itself, it handles it lazily or via open()
            # But we must ensure it's usable.
            self.checkpointer = AsyncPostgresSaver(self.pool)
            logger.info("Global DB connection pool opened.")

    async def close(self):
        """Close the connection pool."""
        if self.pool is not None:
            logger.info("Closing global DB connection pool...")
            await self.pool.close()
            self.pool = None
            self.checkpointer = None
            logger.info("Global DB connection pool closed.")

    def get_checkpointer(self) -> AsyncPostgresSaver:
        if self.checkpointer is None:
            raise RuntimeError("ConnectionPoolManager is not initialized. Call open() first.")
        return self.checkpointer

# Singleton instance for easy access
pool_manager = ConnectionPoolManager.get_instance()
