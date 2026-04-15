from typing import TypedDict, Annotated, List, Optional, Any
from langchain_core.messages import BaseMessage

def limit_sql_results(current: List[dict], new: List[dict]) -> List[dict]:
    """Limits SQL results to the first 5 rows to save memory/context."""
    # If it's a list, take the first 5. If not (e.g. error msg), return as is.
    if isinstance(new, list):
        return new[:5]
    return new

class AgentState(TypedDict):
    """
    The state dictionary that gets passed from node to node in our LangGraph.
    """
    # Inputs
    datasource_id: str
    question: str
    engine: Optional[str]
    instructions: Optional[str]
    sql_samples: Optional[List[dict]]
    
    # Intent
    intent: Optional[str]
    
    # RAG Context
    relevant_tables: List[str]
    schema_context: str
    
    # SQL Gen & Exec
    generated_sql: str
    native_sql: Optional[str]
    sql_error: Optional[str]
    sql_retries: int

    sql_results: Annotated[List[dict], limit_sql_results]
    
    # Output
    final_answer: str
    chart_config: Optional[dict]
