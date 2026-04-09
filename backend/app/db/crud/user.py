"""
User CRUD — extends CRUDBase with user-specific lookups.
"""
from pydantic import BaseModel
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.security import hash_password
from app.db.crud.base import CRUDBase
from app.db.models.user import User


# ── Schemas used internally by UserCRUD ──────────────────────────────────────
class UserCreate(BaseModel):
    username: str
    email: str
    plain_password: str
    role: str = "analyst"


class UserUpdate(BaseModel):
    email: str | None = None
    role: str | None = None
    plain_password: str | None = None


# ── UserCRUD ─────────────────────────────────────────────────────────────────
class UserCRUD(CRUDBase[User, UserCreate, UserUpdate]):
    async def get_by_username(self, db: AsyncSession, username: str) -> User | None:
        result = await db.execute(select(User).where(User.username == username))
        return result.scalar_one_or_none()

    async def get_by_email(self, db: AsyncSession, email: str) -> User | None:
        result = await db.execute(select(User).where(User.email == email))
        return result.scalar_one_or_none()

    async def create(self, db: AsyncSession, *, obj_in: UserCreate) -> User:  # type: ignore[override]
        """Override to hash password before persisting."""
        user = User(
            username=obj_in.username,
            email=obj_in.email,
            hashed_password=hash_password(obj_in.plain_password),
            role=obj_in.role,
        )
        db.add(user)
        await db.commit()
        await db.refresh(user)
        return user


# Singleton — import this everywhere instead of instantiating per-request
user_crud = UserCRUD(User)
