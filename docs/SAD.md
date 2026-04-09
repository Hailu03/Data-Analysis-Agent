# Software Architecture Document (SAD) - DataAgent

## 1. Architecture Overview

DataAgent follows a **Federated Agentic Architecture**. It separates the "Brain" (LLM reasoning and planning) from the "Execution Engine" (DuckDB-powered federation) and the "Semantic Memory" (pgvector-stored business logic).

```mermaid
graph TD
    User((User)) -->|React + Vite| FE[Frontend Layer]
    FE <-->|REST / Streaming| BE[FastAPI Backend]
    
    subgraph "AI Brain (LangGraph)"
        Agent[Orchestrator Agent]
        RAG[Semantic Retriever]
        SQLGen[SQL Generator]
    end
    
    BE <--> Agent
    Agent --> RAG
    RAG --> PG
    Agent --> SQLGen
    
    subgraph "Execution & Storage"
        DuckDB[DuckDB Federated Layer]
        PG[(PostgreSQL - App State)]
        Files[(Workspace Files - CSV/XLSX)]
        Remote[(Remote DBs - MySQL/SQLite)]
    end
    
    SQLGen --> DuckDB
    DuckDB --> Remote
    DuckDB --> Files
    DuckDB --> PG
```

---

## 2. Core Layers

### 2.1. Frontend Layer (React 19 + TypeScript)
- **Dynamic Routing:** Workspace-centric navigation (DataSources, Semantic Layer, Chat).
- **Visualization:** Recharts-based engine that maps AI-generated `chart_config` to responsive UI components.
- **Conversational UI:** Support for **Token Streaming** to reduce "Time to First Token" and improve user engagement.
- **Theme Support:** Global context for Light/Dark modes and Internationalization (i18n).

### 2.2. Backend & API Layer (FastAPI)
- **FastAPI Gateway:** Handles authentication (JWT), workspace management, and routing.
- **Persistence Layer:** Uses SQLAlchemy with PostgreSQL to store:
    - User profiles & Workspace metadata.
    - Chat history & Conversation states.
    - Semantic Layer definitions (Tables, Columns, Relationships, Metrics).
- **Workspace File Storage:** Manages local filesystem storage for uploaded analytical files (CSV, Excel).

### 2.3. AI Agent Layer (LangGraph)
The system uses a stateful graph to handle complexities and self-correction:
1.  **Intent Classification:** Fast-path for greetings vs. analytical queries.
2.  **Two-Stage RAG (Schema Retrieval):**
    - *Candidate Selection:* Table-level vector search (`pgvector`) to find relevant datasets.
    - *Context Inflation:* Column-level vector search + Primary Key / Foreign Key inclusion to build a minimal yet complete context for the LLM.
3.  **SQL Generation:** Gemini 3.1 powered transformation of context + natural language into SQL.
4.  **Self-Correction Loop:** If execution fails, the agent receives the error traceback and attempts to fix the query (up to 3 retries).

### 2.4. Federated Execution Layer (DuckDB)
The "Secret Sauce" of DataAgent:
- **Dynamic Attachment:** DuckDB attaches remote PostgreSQL/MySQL/SQLite databases and local CSV/Excel/Parquet files on-the-fly.
- **Hybrid Joins:** Allows the user to query a production database and JOIN it with a local Excel file in a single prompt.
- **In-Memory Performance:** Queries are executed in a transient memory-resident DuckDB instance for maximum speed and security isolation.

---

## 3. Data Storage & Management

| Category | Technology | Details |
|---|---|---|
| **App Database** | PostgreSQL 16 | Stores system metadata, auth, and semantic configs. |
| **Vector Search** | pgvector | Stores 3072-dimension embeddings (Gemini 001) for metadata RAG. |
| **Federated Engine** | DuckDB | Orchestrates multi-source queries (Files + DBs). |
| **Workspace Files** | Local Disk / S3 | Persistent storage for CSV, XLSX, and Parquet uploads. |
| **Caching** | DuckDB / In-Memory | Caches Google Sheet exports and temporary query results. |

---

## 4. Key Workflows

### 4.1. Workspace Data Ingestion
1. User uploads a `.csv` or links a Google Sheet.
2. System saves the file and registers metadata in `workspace_files`.
3. An background worker or service triggers embedding generation for the file's columns.
4. Data is now available for the Agent to join with other sources.

### 4.2. Hybrid Querying (Federation)
1. User: *"Compare sales in our PG database with the quotas in my uploaded Excel file."*
2. **SchemaService** retrieves metadata for both the PG table and the Excel virtual table.
3. **SQLService** generates a query that joins across the attached sources.
4. **DuckDBService** creates an `execution_context`, manages the `ATTACH` statements, and runs the query.

---

## 5. Security Architecture

- **Read-Only Enforcement:** DuckDB connections are initialized with read-only constraints for remote sources.
- **Isolated Execution:** Every chat query runs in a fresh, isolated memory context.
- **Encrypted Credentials:** Datasource passwords are encrypted at rest using AES-256 (Fernet).
- **Token-Based Auth:** Strictly enforced JWT-based access for all workspace and data APIs.

---

## 6. Technology Stack

- **Backend:** FastAPI, LangGraph, DuckDB, SQLAlchemy, pgvector.
- **AI Models:** Google Gemini 3.1 Flash / Pro, Gemini Embedding 001.
- **Frontend:** React 19, Vite, Recharts, Lucide React, CSS Modules.
- **Infrastructure:** Docker, Docker Compose, Nginx.