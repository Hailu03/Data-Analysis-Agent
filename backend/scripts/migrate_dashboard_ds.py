import asyncio
import sys
import os

# Thêm thư mục gốc vào PYTHONPATH để import app
sys.path.append(os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from sqlalchemy import text
from app.db.database import engine

from sqlalchemy.ext.asyncio import create_async_engine

async def migrate():
    print("Migrating database: Adding datasource_id to dashboard_items...")
    
    # Thử kết nối với URL hiện tại, nếu lỗi (do đang chạy ngoài docker) thì thử localhost
    db_url = os.getenv("DATABASE_URL", "postgresql+asyncpg://postgres:postgres@db:5432/dataagent")
    
    # Swap 'db' with 'localhost' and port 5432 with 5434 if running locally
    local_db_url = db_url.replace("@db:5432", "@localhost:5434")
    
    engines_to_try = [create_async_engine(db_url), create_async_engine(local_db_url)]
    
    success = False
    for eng in engines_to_try:
        try:
            print(f"Trying to connect to {eng.url.host}:{eng.url.port}...")
            async with eng.begin() as conn:
                # Kiểm tra xem cột đã tồn tại chưa
                result = await conn.execute(text(
                    "SELECT column_name FROM information_schema.columns "
                    "WHERE table_name='dashboard_items' AND column_name='datasource_id';"
                ))
                column_exists = result.scalar()
                
                if not column_exists:
                    print("Adding column datasource_id to dashboard_items...")
                    await conn.execute(text(
                        "ALTER TABLE dashboard_items ADD COLUMN datasource_id VARCHAR(36) "
                        "REFERENCES datasources(id) ON DELETE CASCADE;"
                    ))
                    print("Successfully added datasource_id column.")
                else:
                    print("Column datasource_id already exists.")
            success = True
            break
        except Exception as e:
            print(f"Failed to connect using {eng.url.host}: {e}")
            
    if success:
        print("Migration complete!")
    else:
        print("Migration failed: Could not connect to any database instance.")

if __name__ == "__main__":
    from dotenv import load_dotenv
    load_dotenv()
    asyncio.run(migrate())
