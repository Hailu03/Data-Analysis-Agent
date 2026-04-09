---
name: langgraph-engineer
description: Sử dụng khi xây dựng hoặc sửa đổi các Node, Edge, hoặc State trong LangGraph Agent Graph tại backend/app/agent/.
---

# Skill: LangGraph Engineer

## Phạm vi áp dụng
Skill này áp dụng cho mọi thay đổi trong `backend/app/agent/`:
- `state.py` — Định nghĩa `AgentState`
- `nodes.py` — Các node xử lý logic
- `graph.py` — Kết nối các node thành graph

## 1. Cấu trúc AgentState (`state.py`)

`AgentState` là `TypedDict` trung tâm được truyền qua mọi node:

```python
class AgentState(TypedDict):
    # Inputs
    datasource_id: str        # ID của data source người dùng đang query
    question: str             # Câu hỏi gốc từ người dùng

    # Intent Classification
    intent: Optional[str]     # "greeting" | "general" | "data_query"

    # RAG Context (từ pgvector)
    schema_context: str       # Chuỗi mô tả bảng/cột tìm thấy

    # SQL Pipeline
    generated_sql: str        # SQL được LLM sinh ra
    sql_error: Optional[str]  # Lỗi nếu SQL thực thi thất bại
    sql_retries: int          # Số lần đã retry (max = 3)
    sql_results: List[dict]   # Kết quả truy vấn (tối đa 700 rows)

    # Output
    final_answer: str         # Câu trả lời ngôn ngữ tự nhiên
    chart_config: Optional[dict]  # Config biểu đồ (nếu có)
```

**Quy tắc bắt buộc:**
- Mỗi node nhận `state: AgentState` và **luôn trả về một `dict`** chỉ chứa các key cần cập nhật.
- KHÔNG trả về toàn bộ `AgentState` — chỉ trả về những key thay đổi.

## 2. Các Node hiện có (`nodes.py`)

### `classify_intent(state)` → `{"intent": "..."}`
- Fast-path rule-based cho các greeting đơn giản (hi, hello, chào,...)
- Dùng `ChatGoogleGenerativeAI(model="gemma-3-27b-it", temperature=0.0)` cho các trường hợp khó
- Output: `"greeting"` | `"general"` | `"data_query"`
- Nếu LLM thất bại → **default về `"data_query"`** (an toàn hơn là bỏ qua)

### `handle_general(state)` → `{"final_answer": "..."}`
- Dùng khi intent là `"greeting"` hoặc `"general"`
- Greeting → hardcoded response
- General → LLM trả lời tự do với model `gemma-3-27b-it`

### `retrieve_schema(state)` → `{"schema_context": "...", "sql_retries": 0, "sql_error": None}`
- Dùng `pgvector` cosine distance để tìm 15 SemanticEmbedding gần nhất
- Reconstruct context string từ `SemanticTable` + `SemanticColumn` + `SemanticRelationship`
- Session: dùng `AsyncSessionLocal()` từ `app.db.database`
- Bao gồm: matched columns + **tất cả Primary Key** (cần cho JOIN)
- Đặt lại `sql_retries = 0` và `sql_error = None` khi bắt đầu pipeline mới

### `generate_sql(state)` → `{"generated_sql": "..."}`
- Model: `ChatGoogleGenerativeAI(model="gemma-3-27b-it", temperature=0.0)`
- **Yêu cầu bắt buộc trong prompt:**
  - Chỉ dùng lệnh SELECT (không INSERT/UPDATE/DELETE)
  - Xử lý NULL: dùng `IS NOT NULL` hoặc `NULLS LAST` khi ORDER BY
  - Chỉ trả về raw SQL, không markdown fences (` ```sql `` `)
- Nếu `sql_error` tồn tại → thêm phần `[PREVIOUS ERROR]` vào prompt để self-correction

### `execute_sql(state)` → `{"sql_results": [...], "sql_error": None}` hoặc `{"sql_error": "...", "sql_retries": N+1}`
- Lấy datasource qua `datasource_crud.get_with_password(session, id)`
- Lấy engine qua `get_engine(ds, plain_pw)` từ `app.db.pool`
- Nếu postgres + có `schema_name`: set `search_path` trước khi query
- Hard limit: **700 rows** (`rows[:700]`)
- Nếu lỗi → tăng `sql_retries` lên 1

### `analyze_and_visualize(state)` → `{"final_answer": "...", "chart_config": {...} | None}`
- Model: `ChatGoogleGenerativeAI(model="gemini-3.1-flash-lite-preview", temperature=0.1)`
- Dùng tool calling với `@tool render_chart(chart_type, x_axis, y_axis, title)`
- `chart_config` format: `{"type": "bar"|"line"|"pie"|"scatter", "x": col_name, "y": col_name, "title": "..."}`
- Giới hạn json dump: 30,000 ký tự để tránh context overflow

## 3. Luồng Graph (`graph.py`)

```
START
  └→ classify_intent
       ├→ [greeting|general] → handle_general → END
       └→ [data_query] → retrieve_schema → generate_sql → execute_sql
                                                              ├→ [sql_error & retries<3] → generate_sql (loop)
                                                              └→ [no error | retries>=3] → analyze_and_visualize → END
```

**Edge functions:**
- `route_intent(state)`: `"handle_general"` nếu intent là `"greeting"` hoặc `"general"`, còn lại `"retrieve_schema"`
- `route_after_sql(state)`: Nếu `sql_error` và `sql_retries < 3` → `"generate_sql"` (retry), còn lại → `"analyze_and_visualize"`

## 4. Khi thêm Node mới

1. Định nghĩa async function trong `nodes.py` với signature `async def my_node(state: AgentState) -> dict:`
2. Import vào `graph.py`
3. Thêm vào graph: `builder.add_node("my_node", my_node)`
4. Thêm edge: `builder.add_edge(...)` hoặc `builder.add_conditional_edges(...)`
5. Nếu thêm field mới vào state → cập nhật `AgentState` trong `state.py` và `initial_state` trong `run_agent()`

## 5. Khi thêm field mới vào AgentState

Cập nhật 3 chỗ:
1. `state.py` → thêm field vào `AgentState`
2. `graph.py` → thêm giá trị mặc định vào `initial_state` dict trong `run_agent()`
3. `graph.py` → thêm vào return dict của `run_agent()` nếu muốn expose ra API

## 6. Models và Dependencies

| Import | Từ đâu |
|--------|--------|
| `AsyncSessionLocal` | `app.db.database` |
| `SemanticEmbedding, SemanticColumn, SemanticTable, SemanticRelationship` | `app.db.models.semantic` |
| `datasource_crud` | `app.db.crud.datasource` |
| `get_engine` | `app.db.pool` |
| `get_embedder` | `app.services.rag_indexer` |
| `AgentState` | `app.agent.state` |

## 7. Tích hợp với Chat API

Agent được gọi qua `run_agent(datasource_id, question)` trong `app/routers/chat.py` → router POST `/api/chat`.
Kết quả trả về: `{"final_answer", "generated_sql", "sql_results", "chart_config"}`.