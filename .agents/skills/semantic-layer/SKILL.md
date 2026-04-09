---
name: semantic-layer
description: Sử dụng khi làm việc với lớp ngữ nghĩa (Semantic Layer) — bao gồm SemanticTable, SemanticColumn, SemanticRelationship, SemanticEmbedding, pgvector RAG, và API /api/semantic/*.
---

# Skill: Semantic Layer Engineer

## Phạm vi áp dụng
Skill này áp dụng cho:
- `backend/app/db/models/semantic.py` — ORM models của semantic layer
- `backend/app/routers/semantic.py` — API `/api/semantic/*`
- `backend/app/routers/connections.py` — Phần introspect schema
- `backend/app/services/rag_indexer.py` — Embedding service
- `frontend/src/components/SemanticLayer/` — React Flow UI
- `frontend/src/pages/SemanticLayerPage/` — Trang quản lý semantic

## 1. Data Model (`db/models/semantic.py`)

```
DataSource (1) ──────────────────┐
    │                           │
    ├── SemanticTable (N)        │ datasource_id FK
    │       │                   │
    │       ├── SemanticColumn (N) ── table_id FK
    │       │       │
    │       │       └── SemanticEmbedding (1) ── column_id FK (embedding of name+desc)
    │       │
    │       └── SemanticRelationship (N) ── from_table_id / to_table_id FK
    │
    └── SemanticEmbedding (N) ── datasource_id FK
```

### `SemanticTable`
| Column | Type | Mô tả |
|--------|------|-------|
| `id` | UUID | Primary key |
| `datasource_id` | FK | Link đến DataSource |
| `name` | String | Tên bảng vật lý (e.g. "orders") |
| `description` | String (nullable) | Mô tả business (cho LLM) |

### `SemanticColumn`
| Column | Type | Mô tả |
|--------|------|-------|
| `id` | UUID | Primary key |
| `table_id` | FK | Link đến SemanticTable |
| `name` | String | Tên cột |
| `data_type` | String | Kiểu dữ liệu (VARCHAR, INTEGER...) |
| `description` | String (nullable) | Mô tả nghiệp vụ |
| `is_primary_key` | Boolean | Đánh dấu PK |
| `is_nullable` | Boolean | Cho phép NULL |

### `SemanticRelationship`
| Column | Type | Mô tả |
|--------|------|-------|
| `id` | UUID | Primary key |
| `datasource_id` | FK | Link đến DataSource |
| `from_table_id` | FK | Bảng nguồn |
| `from_column` | String | Cột nguồn (FK column name) |
| `to_table_id` | FK | Bảng đích |
| `to_column` | String | Cột đích (PK column name) |
| `relation_type` | String | `"many-to-one"` \| `"one-to-many"` |

### `SemanticEmbedding`
| Column | Type | Mô tả |
|--------|------|-------|
| `id` | UUID | Primary key |
| `datasource_id` | FK | Link đến DataSource |
| `table_id` | FK | Link đến SemanticTable |
| `column_id` | FK | Link đến SemanticColumn |
| `embedding` | `Vector(768)` | pgvector embedding (Google embeddings = 768 dims) |

## 2. RAG Indexing (`services/rag_indexer.py`)

### `get_embedder()` — Khởi tạo embedder
```python
from app.services.rag_indexer import get_embedder

embedder = get_embedder()
if embedder:
    vector = embedder.embed_query("text to embed")  # returns List[float]
```
- Dùng `GoogleGenerativeAIEmbeddings(model="models/embedding-001")`
- Trả về `None` nếu không có `GOOGLE_API_KEY`

### Khi cần tạo embedding cho column mới:
```python
text_to_embed = f"{table_name} {column_name} {column_description or ''}"
embedding_vector = embedder.embed_query(text_to_embed)

new_embedding = SemanticEmbedding(
    id=str(uuid.uuid4()),
    datasource_id=datasource_id,
    table_id=table_id,
    column_id=column_id,
    embedding=embedding_vector
)
session.add(new_embedding)
```

## 3. API Endpoints (`routers/semantic.py`)

### `GET /api/semantic/{ds_id}`
Trả về toàn bộ schema của một datasource dạng React Flow nodes/edges.
- Yêu cầu: `Authorization: Bearer <token>`
- Response: `{ nodes: [...], edges: [...] }` format cho React Flow

### `PUT /api/semantic/tables/{table_id}`
Cập nhật `name` hoặc `description` của bảng/cột, tính toán lại embedding.
```json
{
  "name": "Đơn hàng",
  "description": "Bảng lưu thông tin đơn hàng của khách hàng",
  "columns": [
    { "id": "col-uuid", "description": "Mã khách hàng" }
  ]
}
```

### `POST /api/semantic/relationships`
Tạo relationship thủ công nếu introspect không nhận ra:
```json
{
  "datasource_id": "ds-uuid",
  "from_table_id": "table-uuid",
  "from_column": "customer_id",
  "to_table_id": "customers-table-uuid",
  "to_column": "id",
  "relation_type": "many-to-one"
}
```

## 4. Introspection Flow (`routers/connections.py`)

`POST /api/connections/{id}/introspect` kích hoạt introspect schema:

```
1. Kết nối tới external DB (dùng pool.get_engine)
2. Dùng SQLAlchemy inspect() để đọc tất cả tables + columns + FKs
3. Lưu vào SemanticTable, SemanticColumn, SemanticRelationship
4. Tạo embeddings cho mỗi column (background task)
```

**Quy tắc khi sửa introspection:**
- Tự động nhận diện primary keys từ `inspector.get_pk_constraint`
- Tự động nhận diện foreign keys từ `inspector.get_foreign_keys`
- Embedding được tạo trong background task để không block response
- Nếu bảng đã tồn tại → UPDATE thay vì INSERT để không duplicate

## 5. pgvector Query Pattern

Trong node `retrieve_schema` (graph agent), pgvector được query như sau:
```python
from sqlalchemy import select

stmt = (
    select(SemanticEmbedding)
    .where(SemanticEmbedding.datasource_id == datasource_id)
    .order_by(SemanticEmbedding.embedding.cosine_distance(query_vector))
    .limit(15)
)
```

**Lưu ý quan trọng:**
- Vector dimension phải nhất quán: `Vector(768)` cho Google embeddings
- Index pgvector cần được tạo để query nhanh trên production
- `cosine_distance` đo sự tương đồng ngữ nghĩa — giá trị càng nhỏ càng giống

## 6. React Flow Component (`components/SemanticLayer/`)

SemanticLayer component dùng React Flow để visualize schema dạng node-edge diagram:
- Mỗi bảng = 1 node (hiện tên + mô tả + danh sách cột)
- Relationship = 1 edge có label
- Cho phép drag & drop để sắp xếp
- Click vào node → mở edit panel (trong SemanticLayerPage)

**Props chuẩn:**
```tsx
interface SemanticLayerProps {
  datasourceId: string;
  onTableEdit: (tableId: string) => void;
}
```

## 7. Khi thêm loại metadata mới

Nếu muốn thêm metadata (ví dụ: column category, business tags):
1. Thêm column vào `SemanticColumn` ORM model
2. Cập nhật Pydantic schema trong `models/semantic.py`
3. Cập nhật PUT endpoint để nhận và lưu giá trị
4. Cân nhắc có cần embed lại embedding hay không (nếu ảnh hưởng ngữ nghĩa → có)
