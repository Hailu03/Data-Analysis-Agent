"""
DataSource CRUD with Fernet password encryption.
"""
from cryptography.fernet import Fernet
from sqlalchemy import select
from sqlalchemy.ext.asyncio import AsyncSession

from app.core.config import settings
from app.db.crud.base import CRUDBase
from app.db.models.datasource import DataSource
from pydantic import BaseModel


# ── Encryption helpers ────────────────────────────────────────────────────────
def _fernet() -> Fernet:
    # Derive a 32-byte URL-safe base64 key from SECRET_KEY
    import base64, hashlib
    raw = hashlib.sha256(settings.secret_key.encode()).digest()
    return Fernet(base64.urlsafe_b64encode(raw))


def encrypt_password(plain: str) -> str:
    return _fernet().encrypt(plain.encode()).decode()


def decrypt_password(encrypted: str) -> str:
    return _fernet().decrypt(encrypted.encode()).decode()


# ── Schemas ───────────────────────────────────────────────────────────────────
class DataSourceCreate(BaseModel):
    name: str
    engine: str
    host: str
    port: int
    database: str
    schema_name: str = "public"
    username: str
    plain_password: str
    extra_params: dict | None = None
    ssl: bool = False
    instructions: str | None = None
    sql_samples: list[dict] | None = None


class DataSourceUpdate(BaseModel):
    name: str | None = None
    status: str | None = None
    instructions: str | None = None
    sql_samples: list[dict] | None = None


# ── CRUD ──────────────────────────────────────────────────────────────────────
class DataSourceCRUD(CRUDBase[DataSource, DataSourceCreate, DataSourceUpdate]):
    async def create(self, db: AsyncSession, *, obj_in: DataSourceCreate) -> DataSource:
        ds = DataSource(
            name=obj_in.name,
            engine=obj_in.engine,
            host=obj_in.host,
            port=obj_in.port,
            database=obj_in.database,
            schema_name=obj_in.schema_name,
            username=obj_in.username,
            encrypted_password=encrypt_password(obj_in.plain_password),
            extra_params=obj_in.extra_params,
            ssl=obj_in.ssl,
            instructions=obj_in.instructions,
            sql_samples=obj_in.sql_samples,
        )
        db.add(ds)
        await db.commit()
        await db.refresh(ds)
        return ds

    async def list_all(self, db: AsyncSession) -> list[DataSource]:
        result = await db.execute(select(DataSource).order_by(DataSource.created_at.desc()))
        return list(result.scalars().all())

    async def get_with_password(self, db: AsyncSession, ds_id: str) -> tuple[DataSource, str] | None:
        """Returns (datasource, plain_password) or None."""
        ds = await self.get(db, ds_id)
        if not ds:
            return None
        return ds, decrypt_password(ds.encrypted_password)


datasource_crud = DataSourceCRUD(DataSource)
