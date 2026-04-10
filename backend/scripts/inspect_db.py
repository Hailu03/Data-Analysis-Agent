import asyncio
import os
import sys

# Add root to sys.path
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text
from app.db.database import engine

async def inspect():
    db_url = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@db:5432/dataagent")
    local_db_url = db_url.replace("@db:5432", "@localhost:5434")
    
    from sqlalchemy.ext.asyncio import create_async_engine
    eng = create_async_engine(local_db_url)
    
    async with eng.begin() as conn:
        print("--- CONVERSATIONS ---")
        res = await conn.execute(text("SELECT id, title, datasource_id FROM conversations LIMIT 10;"))
        for row in res:
            print(f"ID: {row[0]}, Title: {row[1]}, DS_ID: {row[2]}")
            
        print("\n--- DATASOURCES ---")
        res = await conn.execute(text("SELECT id, name FROM datasources LIMIT 10;"))
        for row in res:
            print(f"ID: {row[0]}, Name: {row[1]}")
            
        print("\n--- DASHBOARD ITEMS ---")
        res = await conn.execute(text("SELECT id, title, datasource_id FROM dashboard_items LIMIT 10;"))
        for row in res:
            print(f"ID: {row[0]}, Title: {row[1]}, DS_ID: {row[2]}")

if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv()
    asyncio.run(inspect())
