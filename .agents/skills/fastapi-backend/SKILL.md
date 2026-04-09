---
name: fastapi-backend
description: Sử dụng khi thêm mới hoặc sửa đổi API endpoints, ORM models, CRUD operations, hoặc services trong backend FastAPI tại backend/app/.
---

# Skill: FastAPI Backend Engineer

## Phạm vi áp dụng
Skill này áp dụng cho mọi thay đổi trong `backend/app/`:
- `routers/` — FastAPI router endpoints
- `db/models/` — SQLAlchemy ORM models  
- `db/crud/` — CRUD operations
- `models/` — Pydantic request/response schemas
- `services/` — Business logic services
- `dependencies/` — FastAPI dependencies
- `core/` — Config và security

## 1. Tech Stack Backend

| Package | Mục đích |
|---------|---------|
| FastAPI | Web framework (async) |
| SQLAlchemy[asyncio] | Async ORM |
| asyncpg | PostgreSQL async driver |
| alembic | DB migrations |
| python-jose[cryptography] | JWT encode/decode |
| passlib[bcrypt] | Password hashing |
| bcrypt==4.0.1 | ⚠️ Phải pin version này |
| pydantic-settings | Settings từ `.env` |
| langchain-google-genai | LLM integration |

## 2. Cấu trúc thư mục

```
backend/app/
├── main.py                    ← FastAPI app, CORS, router mount, lifespan
├── core/
│   ├── config.py              ← Settings (SECRET_KEY, DATABASE_URL...)
│   └── security.py            ← JWT create/decode, bcrypt hash/verify
├── models/                    ← Pydantic schemas (request/response)
│   └── auth.py                ← Auth schemas
├── routers/                   ← FastAPI routers
│   ├── auth.py                ← /api/auth/*
│   ├── connections.py         ← /api/connections/*
│   ├── semantic.py            ← /api/semantic/*
│   ├── chat.py                ← /api/chat
│   └── conversations.py      ← /api/conversations/*
├── dependencies/
│   └── auth.py                ← get_current_user dependency
├── services/
│   └── rag_indexer.py         ← Embedding service (pgvector)
└── db/
    ├── database.py            ← Async engine, session factory, init_db()
    ├── pool.py                ← Dynamic engine pool cho external datasources
    ├── models/
    │   ├── __init__.py        ← Export tất cả ORM models
    │   ├── user.py            ← User ORM model
    │   ├── datasource.py      ← DataSource ORM model
    │   ├── semantic.py        ← SemanticTable, SemanticColumn, SemanticRelationship, SemanticEmbedding
    │   └── chat.py            ← Conversation, Message ORM models
    └── crud/
        ├── __init__.py        ← Export tất cả CRUD singletons
        ├── base.py            ← CRUDBase generic
        ├── user.py            ← UserCRUD
        └── datasource.py      ← DataSourceCRUD
```

## 3. Pattern: Thêm Entity Mới

### Bước 1: Tạo ORM Model (`db/models/<entity>.py`)
```python
from sqlalchemy import Column, String, DateTime, ForeignKey
from sqlalchemy.dialects.postgresql import UUID
from sqlalchemy.orm import relationship
from sqlalchemy.sql import func
from app.db.database import Base
import uuid

class MyEntity(Base):
    __tablename__ = "my_entities"
    
    id = Column(String(36), primary_key=True, default=lambda: str(uuid.uuid4()))
    name = Column(String(255), nullable=False)
    user_id = Column(String(36), ForeignKey("users.id"), nullable=False)
    created_at = Column(DateTime(timezone=True), server_default=func.now())
    
    # Relationship
    user = relationship("User", back_populates="my_entities")
```

### Bước 2: Export trong `db/models/__init__.py`
```python
from app.db.models.my_entity import MyEntity  # Thêm dòng này
```
> ⚠️ Phải import để `init_db()` tạo bảng khi khởi động.

### Bước 3: Tạo Pydantic Schemas (`models/<entity>.py`)
```python
from pydantic import BaseModel
from typing import Optional
from datetime import datetime

class MyEntityCreate(BaseModel):
    name: str

class MyEntityUpdate(BaseModel):
    name: Optional[str] = None

class MyEntityRead(BaseModel):
    id: str
    name: str
    user_id: str
    created_at: datetime
    
    model_config = {"from_attributes": True}
```

