from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select, delete
from typing import List
from app.db.models.dashboard import DashboardItem
from app.models.dashboard import DashboardItemCreate

async def get_dashboard_items(db: AsyncSession, user_id: str, datasource_id: str = None) -> List[DashboardItem]:
    stmt = select(DashboardItem).where(DashboardItem.user_id == user_id)
    if datasource_id and str(datasource_id).strip():
        stmt = stmt.where(DashboardItem.datasource_id == str(datasource_id).strip())
    stmt = stmt.order_by(DashboardItem.added_at.desc())
    result = await db.execute(stmt)
    return list(result.scalars().all())

async def create_dashboard_item(db: AsyncSession, user_id: str, obj_in: DashboardItemCreate) -> DashboardItem:
    db_obj = DashboardItem(
        user_id=user_id,
        datasource_id=obj_in.datasource_id,
        title=obj_in.title,
        config=obj_in.config,
        data=obj_in.data
    )
    db.add(db_obj)
    await db.commit()
    await db.refresh(db_obj)
    return db_obj

async def delete_dashboard_item(db: AsyncSession, user_id: str, item_id: str) -> bool:
    stmt = delete(DashboardItem).where(DashboardItem.id == item_id, DashboardItem.user_id == user_id)
    result = await db.execute(stmt)
    await db.commit()
    return result.rowcount > 0
