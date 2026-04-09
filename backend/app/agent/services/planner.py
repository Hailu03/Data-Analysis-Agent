import logging
import json
from app.agent.providers.factory import LLMFactory
from app.agent.providers.base import BaseLLMProvider
from app.agent.utils import clean_json_output

logger = logging.getLogger(__name__)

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
            # We don't use call_llm_with_retry here because the provider might handle it or we can wrap it
            res = await self.provider.ainvoke(prompt, config={"run_name": "intent_classifier"})
            intent = res.strip().lower()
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
Return ONLY a JSON array of table names. Do not output any markdown code blocks or explanations.
Example output: ["users", "orders"]

[USER QUESTION]
{question}

[AVAILABLE TABLES]
{tables_metadata}"""

        try:
            res = await self.provider.ainvoke(prompt, config={"run_name": "table_identifier"})
            content = clean_json_output(res)
            
            try:
                relevant_tables = json.loads(content)
            except json.JSONDecodeError:
                content_fixed = content.replace("'", '"')
                relevant_tables = json.loads(content_fixed)
                
            return relevant_tables if isinstance(relevant_tables, list) else []
        except Exception as e:
            logger.warning(f"Table routing failed: {e}")
            return []
