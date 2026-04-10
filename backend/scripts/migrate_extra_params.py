import asyncio
import asyncpg
import logging

# Configuration - using the port 5434 as mapped in docker-compose for host access
DB_URL = "postgresql://postgres:postgres@localhost:5434/dataagent"

logging.basicConfig(level=logging.INFO)
logger = logging.getLogger(__name__)

async def migrate():
    logger.info(f"Connecting to database at {DB_URL}...")
    try:
        conn = await asyncpg.connect(DB_URL)
        try:
            logger.info("Adding 'extra_params' column to 'datasources' table...")
            # JSONB is better for PostgreSQL
            await conn.execute("ALTER TABLE datasources ADD COLUMN IF NOT EXISTS extra_params JSONB;")
            logger.info("Successfully added 'extra_params' column.")
            
            # Verify
            columns = await conn.fetch("SELECT column_name FROM information_schema.columns WHERE table_name = 'datasources'")
            column_names = [c['column_name'] for c in columns]
            logger.info(f"Current columns in 'datasources': {column_names}")
            
        finally:
            await conn.close()
    except Exception as e:
        logger.error(f"Migration failed: {e}")
        # Try fallback to 5432 if running inside a container or if port mapping is different
        logger.info("Retrying on port 5432...")
        try:
            conn = await asyncpg.connect(DB_URL.replace("5434", "5432"))
            await conn.execute("ALTER TABLE datasources ADD COLUMN IF NOT EXISTS extra_params JSONB;")
            logger.info("Successfully added 'extra_params' column on port 5432.")
            await conn.close()
        except Exception as e2:
             logger.error(f"Migration failed on both ports. Error: {e2}")

if __name__ == "__main__":
    asyncio.run(migrate())
