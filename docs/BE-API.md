# Tài Liệu Backend API (BE-API) - AI Data Agent

## 1. Tổng quan

Backend được xây dựng bằng **FastAPI** (Python), chạy trên **Uvicorn**, kết nối **PostgreSQL** qua **SQLAlchemy async**.

**Tech stack:**
| Package | Phiên bản | Mục đích |
|---|---|---|
| FastAPI | latest | Web framework (async) |
| Uvicorn | latest | ASGI server |
| SQLAlchemy[asyncio] | latest | Async ORM |
| asyncpg | latest | PostgreSQL async driver |
| alembic | latest | DB migrations |
| python-jose[cryptography] | latest | JWT encode/decode |
| passlib[bcrypt] | latest | Password hashing |
| bcrypt | ==4.0.1 | ⚠️ Phải pin — passlib chưa hỗ trợ bcrypt >4.0.1 trên Python 3.13 |
| pydantic-settings | latest | Settings từ `.env` |
| email-validator | latest | Validate email format |

**Chạy dev server (local):**
```bash
cd backend/
pip install -r requirements.txt
python -m uvicorn app.main:app --reload --port 8000

# Swagger UI: http://localhost:8000/docs
# ReDoc:      http://localhost:8000/redoc
# Health:     http://localhost:8000/health
```

**Chạy với Docker:**
```bash
# Từ project root
docker compose up --build

# Backend API: http://localhost:8000
# Frontend:    http://localhost
```

---

## 2. Cấu trúc thư mục

```
backend/
├── Dockerfile
├── requirements.txt
├── .env                         ← (gitignored) local secrets
├── .env.example                 ← Template để tạo .env
└── app/
    ├── main.py                  ← FastAPI app, CORS, router mount, lifespan (init_db)
    ├── core/
    │   ├── config.py            ← Settings (SECRET_KEY, token TTL, DATABASE_URL…)
    │   └── security.py          ← JWT create/decode, bcrypt hash/verify
    ├── models/
    │   └── auth.py              ← Pydantic request/response schemas
    ├── routers/
    │   └── auth.py              ← /api/auth/* endpoints
    ├── dependencies/
    │   └── auth.py              ← get_current_user FastAPI dependency
    └── db/
        ├── database.py          ← Async engine, session factory, init_db()
        ├── models/
        │   ├── __init__.py      ← Export tất cả ORM models
        │   └── user.py          ← User ORM model
        └── crud/
            ├── __init__.py      ← Export tất cả CRUD singletons
            ├── base.py          ← CRUDBase generic (get, get_multi, create, update, remove)
            └── user.py          ← UserCRUD + user_crud singleton
```

---

## 3. Cấu hình (`.env`)

### Local dev (`backend/.env`)
```env
SECRET_KEY=<output của: openssl rand -hex 32>
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:3000,http://localhost
DATABASE_URL=postgresql+asyncpg://postgres:postgres@localhost:5432/dataagent
```

### Docker (`.env` ở project root)
```env
POSTGRES_USER=postgres
POSTGRES_PASSWORD=your_secure_password
POSTGRES_DB=dataagent
SECRET_KEY=<openssl rand -hex 32>
ALGORITHM=HS256
ACCESS_TOKEN_EXPIRE_MINUTES=15
REFRESH_TOKEN_EXPIRE_DAYS=7
ALLOWED_ORIGINS=http://localhost,http://localhost:80
```

> ⚠️ **Production**: Dùng secret key mạnh, không commit `.env` lên git.

---

## 4. Database Layer

### 4.1. ORM Models (`app/db/models/`)

`User` model – bảng `users`:

| Column | Type | Mô tả |
|---|---|---|
| `id` | `VARCHAR(36)` PK | UUID v4 |
| `username` | `VARCHAR(64)` UNIQUE | Tên đăng nhập |
| `email` | `VARCHAR(255)` UNIQUE | Email |
| `hashed_password` | `VARCHAR(255)` | bcrypt hash |
| `role` | `VARCHAR(32)` | `"admin"` hoặc `"analyst"` |
| `created_at` | `TIMESTAMPTZ` | Server default (now()) |

> Bảng được tạo tự động khi server khởi động (`init_db()` trong lifespan).

### 4.2. CRUD Layer (`app/db/crud/`)

**CRUDBase generic** (`crud/base.py`) — dùng được cho mọi entity:

```python
class CRUDBase(Generic[ModelType, CreateSchemaType, UpdateSchemaType]):
    async def get(db, id) -> Model | None
    async def get_multi(db, skip, limit) -> list[Model]
    async def create(db, obj_in) -> Model
    async def update(db, db_obj, obj_in) -> Model
    async def remove(db, id) -> Model | None
```

**UserCRUD** (`crud/user.py`) — kế thừa CRUDBase, bổ sung:

```python
user_crud.get_by_username(db, username)
user_crud.get_by_email(db, email)
# create() được override để hash password trước khi lưu
```

**Thêm entity mới:**
1. Tạo `app/db/models/<entity>.py` — define ORM model
2. Export trong `models/__init__.py`
3. Tạo `app/db/crud/<entity>.py` — kế thừa `CRUDBase`
4. Export trong `crud/__init__.py`

---

## 5. Auth Endpoints

Base path: `/api/auth`

