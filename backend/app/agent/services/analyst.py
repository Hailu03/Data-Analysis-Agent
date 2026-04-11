import logging
from typing import AsyncIterator, Any, Optional
from app.agent.providers.factory import LLMFactory
from app.agent.providers.base import BaseLLMProvider
from app.agent.utils import call_llm_with_retry, summarize_data, extract_chart_config_from_text

logger = logging.getLogger(__name__)

class AnalystService:
    def __init__(self, provider: BaseLLMProvider = None):
        self.provider = provider or LLMFactory.get_provider()

    async def analyze_results(self, question: str, sql: str, results: list[dict]) -> dict:
        results_summary = summarize_data(results)
        
        prompt = f"""
        You are a Data Analyst AI Assistant.
        Based on the user's question, the SQL query executed, and the results summary, 
        provide a clear Vietnamese natural language answer.
        
        If the data can be visualized into a chart, you MUST append a JSON code block AT THE VERY END of your response with the chart configuration.
        Do NOT wrap the json block inside any other text.
        Format for chart config JSON block:
        ```json
        {{
            "type": "bar|line|pie|scatter",
            "x": "column_for_x_axis",
            "y": "column_for_y_axis",
            "title": "Chart title"
        }}
        ```

        User question: {question}
        SQL executed: {sql}
        Results Summary:
        {results_summary}
        """
        
        try:
            # Using astream to allow real-time token streaming to UI via LangGraph events
            full_response = ""
            async for chunk in self.provider.astream(
                prompt, 
                config={"run_name": "final_analyst"}
            ):
                full_response += chunk
            
            cleaned_text, chart_config = extract_chart_config_from_text(full_response)
            
            return {
                "final_answer": cleaned_text.strip() or "Đã nhận kết quả nhưng không thể tạo câu trả lời.",
                "chart_config": chart_config
            }
        except Exception as e:
            logger.error(f"Analysis failed: {e}")
            return {
                "final_answer": "Xin lỗi, hiện tại dịch vụ AI đang gặp quá tải hoặc lỗi định dạng dữ liệu. Vui lòng thử lại sau giây lát.",
                "chart_config": None
            }

    async def stream_analysis(self, question: str, sql: str, results: list[dict]) -> AsyncIterator[str]:
        analysis_result = await call_llm_with_retry(self.analyze_results, question, sql, results)
        answer = analysis_result["final_answer"]
        for word in answer.split(" "):
            yield word + " "

