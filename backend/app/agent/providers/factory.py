import os
from typing import Any, AsyncIterator
from langchain_community.chat_models import ChatLiteLLM
from app.core.config import settings
from app.agent.providers.base import BaseLLMProvider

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

class LLMFactory:
    """Factory for creating LLM providers."""
    
    @staticmethod
    def get_provider(model_name: str = None, temperature: float = 1.0) -> BaseLLMProvider:
        model = model_name or settings.llm_model_name
        return LiteLLMProvider(model_name=model, temperature=temperature)
