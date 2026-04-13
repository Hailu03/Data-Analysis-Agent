import logging
import os
from typing import AsyncIterator, Literal, Any, Optional
from langgraph.graph import StateGraph, START, END
from langgraph.checkpoint.postgres.aio import AsyncPostgresSaver
from psycopg_pool import AsyncConnectionPool
from langchain_core.globals import set_llm_cache
from langchain_community.cache import RedisCache
from app.core.redis import redis_raw_client

from app.agent.state import AgentState
from app.agent.nodes import (
    retrieve_schema, 
    generate_sql, 
    execute_sql, 
    analyze_and_visualize, 
    classify_intent, 
    handle_general, 
    identify_tables
)
from app.core.config import settings

logger = logging.getLogger(__name__)

db_url = settings.database_url.replace("+asyncpg", "")

# Connection pool for PostgresSaver
connection_params = {
    "conninfo": db_url,
    "max_size": 10,
    "kwargs": {"autocommit": True}
}

# Redis for LLM Cache - Temporarily disabled due to serialization issues with LiteLLM/LangChain
set_llm_cache(RedisCache(redis_raw_client, ttl=3600)) 

# Define edge routing logic
def route_after_sql(state: AgentState) -> Literal["generate_sql", "analyze_and_visualize"]:
    """Decide whether to retry SQL generation or proceed to analysis."""
    if state.get("sql_error"):
        retries = state.get("sql_retries", 0)
        if retries < 3:
            logger.info(f"SQL Error encountered. Retrying. Attempt: {retries}")
            return "generate_sql"
        else:
            logger.warning("Max SQL retries reached. Proceeding to analysis with error.")
            return "analyze_and_visualize"
            
    return "analyze_and_visualize"

def route_intent(state: AgentState) -> Literal["handle_general", "identify_tables"]:
    """Route to short-circuit greetings/general questions or proceed to data retrieval."""
    intent = state.get("intent")
    if intent in ("greeting", "general"):
        return "handle_general"
    return "identify_tables"

# Build the Graph
builder = StateGraph(AgentState)

# Add Nodes
builder.add_node("classify_intent", classify_intent)
builder.add_node("handle_general", handle_general)
builder.add_node("identify_tables", identify_tables)
builder.add_node("retrieve_schema", retrieve_schema)
builder.add_node("generate_sql", generate_sql)
builder.add_node("execute_sql", execute_sql)
builder.add_node("analyze_and_visualize", analyze_and_visualize)

# Add Edges
builder.add_edge(START, "classify_intent")

builder.add_conditional_edges(
    "classify_intent",
    route_intent,
    {
        "handle_general": "handle_general",
        "identify_tables": "identify_tables"
    }
)

builder.add_edge("handle_general", END)
builder.add_edge("identify_tables", "retrieve_schema")
builder.add_edge("retrieve_schema", "generate_sql")
builder.add_edge("generate_sql", "execute_sql")

builder.add_conditional_edges(
    "execute_sql",
    route_after_sql,
    {
        "generate_sql": "generate_sql",
        "analyze_and_visualize": "analyze_and_visualize"
    }
)

builder.add_edge("analyze_and_visualize", END)

# Status messages
STEP_MAPPING = {
    "classify_intent": "Đang phân loại câu hỏi...",
    "handle_general": "Đang tạo câu trả lời...",
    "identify_tables": "Đang xác định bảng liên quan...",
    "retrieve_schema": "Đang nạp schema phù hợp...",
    "generate_sql": "Đang tạo câu SQL...",
    "execute_sql": "Đang thực thi truy vấn...",
    "analyze_and_visualize": "Đang phân tích kết quả..."
}

from app.core.db_pool import pool_manager

STEP_MAPPING = {
    "classify_intent": "Đang phân loại câu hỏi...",
    "handle_general": "Đang tạo câu trả lời...",
    "identify_tables": "Đang xác định bảng liên quan...",
    "retrieve_schema": "Đang nạp schema phù hợp...",
    "generate_sql": "Đang tạo câu SQL...",
    "execute_sql": "Đang thực thi truy vấn...",
    "analyze_and_visualize": "Đang phân tích kết quả..."
}

