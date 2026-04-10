from typing import TypedDict, Annotated, List, Optional, Any
from langchain_core.messages import BaseMessage

class AgentState(TypedDict):
    """
    The state dictionary that gets passed from node to node in our LangGraph.
    """
    # Inputs
    datasource_id: str
    question: str
    engine: Optional[str]
    
    # Intent
    intent: Optional[str]
    
    # RAG Context
    relevant_tables: List[str]
    schema_context: str
    
    # SQL Gen & Exec
    generated_sql: str
    sql_error: Optional[str]
    sql_retries: int
    sql_results: List[dict]
    
    # Output
    final_answer: str
    chart_config: Optional[dict]
