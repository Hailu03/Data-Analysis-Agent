"""
Connection Pool Manager.

Maintains a per-DataSource SQLAlchemy async engine cache with QueuePool.
Engines are created on first use and reused for subsequent requests.
"""
from typing import TYPE_CHECKING
from sqlalchemy.ext.asyncio import AsyncEngine, create_async_engine

if TYPE_CHECKING:
    from app.db.models.datasource import DataSource

_ENGINE_CACHE: dict[str, AsyncEngine] = {}

# SQLAlchemy driver map per engine type
_DRIVER_MAP = {
    "postgres": "postgresql+asyncpg",
    "mysql": "mysql+aiomysql",
    "sqlserver": "mssql+aioodbc",
    "duckdb": "duckdb",
}


def _build_url(ds: "DataSource", plain_password: str) -> str:
    driver = _DRIVER_MAP.get(ds.engine, "postgresql+asyncpg")
    ssl_arg = "?ssl=require" if ds.ssl else ""
    return (
        f"{driver}://{ds.username}:{plain_password}"
        f"@{ds.host}:{ds.port}/{ds.database}{ssl_arg}"
    )


def get_engine(ds: "DataSource", plain_password: str) -> AsyncEngine:
    """Return (or create) a pooled engine for this DataSource."""
    if ds.id not in _ENGINE_CACHE:
        url = _build_url(ds, plain_password)
        _ENGINE_CACHE[ds.id] = create_async_engine(
            url,
            pool_size=5,
            max_overflow=10,
            pool_timeout=30,
            pool_recycle=1800,
            echo=False,
        )
    return _ENGINE_CACHE[ds.id]


async def dispose_engine(datasource_id: str) -> None:
    """Dispose engine when a DataSource is deleted."""
    engine = _ENGINE_CACHE.pop(datasource_id, None)
    if engine:
        await engine.dispose()
