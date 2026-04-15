import os
import sys
import psycopg2
from urllib.parse import urlparse

sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))
from app.core.config import settings

def migrate():
    print(f"Connecting to database to create semantic_views...")
    try:
        # Parse the connection string
        result = urlparse(settings.database_url.replace('postgresql+asyncpg', 'postgresql'))
        
        conn = psycopg2.connect(
            database=result.path[1:],
            user=result.username,
            password=result.password,
            host=result.hostname,
            port=result.port
        )
        
        cur = conn.cursor()
        
        # Create semantic_views table
        cur.execute("""
            CREATE TABLE IF NOT EXISTS semantic_views (
                id VARCHAR(36) PRIMARY KEY,
                datasource_id VARCHAR(36) NOT NULL REFERENCES datasources(id) ON DELETE CASCADE,
                name VARCHAR(128) NOT NULL,
                query TEXT NOT NULL,
                description VARCHAR(1024) NOT NULL DEFAULT '',
                created_at TIMESTAMP WITH TIME ZONE DEFAULT CURRENT_TIMESTAMP NOT NULL
            );
        """)
        
        # Create index on datasource_id for efficient lookups
        cur.execute("""
            CREATE INDEX IF NOT EXISTS idx_semantic_views_datasource_id 
            ON semantic_views(datasource_id);
        """)
        
        conn.commit()
        cur.close()
        conn.close()
        print("Successfully created semantic_views table.")
        
    except Exception as e:
        print(f"Error during migration: {str(e)}")

if __name__ == "__main__":
    migrate()