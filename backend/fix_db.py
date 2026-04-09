import asyncio
from sqlalchemy import update
from app.db.database import AsyncSessionLocal
from app.db.models.semantic import SemanticRelationship

async def fix_nulls():
    print("Fixing NULL values in semantic_relationships...")
    async with AsyncSessionLocal() as session:
        # Fix description
        await session.execute(
            update(SemanticRelationship)
            .where(SemanticRelationship.description == None)
            .values(description="")
        )
        # Fix relation_type
        await session.execute(
            update(SemanticRelationship)
            .where(SemanticRelationship.relation_type == None)
            .values(relation_type="Many-to-one")
        )
        await session.commit()
    print("Done!")

if __name__ == "__main__":
    asyncio.run(fix_nulls())
