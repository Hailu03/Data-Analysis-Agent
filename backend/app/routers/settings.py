from fastapi import APIRouter, Depends, HTTPException
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.db.models.user import User
from app.models.user_settings import UserSettingRead, UserSettingUpdate
from app.db.crud.user_settings import get_user_settings, update_user_settings

router = APIRouter()

@router.get("/", response_model=UserSettingRead)
async def read_settings(
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await get_user_settings(db, current_user.id)

@router.patch("/", response_model=UserSettingRead)
async def update_settings(
    obj_in: UserSettingUpdate,
    db: AsyncSession = Depends(get_db),
    current_user: User = Depends(get_current_user)
):
    return await update_user_settings(db, current_user.id, obj_in)
