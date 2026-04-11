import os
import logging
from typing import Any, AsyncIterator
from langchain_community.chat_models import ChatLiteLLM
from app.core.config import settings
from app.agent.providers.base import BaseLLMProvider

logger = logging.getLogger(__name__)

class LiteLLMProvider(BaseLLMProvider):
    """Implementation of BaseLLMProvider using LiteLLM."""
    
    def __init__(self, model_name: str, temperature: float = 1.0, **kwargs: Any):
        # Map our internal settings to environment variables expected by LiteLLM
        if settings.google_api_key:
            os.environ["GEMINI_API_KEY"] = settings.google_api_key
        if settings.openai_api_key:
            os.environ["OPENAI_API_KEY"] = settings.openai_api_key
            
        self.llm = ChatLiteLLM(
            model=model_name,
            temperature=temperature,
            **kwargs
        )

    async def ainvoke(self, prompt: str, **kwargs: Any) -> str:
        res = await self.llm.ainvoke(prompt, **kwargs)
        if isinstance(res.content, list):
            return " ".join(c.get("text", "") if isinstance(c, dict) else str(c) for c in res.content)
        return str(res.content).strip()

    async def astream(self, prompt: str, **kwargs: Any) -> AsyncIterator[str]:
        async for chunk in self.llm.astream(prompt, **kwargs):
            if chunk.content:
                yield str(chunk.content)

    async def ainvoke_structured(self, prompt: str, schema: Any, **kwargs: Any) -> Any:
        try:
            # Check if the LLM has with_structured_output (standard in modern LangChain)
            if hasattr(self.llm, "with_structured_output"):
                structured_llm = self.llm.with_structured_output(schema)
                return await structured_llm.ainvoke(prompt, **kwargs)
            else:
                # Fallback for older versions or limited models
                res = await self.ainvoke(prompt, **kwargs)
                from app.agent.utils import clean_json_output
                import json
                return schema.model_validate_json(clean_json_output(res))
        except Exception as e:
            logger.error(f"Structured output failed: {e}")
            raise e

class LLMFactory:
    """Factory for creating LLM providers."""
    
    @staticmethod
    def get_provider(model_name: str = None, temperature: float = 1.0) -> BaseLLMProvider:
        model = model_name or settings.llm_model_name
        return LiteLLMProvider(model_name=model, temperature=temperature)
