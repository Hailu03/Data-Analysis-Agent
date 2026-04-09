from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy import select
from app.db.models.user_settings import UserSetting
from app.models.user_settings import UserSettingUpdate

async def get_user_settings(db: AsyncSession, user_id: str) -> UserSetting:
    # First try to get existing settings
    stmt = select(UserSetting).where(UserSetting.user_id == user_id)
    result = await db.execute(stmt)
    settings = result.scalar_one_or_none()
    
    # If not exists, create default
    if not settings:
        settings = UserSetting(user_id=user_id, theme="dark", language="vi")
        db.add(settings)
        await db.commit()
        await db.refresh(settings)
    
    return settings

async def update_user_settings(db: AsyncSession, user_id: str, obj_in: UserSettingUpdate) -> UserSetting:
    settings = await get_user_settings(db, user_id)
    
    update_data = obj_in.model_dump(exclude_unset=True)
    for field, value in update_data.items():
        setattr(settings, field, value)
    
    db.add(settings)
    await db.commit()
    await db.refresh(settings)
    return settings
