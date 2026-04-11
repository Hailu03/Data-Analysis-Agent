import logging
from pydantic import BaseModel, Field
from typing import AsyncIterator, Any, Optional
from app.agent.providers.factory import LLMFactory
from app.agent.providers.base import BaseLLMProvider
from app.agent.utils import call_llm_with_retry, summarize_data

logger = logging.getLogger(__name__)

class ChartConfig(BaseModel):
    type: str = Field(..., description="bar|line|pie|scatter")
    x: Optional[str] = Field(None, description="column name for x axis")
    y: Optional[str] = Field(None, description="column name for y axis")
    title: str = Field(..., description="chart title")

class AnalysisResponse(BaseModel):
    final_answer: str = Field(..., description="Vietnamese natural language answer summarizing the results")
    chart_config: Optional[ChartConfig] = Field(None, description="Configuration for the chart if needed")

class AnalystService:
    def __init__(self, provider: BaseLLMProvider = None):
        self.provider = provider or LLMFactory.get_provider()

    async def analyze_results(self, question: str, sql: str, results: list[dict]) -> dict:
        results_summary = summarize_data(results)
        
        prompt = f"""
        You are a Data Analyst AI Assistant.
        Based on the user's question, the SQL query executed, and the results summary, 
        provide a clear Vietnamese natural language answer and a chart configuration if applicable.

        User question: {question}
        SQL executed: {sql}
        Results Summary:
        {results_summary}
        """
        
        try:
            # Using structured output for reliability
            res: AnalysisResponse = await self.provider.ainvoke_structured(
                prompt, 
                schema=AnalysisResponse,
                config={"run_name": "final_analyst"}
            )
            
            return {
                "final_answer": res.final_answer.strip() or "No text answer provided.",
                "chart_config": res.chart_config.model_dump() if res.chart_config else None
            }
        except Exception as e:
            logger.error(f"Analysis failed: {e}")
            return {
                "final_answer": "Xin lỗi, hiện tại dịch vụ AI đang gặp quá tải hoặc lỗi định dạng dữ liệu. Vui lòng thử lại sau giây lát.",
                "chart_config": None
            }

    async def stream_analysis(self, question: str, sql: str, results: list[dict]) -> AsyncIterator[str]:
        # We'll use the 'ainvoke then token stream' for reliability.
        analysis_result = await call_llm_with_retry(self.analyze_results, question, sql, results)
        answer = analysis_result["final_answer"]
        for word in answer.split(" "):
            yield word + " "
