# 🚀 DataAgent

[![Python](https://img.shields.io/badge/Python-3.10%2B-blue?logo=python&logoColor=white)](https://www.python.org/)
[![React](https://img.shields.io/badge/React-19-blue?logo=react&logoColor=white)](https://reactjs.org/)
[![FastAPI](https://img.shields.io/badge/FastAPI-v0.100%2B-009688?logo=fastapi&logoColor=white)](https://fastapi.tiangolo.com/)
[![LangGraph](https://img.shields.io/badge/LangGraph-Agentic_AI-orange)](https://github.com/langchain-ai/langgraph)
[![License: MIT](https://img.shields.io/badge/License-MIT-yellow.svg)](https://opensource.org/licenses/MIT)

**DataAgent** is a state-of-the-art AI-powered Business Intelligence (BI) platform designed to bridge the gap between complex databases and natural language. It empowers business users to query data, generate insights, and visualize results directly through a conversational interface, powered by an advanced **Semantic Layer** and **Agentic AI** orchestration.

---

## ✨ Key Features

- **⚡ DuckDB Federated Query Engine:** A high-performance execution layer that attaches and queries across multiple sources:
    - **Remote DBs:** PostgreSQL, MySQL, and SQLite.
    - **Local Files:** High-speed processing of CSV, Excel (`.xlsx`, `.xls`), and Parquet.
    - **Cloud Integration:** Syncing and caching Google Sheets for immediate analysis.
- **🧠 AI Reasoning (Thinking):** Captures and displays the AI's internal logic, decision-making, and SQL planning in real-time. Supports specialized **Reasoning Models** (e.g., Gemma 4, Gemini Thinking) with high-fidelity output.
- **🌊 Categorized Streaming:** Token-by-token streaming for both reasoning and answers, categorized by logical phases (Intent Analysis, SQL Generation, Result Interpretation) for maximum transparency.
- **🗣️ Hybrid Text-to-SQL:** Ask questions that seamlessly join data between your production PostgreSQL and uploaded local files.
- **🧠 Advanced Semantic Layer:** Define business metrics, human-readable descriptions, and complex relationships (One-to-One, Many-to-One) to guide the AI.
- **🔍 RAG-Powered Context:** Uses `pgvector` with Gemini embeddings (3072 dimensions) to retrieve relevant schema context for high-accuracy SQL generation.
- **📊 Interactive Visualizations:** Dynamic charting (Bar, Line, Area, etc.) using Recharts based on real-time data.
- **🧪 Expert SQL Tools:** Preview, validate, and manually edit generated SQL before execution.
- **💾 Persistent Logic:** All AI reasoning steps are stored in the database, allowing you to review the "why" behind any past answer at any time.

---

## 🛠️ Tech Stack

### Backend
- **Framework:** [FastAPI](https://fastapi.tiangolo.com/)
- **Federated Engine:** [DuckDB](https://duckdb.org/) (Connecting Postgres, MySQL, SQLite, CSV, Excel, etc.)
- **Orchestration:** [LangGraph](https://github.com/langchain-ai/langgraph) & [LangChain](https://github.com/langchain-ai/langchain)
- **Database (App State):** [PostgreSQL](https://www.postgresql.org/) (User profiles, Workspace metadata)
- **ORM/Schema:** [SQLAlchemy](https://www.sqlalchemy.org/) & [Pydantic](https://docs.pydantic.dev/)
- **Vector Search:** [pgvector](https://github.com/pgvector/pgvector) for RAG-based context retrieval

### Frontend
- **Framework:** [React 19](https://react.dev/) (Vite)
- **Language:** [TypeScript](https://www.typescriptlang.org/)
- **Styling:** Vanilla CSS & Modern Responsive Design
- **Visualization:** [Recharts](https://recharts.org/) & [React Flow](https://reactflow.dev/)
- **Icons:** [Lucide React](https://lucide.dev/)

---

## 🚀 Getting Started

### Prerequisites
- Python 3.10+
- Node.js 18+
- Docker & Docker Compose (optional)
- Google Gemini API Key (or other LLM providers)

### Local Setup

#### 1. Clone the repository
```bash
git clone https://github.com/your-username/DataAgentV1.git
cd DataAgentV1
```

#### 2. Backend Configuration
```bash
cd backend
python -m venv venv
source venv/bin/activate  # On Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env and add your GOOGLE_API_KEY
python -m uvicorn app.main:app --reload
```

#### 3. Frontend Configuration
```bash
cd ../frontend
npm install
npm run dev
```
Open [http://localhost:5173](http://localhost:5173) to see the application.

### Docker setup
```bash
docker-compose up --build
```

---

## 📐 Architecture

DataAgent uses a tiered architecture to ensure scalability and reliability:

1.  **Chat UI:** Modern React interface for user interaction with deep integration for **AI Reasoning** toggles and real-time status tracking.
2.  **FastAPI Gateway:** Handles API requests, authentication, and workspace management. Stores metadata and **Persistent Reasoning Logs** in PostgreSQL.
3.  **LangGraph Agent:** Orchestrates the flow between understanding intent, retrieving semantic metadata (RAG), generating SQL, and analyzing results while streaming thoughts.
4.  **DuckDB Execution Layer:** The "Engine Room" that attaches various data sources (Remote DBs & Local Files) on-the-fly to execute federated queries.
5.  **Semantic Layer:** A dedicated database schema mapping business terms to technical structures.
6.  **Reasoning Storage:** Dedicated database column to store full AI logic chains for historical retrieval and error analysis.

<p align="center">
  <img src="docs/images/Screenshot%202026-04-10%20110557.png" />
</p>

---

## 📸 Screenshots

| Chat Interface | Semantic Layer Management |
| :---: | :---: |
| ![Chat UI Placeholder](docs/images/Screenshot%202026-04-09%20141924.png) | ![Semantic Sidebar Placeholder](docs/images/Screenshot%202026-04-09%20142020.png) |

---

## 🤝 Contributing

We welcome contributions! Please follow these steps:
1.  Fork the repository.
2.  Create a new branch (`git checkout -b feature/your-feature`).
3.  Commit your changes (`git commit -m 'Add some feature'`).
4.  Push to the branch (`git push origin feature/your-feature`).
5.  Open a Pull Request.

---

## 📄 License

This project is licensed under the MIT License - see the [LICENSE](LICENSE) file for details.

---

## 📞 Support

For any questions or support, please open an issue or contact haib1304@gmail.com.

Built with ❤️ by the DataAgent Team.