### Bước 4: Tạo CRUD (`db/crud/<entity>.py`)
```python
from app.db.crud.base import CRUDBase
from app.db.models.my_entity import MyEntity
from app.models.my_entity import MyEntityCreate, MyEntityUpdate

class MyEntityCRUD(CRUDBase[MyEntity, MyEntityCreate, MyEntityUpdate]):
    # Thêm methods tùy chỉnh nếu cần
    async def get_by_user(self, db: AsyncSession, user_id: str) -> list[MyEntity]:
        stmt = select(MyEntity).where(MyEntity.user_id == user_id)
        result = await db.execute(stmt)
        return result.scalars().all()

my_entity_crud = MyEntityCRUD(MyEntity)
```

### Bước 5: Export CRUD (`db/crud/__init__.py`)
```python
from app.db.crud.my_entity import my_entity_crud  # Thêm dòng này
```

### Bước 6: Tạo Router (`routers/<entity>.py`)
```python
from fastapi import APIRouter, Depends, HTTPException, status
from sqlalchemy.ext.asyncio import AsyncSession
from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.models.auth import UserRead
from app.models.my_entity import MyEntityCreate, MyEntityRead
from app.db.crud import my_entity_crud

router = APIRouter(prefix="/api/my-entities", tags=["My Entities"])

@router.get("/", response_model=list[MyEntityRead])
async def list_entities(
    db: AsyncSession = Depends(get_db),
    current_user: UserRead = Depends(get_current_user)
):
    return await my_entity_crud.get_by_user(db, current_user.id)

@router.post("/", response_model=MyEntityRead, status_code=status.HTTP_201_CREATED)
async def create_entity(
    payload: MyEntityCreate,
    db: AsyncSession = Depends(get_db),
    current_user: UserRead = Depends(get_current_user)
):
    return await my_entity_crud.create(db, payload)
```

### Bước 7: Mount Router (`main.py`)
```python
from app.routers.my_entity import router as my_entity_router
app.include_router(my_entity_router)
```

## 4. Dependencies

### `get_current_user` — Yêu cầu Bearer token
```python
from app.dependencies.auth import get_current_user
from app.models.auth import UserRead

@router.get("/protected")
async def protected_endpoint(current_user: UserRead = Depends(get_current_user)):
    return {"user_id": current_user.id}
```
→ Tự động trả `401` nếu token thiếu/hết hạn/sai.

### `get_db` — Async database session
```python
from app.db.database import get_db
from sqlalchemy.ext.asyncio import AsyncSession

@router.get("/data")
async def get_data(db: AsyncSession = Depends(get_db)):
    ...
```

## 5. External Database Pool (`db/pool.py`)

Để kết nối tới CSDL của người dùng (không phải CSDL nội bộ của app):
```python
from app.db.pool import get_engine

# ds là DataSource ORM object, plain_pw là password đã decrypt
engine = get_engine(ds, plain_pw)

async with engine.connect() as conn:
    result = await conn.execute(text("SELECT 1"))
```

## 6. Các Router Hiện Có

| File | Prefix | Mô tả |
|------|--------|-------|
| `auth.py` | `/api/auth` | Login, register, refresh, logout, me |
| `connections.py` | `/api/connections` | Quản lý data source connections |
| `semantic.py` | `/api/semantic` | CRUD cho semantic layer |
| `chat.py` | `/api/chat` | POST chat (trigger LangGraph agent) |
| `conversations.py` | `/api/conversations` | Lịch sử chat sessions |

## 7. Error Handling

```python
from fastapi import HTTPException, status

# 400 Bad Request
raise HTTPException(status_code=400, detail="Invalid input")

# 404 Not Found
raise HTTPException(status_code=404, detail="Resource not found")

# 409 Conflict
raise HTTPException(status_code=409, detail="Resource already exists")

# 403 Forbidden
raise HTTPException(status_code=403, detail="Not authorized")
```

## 8. Background Tasks

Dùng cho các tác vụ nặng (embed schema...) không nên block response:
```python
from fastapi import BackgroundTasks

@router.post("/{id}/introspect")
async def introspect(id: str, background_tasks: BackgroundTasks, ...):
    background_tasks.add_task(run_introspection, id)
    return {"status": "introspection started"}
```

## 9. Chạy Dev Backend

```bash
cd backend/
python -m uvicorn app.main:app --reload --port 8000
# Swagger UI: http://localhost:8000/docs
```
