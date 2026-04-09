from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from typing import List
from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.db.models.user import User
from app.models.dashboard import DashboardItemRead, DashboardItemCreate
from app.db.crud.dashboard import get_dashboard_items, create_dashboard_item, delete_dashboard_item

router = APIRouter()

@router.get("/", response_model=List[DashboardItemRead])
async def list_items(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await get_dashboard_items(db, current_user.id)

@router.post("/", response_model=DashboardItemRead)
async def add_item(
    obj_in: DashboardItemCreate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await create_dashboard_item(db, current_user.id, obj_in)

@router.delete("/{item_id}")
async def remove_item(
    item_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    success = await delete_dashboard_item(db, current_user.id, item_id)
    if not success:
        raise HTTPException(status_code=404, detail="Dashboard item not found")
    return {"status": "success"}
