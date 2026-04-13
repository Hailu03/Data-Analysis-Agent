
import asyncio
from sqlalchemy import text
from app.db.database import engine

async def check():
    async with engine.connect() as conn:
        try:
            res = await conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'semantic_calculation_groups'"))
            cols = [r[0] for r in res]
            print(f"Columns in semantic_calculation_groups: {cols}")
            
            res = await conn.execute(text("SELECT column_name FROM information_schema.columns WHERE table_name = 'semantic_calculation_items'"))
            cols = [r[0] for r in res]
            print(f"Columns in semantic_calculation_items: {cols}")
        except Exception as e:
            print(f"Error: {e}")

if __name__ == "__main__":
    asyncio.run(check())
