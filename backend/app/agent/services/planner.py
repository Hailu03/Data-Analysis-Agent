import logging
from pydantic import BaseModel, Field
from typing import List
from app.agent.providers.factory import LLMFactory
from app.agent.providers.base import BaseLLMProvider

logger = logging.getLogger(__name__)

class TableRouting(BaseModel):
    relevant_tables: List[str] = Field(..., description="List of table names needed to answer the question")

class PlannerService:
    def __init__(self, provider: BaseLLMProvider = None):
        self.provider = provider or LLMFactory.get_provider()

    async def classify_intent(self, question: str) -> str:
        # Simple rule-based fast path
        lower_q = question.strip().lower()
        greetings = ["hi", "hello", "chào", "xin chào", "hey", "chào bạn"]
        if lower_q in greetings or (len(lower_q.split()) <= 2 and any(g in lower_q for g in greetings)):
            return "greeting"

        prompt = f'''You are an intent classifier for a Data Analyst AI Assistant.
Determine the intent of the following user message. Output ONLY one of these exact words:
- 'greeting': if it is a simple greeting or very short non-substantive chat (e.g. hi, hello).
- 'data_query': if it aims to query, analyze, or ask about data in a database.
- 'general': if it is a general knowledge question or request that does NOT require querying a database.

User message: {question}'''
        
        try:
            # Using astream to catch reasoning tokens in real-time
            full_response = ""
            async for chunk in self.provider.astream(prompt, config={"run_name": "intent_classifier"}):
                full_response += chunk
            
            intent = full_response.strip().lower()
            if "data_query" in intent:
                return "data_query"
            elif "general" in intent:
                return "general"
            return "greeting"
        except Exception as e:
            logger.warning(f"Intent classification failed: {e}")
            return "data_query"

    async def identify_tables(self, question: str, tables_metadata: str) -> list[str]:
        prompt = f"""You are a database routing agent.
Given the user's question and a list of available tables, identify WHICH tables are needed to answer the question.

[USER QUESTION]
{question}

[AVAILABLE TABLES]
{tables_metadata}"""

        try:
            res: TableRouting = await self.provider.ainvoke_structured(
                prompt, 
                schema=TableRouting,
                config={"run_name": "table_identifier"}
            )
            return res.relevant_tables
        except Exception as e:
            logger.warning(f"Table routing failed: {e}")
            return []
