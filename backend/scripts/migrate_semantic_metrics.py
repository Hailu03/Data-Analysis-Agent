import asyncio
import sys
import os
from sqlalchemy import text
from sqlalchemy.ext.asyncio import create_async_engine

# Add app to path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.core.config import settings

async def migrate():
    print(f"Connecting to {settings.database_url}...")
    engine = create_async_engine(settings.database_url.replace("postgresql://", "postgresql+asyncpg://"))
    
    async with engine.begin() as conn:
        print("Creating semantic_metrics table...")
        await conn.execute(text("""
            CREATE TABLE IF NOT EXISTS semantic_metrics (
                id VARCHAR(36) PRIMARY KEY,
                datasource_id VARCHAR(36) NOT NULL REFERENCES datasources(id) ON DELETE CASCADE,
                table_id VARCHAR(36) REFERENCES semantic_tables(id) ON DELETE CASCADE,
                name VARCHAR(128) NOT NULL,
                description VARCHAR(1024) NOT NULL DEFAULT '',
                expression TEXT NOT NULL,
                format_type VARCHAR(64) NOT NULL DEFAULT 'Number',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
            )
        """))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS idx_semantic_metrics_datasource_id ON semantic_metrics(datasource_id)"))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS idx_semantic_metrics_table_id ON semantic_metrics(table_id)"))
        
        print("Creating semantic_calculation_groups table...")
        await conn.execute(text("""
            CREATE TABLE IF NOT EXISTS semantic_calculation_groups (
                id VARCHAR(36) PRIMARY KEY,
                datasource_id VARCHAR(36) NOT NULL REFERENCES datasources(id) ON DELETE CASCADE,
                name VARCHAR(128) NOT NULL,
                description VARCHAR(1024) NOT NULL DEFAULT '',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
            )
        """))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS idx_semantic_calc_groups_datasource_id ON semantic_calculation_groups(datasource_id)"))
        
        print("Creating semantic_calculation_items table...")
        await conn.execute(text("""
            CREATE TABLE IF NOT EXISTS semantic_calculation_items (
                id VARCHAR(36) PRIMARY KEY,
                group_id VARCHAR(36) NOT NULL REFERENCES semantic_calculation_groups(id) ON DELETE CASCADE,
                name VARCHAR(128) NOT NULL,
                description VARCHAR(1024) NOT NULL DEFAULT '',
                expression TEXT NOT NULL,
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
            )
        """))
        await conn.execute(text("CREATE INDEX IF NOT EXISTS idx_semantic_calc_items_group_id ON semantic_calculation_items(group_id)"))
        
        print("Migration completed successfully!")

if __name__ == "__main__":
    asyncio.run(migrate())
