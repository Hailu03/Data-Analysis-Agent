import logging
import time
import hashlib
from typing import AsyncIterator
from app.agent.state import AgentState
from app.agent.services.planner import PlannerService
from app.agent.services.schema import SchemaService
from app.agent.services.sql import SQLService
from app.agent.services.analyst import AnalystService
from app.agent.utils import call_llm_with_retry
from app.core.redis import redis_client
from app.services.wren_compiler import wren_compiler
from app.db.database import AsyncSessionLocal

logger = logging.getLogger(__name__)

# Initialize services
planner = PlannerService()
schema_service = SchemaService()
sql_service = SQLService()
analyst = AnalystService()

# Cache TTL
CACHE_TTL = 3600  # 1 hour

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
    
    # Using astream to catch reasoning tokens for non-data queries as well
    full_response = ""
    async for chunk in provider.astream(prompt):
        full_response += chunk
        
    return {"final_answer": full_response.strip()}

async def identify_tables(state: AgentState) -> dict:
    """Identify relevant tables using vector search pre-filtering."""
    from app.db.models.semantic import SemanticTable
    from sqlalchemy import select, func
    
    datasource_id = state.get("datasource_id")
    question = state.get("question", "")
    
    # Initialize engine in state
    engine = state.get("engine")
    
    # 1. Try Vector Search for candidates (Top 50)
    candidate_names = await schema_service.search_relevant_tables(datasource_id, question, limit=50)
    
    async with AsyncSessionLocal() as session:
        from app.db.crud.datasource import datasource_crud
        ds = await datasource_crud.get(session, datasource_id)
        if not engine:
            engine = ds.engine if ds else "DuckDB"
        
        instructions = ds.instructions if ds else None
        sql_samples = ds.sql_samples if ds else None

        if candidate_names:
            # Bypass LLM and use Vector Search candidates directly (Top 15)
            relevant_tables = candidate_names[:15]
        else:
            # Fallback: if no vector candidates, return top 15 tables blindly
            stmt = select(SemanticTable.name).where(SemanticTable.datasource_id == datasource_id).limit(15)
            res = await session.execute(stmt)
            relevant_tables = list(res.scalars().all())

    return {
        "relevant_tables": relevant_tables, 
        "engine": engine, 
        "instructions": instructions, 
        "sql_samples": sql_samples
    }

async def retrieve_schema(state: AgentState) -> dict:
    """Retrieve schema context based on question and relevant tables. Cached in Redis for 1 day."""
    datasource_id = state.get("datasource_id")
    question = state.get("question", "")
    relevant_tables = state.get("relevant_tables", [])
    
    cache_key = f"schema_cache:{datasource_id}"
    
    # Check Redis cache first
    cached_context = redis_client.get(cache_key)
    if cached_context:
        logger.info(f"Using Redis cached schema context for datasource {datasource_id}")
        return {"schema_context": cached_context, "sql_retries": 0, "sql_error": None}

    # Retrieve context from Vector DB
    context = await schema_service.retrieve_context(datasource_id, question, relevant_tables)
    
    # Update Redis cache
    redis_client.set(cache_key, context, ex=CACHE_TTL)
    
    return {"schema_context": context, "sql_retries": 0, "sql_error": None}

