import logging
from typing import AsyncIterator, Literal, Any
from langgraph.graph import StateGraph, START, END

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

logger = logging.getLogger(__name__)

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

# Compile graph
agent_graph = builder.compile()

# Mapping node names to user-friendly status messages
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
) -> AsyncIterator[dict]:
    """Run the agent using native LangGraph astream_events (v2) for granular updates."""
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

    # Use astream_events version 2
    async for event in agent_graph.astream_events(initial_state, version="v2"):
        event_type = event["event"]
        name = event["name"]
        
        # 1. Handle Node/Chain status updates
        if event_type == "on_chain_start":
            # If it's one of our graph nodes
            if name in STEP_MAPPING:
                yield {"type": "status", "step": name, "message": STEP_MAPPING[name]}
        
        # 2. Handle Token streaming (specifically from the final analysis model call)
        elif event_type == "on_chat_model_stream":
            # Identify the specific call from AnalystService we named 'final_analyst'
            if event.get("metadata", {}).get("langchain_run_name") == "final_analyst" or name == "ChatLiteLLM":
                # Only stream tokens if they exist (LiteLLM sometimes emits empty initial chunks)
                chunk = event["data"].get("chunk")
                if chunk and hasattr(chunk, "content") and chunk.content:
                    # In some LiteLLM versions content is a list
                    content = chunk.content
                    if isinstance(content, list):
                        content = "".join([c.get("text", "") for c in content if isinstance(c, dict)])
                    yield {"type": "token", "content": content}

        # 3. Handle Node output updates to keep track of state
        elif event_type == "on_chain_end":
            # If it's a node finishing, it will have the 'output'
            if name in (
                "classify_intent", "identify_tables", "retrieve_schema", 
                "generate_sql", "execute_sql", "analyze_and_visualize", "handle_general"
            ):
                output = event["data"].get("output")
                if output and isinstance(output, dict):
                    current_state.update(output)
            
            # If the WHOLE graph finished, yield the FINAL package
            # LangGraph's main chain usually has the name 'LangGraph' or similar
            if name == "LangGraph" or name == "agent_graph":
                yield {
                    "type": "final",
                    "final_answer": current_state.get("final_answer", ""),
                    "generated_sql": current_state.get("generated_sql", ""),
                    "sql_results": current_state.get("sql_results", []),
                    "chart_config": current_state.get("chart_config")
                }

async def run_agent(datasource_id: str, question: str) -> dict:
    """Entry point to run the agent synchronously."""
    state = {
        "datasource_id": datasource_id,
        "question": question,
        "sql_retries": 0
    }
    final_state = await agent_graph.ainvoke(state)
    return {
        "final_answer": final_state.get("final_answer"),
        "generated_sql": final_state.get("generated_sql"),
        "sql_results": final_state.get("sql_results", []),
        "chart_config": final_state.get("chart_config"),
    }