### `POST /api/auth/register` ⭐ Mới

Tạo tài khoản user mới.

**Request:**
```json
{ "username": "myuser", "email": "me@example.com", "password": "mypassword" }
```

**Response 201:**
```json
{ "id": "uuid", "username": "myuser", "email": "me@example.com", "role": "analyst" }
```

**Response 409:** Username hoặc email đã tồn tại.  
**Response 422:** Mật khẩu < 6 ký tự.

---

### `POST /api/auth/login`

Xác thực user và trả về cặp token.

**Request:**
```json
{ "username": "myuser", "password": "mypassword" }
```

**Response 200:** (Set-Cookie HTTP-Only: `refresh_token`)
```json
{
  "access_token": "<JWT>",
  "token_type": "bearer",
  "expires_in": 900
}
```

**Response 401:** Sai username/password.

---

### `POST /api/auth/refresh`

Đổi refresh token (từ Cookie) lấy access token mới và áp dụng **Token Rotation** (trả về cookie `refresh_token` mới).

**Request:** `{}` (Yêu cầu phải có Cookie HTTP-Only `refresh_token`)

**Response 200:** (Set-Cookie HTTP-Only: `refresh_token` mới)
`{ "access_token": "<JWT>", "token_type": "bearer", "expires_in": 900 }`

**Response 401:** Token hết hạn, không hợp lệ, hoặc đã bị blacklist.

---

### `POST /api/auth/logout`

Blacklist refresh token hiện tại và xoá session (Xoá cookie).

**Request:** `{}` (Yêu cầu Cookie HTTP-Only `refresh_token`)  
**Response 204 No Content:** Xoá cookie `refresh_token` khỏi trình duyệt.

---

### `GET /api/auth/me`

Lấy thông tin user hiện tại. Yêu cầu `Authorization: Bearer <access_token>`.

**Response 200:**
```json
{ "id": "uuid", "username": "myuser", "email": "me@example.com", "role": "analyst" }
```

---

## 6. JWT Token Design

| Property | Access Token | Refresh Token |
|---|---|---|
| Claim `type` | `"access"` | `"refresh"` |
| TTL mặc định | 15 phút | 7 ngày |
| Mục đích | Gọi API | Đổi lấy access token mới |

**Payload mẫu:**
```json
{ "sub": "<user-uuid>", "type": "access", "iat": 1700000000, "exp": 1700000900 }
```

---

## 7. Security Layer

| Cơ chế | Chi tiết |
|---|---|
| Password hashing | `bcrypt` (via passlib), không lưu plain text |
| Token signing | `HS256` (HMAC SHA-256), key từ `SECRET_KEY` |
| Refresh token blacklist | In-memory `set` (thread-safe với `threading.Lock`) |
| CORS | Chỉ cho phép origins trong `ALLOWED_ORIGINS` |
| DB permission | Read-only (sẽ áp dụng khi connect Data Source) |

> ⚠️ **Production TODO**: Chuyển blacklist sang **Redis** để persist qua restart.

---

## 8. Dependency: `get_current_user`

Dùng trong bất kỳ endpoint nào cần xác thực:

```python
from app.dependencies.auth import get_current_user
from app.models.auth import UserRead

@router.get("/protected")
async def protected(user: UserRead = Depends(get_current_user)):
    return {"hello": user.username}
```

Nếu token thiếu / hết hạn / sai → tự động trả về `401 Unauthorized`.

---

## 9. Các Nhóm API Đã Hoàn Thiện

Hệ thống đã triển khai đầy đủ các nhóm API phục vụ cho ứng dụng:

### 9.1. Quản lý Kết nối (Connections API)
| Method | Endpoint | Mô tả |
|---|---|---|
| `POST` | `/api/connections/test` | Kết nối thử tới RDBMS, không lưu vào DB |
| `GET` | `/api/connections` | Trả về danh sách Data Source của người dùng |
| `POST` | `/api/connections` | Thêm mới data source, mã hóa password |
| `DELETE` | `/api/connections/{id}` | Xóa một connection. Tự động dispose engine |
| `POST` | `/api/connections/{id}/introspect` | Quét cấu trúc bảng vào mạng ngữ nghĩa (Semantic Layer), tự động nhận diện primary/foreign keys và tạo embedding ngầm (background_task). |

### 9.2. Lớp Ngữ nghĩa (Semantic API)
| Method | Endpoint | Mô tả |
|---|---|---|
| `GET` | `/api/semantic/{ds_id}` | Tải toàn bộ bảng, cột, quan hệ (relationships) lên sơ đồ node dạng lưới (UI React Flow). |
| `PUT` | `/api/semantic/tables/{table_id}` | Cập nhật tên/mô tả của bảng và cột, tính toán lại embedding pgvector. |
| `POST` | `/api/semantic/relationships` | Định nghĩa lại các Entity/Relationship nếu không rà quét trúng. |

### 9.3. Xử lý Truy vấn (Chat API)
| Method | Endpoint | Mô tả |
|---|---|---|
| `POST` | `/api/chat` | Xử lý Text-to-SQL qua Agent Graph. Trả về `final_answer` (chữ), `generated_sql` (mã), `chart_config` (cấu hình vẽ biểu đồ) và `sql_results` (dữ liệu thô). Có cơ chế chặn Intent rác. |
