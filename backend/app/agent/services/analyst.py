import json
import logging
from typing import AsyncIterator, Any
from app.agent.providers.factory import LLMFactory
from app.agent.providers.base import BaseLLMProvider
from app.agent.utils import clean_json_output, call_llm_with_retry

logger = logging.getLogger(__name__)

class AnalystService:
    def __init__(self, provider: BaseLLMProvider = None):
        self.provider = provider or LLMFactory.get_provider()

    async def analyze_results(self, question: str, sql: str, results: list[dict]) -> dict:
        prompt = f"""
        You are a Data Analyst AI Assistant.
        Return ONLY valid JSON with this schema:
        {{
            "final_answer": "<Vietnamese natural language answer summarizing the results>",
            "chart_config": {{
                "type": "bar|line|pie|scatter",
                "x": "<column name or null>",
                "y": "<column name or null>",
                "title": "<chart title>"
            }}
        }}
        If no chart is needed, set "chart_config" to null.
        Do not wrap the JSON in markdown fences.

        User question: {question}
        SQL executed: {sql}
        Query results: {json.dumps(results, indent=2, default=str)[:20000]}
        """
        
        try:
            # We add a name to the call so we can identify these tokens in astream_events
            res = await self.provider.ainvoke(prompt, config={"run_name": "final_analyst"})
            content = clean_json_output(res)
            
            try:
                parsed = json.loads(content)
                return {
                    "final_answer": str(parsed.get("final_answer", "")).strip() or "No text answer provided.",
                    "chart_config": parsed.get("chart_config")
                }
            except Exception:
                return {
                    "final_answer": content,
                    "chart_config": None
                }
        except Exception as e:
            logger.error(f"Analysis failed: {e}")
            return {
                "final_answer": "Xin lỗi, hiện tại dịch vụ AI đang gặp quá tải hoặc lỗi định dạng dữ liệu. Vui lòng thử lại sau giây lát.",
                "chart_config": None
            }

    async def stream_analysis(self, question: str, sql: str, results: list[dict]) -> AsyncIterator[str]:
        # Same prompt as above but we want to stream the 'final_answer' part
        # This is tricky with JSON. 
        # For simplicity in native astream, we might just ainvoke and then stream the result tokens.
        # Or we can ask LiteLLM to stream and we try to parse on the fly (hard).
        # We'll use the 'ainvoke then token stream' for reliability.
        analysis_result = await call_llm_with_retry(self.analyze_results, question, sql, results)
        answer = analysis_result["final_answer"]
        for word in answer.split(" "):
            yield word + " "