async def run_agent_stream(
    datasource_id: str,
    question: str,
    conversation_id: Optional[str] = None
) -> AsyncIterator[dict]:
    """Run the agent with streaming events and persistence using shared pool."""
    
    checkpointer = pool_manager.get_checkpointer()
    agent_graph = builder.compile(checkpointer=checkpointer)
    
    config = {"configurable": {"thread_id": conversation_id or "default"}}
    
    initial_state = {
        "datasource_id": datasource_id,
        "question": question,
        "intent": None,
        "schema_context": "",
        "relevant_tables": [],
        "generated_sql": "",
        "sql_error": None,
        "sql_retries": 0,
        "sql_results": [],
        "final_answer": "",
        "chart_config": None
    }

    current_state = dict(initial_state)
    accumulated_thoughts = []
    last_node = None
    
    # Mapping for friendly node names
    NODE_NAMES = {
        "classify_intent": "Phân tích ý định",
        "identify_tables": "Xác định bảng dữ liệu",
        "generate_sql": "Tạo câu lệnh SQL",
        "analyze_and_visualize": "Phân tích kết quả",
        "handle_general": "Xử lý câu hỏi"
    }

    async for event in agent_graph.astream_events(initial_state, config=config, version="v2"):
        logger.info(f"Event: {event}")
        event_type = event["event"]
        name = event["name"]
        metadata = event.get("metadata", {})
        current_node = metadata.get("langgraph_node")
        
        if event_type == "on_chain_start":
            if name in STEP_MAPPING:
                yield {"type": "status", "step": name, "message": STEP_MAPPING[name]}
        
        elif event_type == "on_chat_model_stream":
            # Stream from any chat model event to ensure we catch both thoughts and tokens
            chunk = event["data"].get("chunk")
            if chunk:
                # 1. Detect node change immediately for any model activity
                if current_node and current_node != last_node and current_node in NODE_NAMES:
                    # Clear node change header for reasoning
                    header = f"\n\n**{NODE_NAMES[current_node]}**\n"
                    accumulated_thoughts.append(header)
                    yield {"type": "thought", "content": header}
                    last_node = current_node

                # 2. Lấy nội dung "suy nghĩ" (Reasoning)
                reasoning = ""
                if hasattr(chunk, "additional_kwargs"):
                    reasoning = chunk.additional_kwargs.get("reasoning_content", "")
                elif isinstance(chunk, dict):
                    reasoning = chunk.get("additional_kwargs", {}).get("reasoning_content", "")
                
                if not reasoning:
                    if hasattr(chunk, "response_metadata"):
                        reasoning = chunk.response_metadata.get("reasoning_content", "")
                    elif isinstance(chunk, dict):
                        reasoning = chunk.get("response_metadata", {}).get("reasoning_content", "")

                if reasoning:
                    accumulated_thoughts.append(reasoning)
                    yield {"type": "thought", "content": reasoning}

                # 3. Lấy nội dung trả lời chính thức
                # CHỈ yield token cho các node tạo ra câu trả lời cuối cùng để tránh hiện "data_query" hay SQL code vào bong bóng chat
                if current_node in ["analyze_and_visualize", "handle_general"]:
                    content = ""
                    if hasattr(chunk, "content"):
                        content = chunk.content
                    elif isinstance(chunk, dict):
                        content = chunk.get("content", "")
                    
                    if isinstance(content, list):
                        content = "".join([c.get("text", "") for c in content if isinstance(c, dict)])
                    
                    if content:
                        yield {"type": "token", "content": content}

        elif event_type == "on_chain_end":
            if name in (
                "classify_intent", "identify_tables", "retrieve_schema", 
                "generate_sql", "execute_sql", "analyze_and_visualize", "handle_general"
            ):
                output = event["data"].get("output")
                if output and isinstance(output, dict):
                    current_state.update(output)
            
            if name == "LangGraph" or name == "agent_graph":
                yield {
                    "type": "final",
                    "final_answer": current_state.get("final_answer", ""),
                    "reasoning_content": "".join(accumulated_thoughts),
                    "generated_sql": current_state.get("generated_sql", ""),
                    "sql_results": current_state.get("sql_results", []),
                    "chart_config": current_state.get("chart_config")
                }

async def run_agent(
    datasource_id: str, 
    question: str, 
    conversation_id: Optional[str] = None
) -> dict:
    """Entry point to run the agent synchronously with shared persistence pool."""
    
    checkpointer = pool_manager.get_checkpointer()
    agent_graph = builder.compile(checkpointer=checkpointer)
    
    state = {
        "datasource_id": datasource_id,
        "question": question,
        "sql_retries": 0
    }
    
    config = {"configurable": {"thread_id": conversation_id or "default"}}
    final_state = await agent_graph.ainvoke(state, config=config)
    
    return {
        "final_answer": final_state.get("final_answer"),
        "generated_sql": final_state.get("generated_sql"),
        "sql_results": final_state.get("sql_results", []),
        "chart_config": final_state.get("chart_config"),
    }
