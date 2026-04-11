import logging
from typing import AsyncIterator
from app.agent.state import AgentState
from app.agent.services.planner import PlannerService
from app.agent.services.schema import SchemaService
from app.agent.services.sql import SQLService
from app.agent.services.analyst import AnalystService
from app.agent.utils import call_llm_with_retry

logger = logging.getLogger(__name__)

# Initialize services
planner = PlannerService()
schema_service = SchemaService()
sql_service = SQLService()
analyst = AnalystService()

async def classify_intent(state: AgentState) -> dict:
    """Classify if the question is a general greeting or a data query."""
    question = state.get("question", "")
    intent = await call_llm_with_retry(planner.classify_intent, question)
    return {"intent": intent}

async def handle_general(state: AgentState) -> dict:
    """Provide a direct friendly answer for greetings or general questions."""
    # This could also be moved to analyst service if needed
    from app.agent.providers.factory import LLMFactory
    provider = LLMFactory.get_provider(temperature=1.0)
    
    intent = state.get("intent")
    question = state.get("question", "")
    
    if intent == "greeting":
        return {"final_answer": "Chào bạn! Mình là DataAgent AI. Nhiệm vụ của mình là giúp bạn truy vấn và phân tích cơ sở dữ liệu. Bạn có câu hỏi nào về dữ liệu cần mình hỗ trợ không?"}
        
    prompt = f"Bạn là DataAgent AI. Hãy trả lời câu hỏi sau một cách tự nhiên và thân thiện: {question}"
    res = await call_llm_with_retry(provider.ainvoke, prompt)
    return {"final_answer": res}

async def identify_tables(state: AgentState) -> dict:
    """Identify relevant tables using vector search pre-filtering."""
    from app.db.database import AsyncSessionLocal
    from app.db.models.semantic import SemanticTable
    from sqlalchemy import select, func
    
    datasource_id = state.get("datasource_id")
    question = state.get("question", "")
    
    # Initialize engine in state
    engine = state.get("engine")
    
    # 1. Try Vector Search for candidates (Top 50)
    candidate_names = await schema_service.search_relevant_tables(datasource_id, question, limit=50)
    
    async with AsyncSessionLocal() as session:
        if not engine:
            from app.db.crud.datasource import datasource_crud
            ds = await datasource_crud.get(session, datasource_id)
            engine = ds.engine if ds else "DuckDB"

        if candidate_names:
            # 2. Fetch metadata for these candidates
            stmt = select(SemanticTable).where(
                SemanticTable.datasource_id == datasource_id,
                SemanticTable.name.in_(candidate_names)
            )
            res = await session.execute(stmt)
            tables = res.scalars().all()
        else:
            # 3. Fallback: If no vector search results (e.g. not indexed), 
            # don't load everything if it's too many.
            count_stmt = select(func.count(SemanticTable.id)).where(SemanticTable.datasource_id == datasource_id)
            count_res = await session.execute(count_stmt)
            total_count = count_res.scalar() or 0
            
            if 0 < total_count <= 30:
                stmt = select(SemanticTable).where(SemanticTable.datasource_id == datasource_id)
                res = await session.execute(stmt)
                tables = res.scalars().all()
            elif total_count > 30:
                logger.warning(f"Too many tables ({total_count}) and no vector results. Loading top 15 as hint.")
                stmt = select(SemanticTable).where(SemanticTable.datasource_id == datasource_id).limit(15)
                res = await session.execute(stmt)
                tables = res.scalars().all()
            else:
                tables = []

        table_info = "\n".join([f"- {t.name}: {t.description or 'No description'}" for t in tables])

    relevant_tables = await call_llm_with_retry(planner.identify_tables, question, table_info)
    return {"relevant_tables": relevant_tables, "engine": engine}

async def retrieve_schema(state: AgentState) -> dict:
    """Retrieve schema context based on question and relevant tables."""
    datasource_id = state.get("datasource_id")
    question = state.get("question", "")
    relevant_tables = state.get("relevant_tables", [])
    
    context = await schema_service.retrieve_context(datasource_id, question, relevant_tables)
    return {"schema_context": context, "sql_retries": 0, "sql_error": None}

async def generate_sql(state: AgentState) -> dict:
    """Generate SQL query."""
    schema_context = state.get("schema_context", "")
    question = state.get("question", "")
    sql_error = state.get("sql_error")
    engine = state.get("engine", "DuckDB")
    
    sql = await call_llm_with_retry(sql_service.generate_sql, question, schema_context, engine_type=engine, sql_error=sql_error)
    return {"generated_sql": sql}

async def execute_sql(state: AgentState) -> dict:
    """Execute SQL query."""
    datasource_id = state.get("datasource_id")
    generated_sql = state.get("generated_sql", "")
    
    if not generated_sql:
        return {"sql_error": "No SQL generated.", "sql_retries": state.get("sql_retries", 0) + 1}
        
    result = await sql_service.execute_sql(datasource_id, generated_sql)
    if result.get("sql_error"):
        result["sql_retries"] = state.get("sql_retries", 0) + 1
    return result

async def analyze_and_visualize(state: AgentState) -> dict:
    """Analyze results and generate visualization config."""
    question = state.get("question", "")
    sql = state.get("generated_sql", "")
    results = state.get("sql_results", [])
    
    analysis_result = await call_llm_with_retry(analyst.analyze_results, question, sql, results)
    return analysis_result