async def generate_sql(state: AgentState) -> dict:
    """Generate SQL query."""
    start_time = time.time()
    datasource_id = state.get("datasource_id")
    question = state.get("question", "")
    sql_error = state.get("sql_error")
    
    # Check cache if there is no error (we don't want to use bad SQL)
    cache_key = None
    if not sql_error and datasource_id and question:
        hashed_q = hashlib.md5(question.strip().lower().encode()).hexdigest()
        cache_key = f"sql_cache:{datasource_id}:{hashed_q}"
        cached_sql = redis_client.get(cache_key)
        if cached_sql:
            logger.info(f"Using cached SQL for question: {question} (Time: {time.time() - start_time:.2f}s)")
            return {"generated_sql": cached_sql}

    schema_context = state.get("schema_context", "")
    engine = state.get("engine", "DuckDB")
    instructions = state.get("instructions")
    sql_samples = state.get("sql_samples")
    
    # Update Node to tell LLM to generate SEMANTIC SQL
    logger.info(f"Starting Semantic SQL generation for engine {engine}...")
    sql = await call_llm_with_retry(
        sql_service.generate_sql, 
        question, 
        schema_context, 
        engine_type="Semantic", # Inform prompt to use semantic names
        sql_error=sql_error,
        instructions=instructions,
        sql_samples=sql_samples
    )
    
    logger.info(f"Semantic SQL generation finished in {time.time() - start_time:.2f}s")
    
    # Save to cache if no error
    if not sql_error and sql and cache_key:
        redis_client.set(cache_key, sql, ex=CACHE_TTL)

    return {"generated_sql": sql}

async def validate_semantic_sql(state: AgentState) -> dict:
    """Validate Semantic SQL and transpile to Native SQL using Wren Engine."""
    semantic_sql = state.get("generated_sql")
    if not semantic_sql:
        return {"sql_error": "No Semantic SQL generated."}
    
    engine = state.get("engine")
    if engine and engine.lower() == "powerbi":
        # PowerBI uses DAX directly, bypass Wren transpilation
        logger.info("Bypass Wren transpilation for PowerBI (DAX)")
        return {"native_sql": semantic_sql, "sql_error": None}
        
    datasource_id = state.get("datasource_id")
    result = await wren_compiler.transpile_sql(datasource_id, semantic_sql, engine=engine)
    
    if result["status"] == "success":
        logger.info(f"Semantic SQL: {semantic_sql}")
        logger.info(f"Native SQL: {result['native_sql']}")
        return {
            "native_sql": result["native_sql"],
            "sql_error": None
        }
    else:
        # Format a more instructional error for the LLM
        error_msg = result['error_message']
        instructional_error = (
            f"Wren Engine Error: {error_msg}\n"
            "Tip: Check if you are comparing different data types (e.g. string vs int) or if the column name exists in the schema. "
            "If searching for an entity, ensure you are using the correct text column and appropriate filtering (e.g. ILIKE or LOWER)."
        )
        logger.error(f"Wren Transpilation Error: {error_msg}")
        return {
            "sql_error": instructional_error,
            "sql_retries": state.get("sql_retries", 0) + 1
        }

async def execute_sql(state: AgentState) -> dict:
    """Execute SQL query."""
    start_time = time.time()
    datasource_id = state.get("datasource_id")
    # Execute the NATIVE SQL instead of generated_sql
    native_sql = state.get("native_sql")
    
    if not native_sql:   
        return {"sql_error": "No Native SQL available for execution.", "sql_retries": state.get("sql_retries", 0) + 1}
    
    logger.info(f"Starting SQL execution for datasource {datasource_id}...")
    result = await sql_service.execute_sql(datasource_id, native_sql)
    
    duration = time.time() - start_time
    if result.get("sql_error"):
        logger.error(f"SQL execution failed in {duration:.2f}s: {result.get('sql_error')}")
        result["sql_retries"] = state.get("sql_retries", 0) + 1
    else:
        logger.info(f"SQL execution successful in {duration:.2f}s. Rows returned: {len(result.get('sql_results', []))}")
        
    return result

async def analyze_and_visualize(state: AgentState) -> dict:
    """Analyze results and generate visualization config."""
    start_time = time.time()
    question = state.get("question", "")
    sql = state.get("native_sql", "")
    results = state.get("sql_results", [])
    
    logger.info("Starting result analysis...")
    analysis_result = await call_llm_with_retry(analyst.analyze_results, question, sql, results)
    logger.info(f"Analysis finished in {time.time() - start_time:.2f}s")
    
    return analysis_result
