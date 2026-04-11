from contextlib import asynccontextmanager

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.core.config import settings
from app.db.database import init_db
from app.core.logger import setup_logging
from app.routers import auth
from app.routers import connections
from app.routers import semantic
from app.routers import chat
from app.routers import conversations
from app.routers import settings as settings_router
from app.routers import dashboard
from app.routers import workspace


from app.core.db_pool import pool_manager

@asynccontextmanager
async def lifespan(app: FastAPI):
    setup_logging()
    await init_db()
    
    # Initialize global checkpointer pool
    await pool_manager.open()
    await pool_manager.get_checkpointer().setup()
    
    yield
    
    # Clean up pool
    await pool_manager.close()


app = FastAPI(
    title="DataAgent AI – API",
    description="Backend API for AI Data Agent platform",
    version="0.1.0",
    docs_url="/docs",
    redoc_url="/redoc",
    lifespan=lifespan,
)

# ── CORS ──────────────────────────────────────────────────────────────────────
app.add_middleware(
    CORSMiddleware,
    allow_origins=settings.origins_list,
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)

# ── Routers ───────────────────────────────────────────────────────────────────
app.include_router(auth.router)
app.include_router(connections.router)
app.include_router(semantic.router)
app.include_router(chat.router)
app.include_router(conversations.router)
app.include_router(settings_router.router, prefix="/api/settings", tags=["settings"])
app.include_router(dashboard.router, prefix="/api/dashboard", tags=["dashboard"])
app.include_router(workspace.router, prefix="/api/workspace", tags=["workspace"])


# ── Health check ──────────────────────────────────────────────────────────────
@app.get("/health", tags=["health"])
def health():
    return {"status": "ok", "service": "dataagent-api"}
