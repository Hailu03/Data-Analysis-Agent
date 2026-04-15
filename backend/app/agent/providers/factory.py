import os
import logging
from typing import Any, AsyncIterator
from langchain_community.chat_models import ChatLiteLLM
from app.core.config import settings
from app.agent.providers.base import BaseLLMProvider

import litellm

from langchain_google_genai import ChatGoogleGenerativeAI

logger = logging.getLogger(__name__)

# Fix for VertexAI/Gemini tool_choice issue and other unsupported params
litellm.drop_params = True
litellm.set_verbose = False
litellm.suppress_debug_info = True

class GoogleGenerativeAIProvider(BaseLLMProvider):
    """Native Gemini provider to avoid LiteLLM tool calling issues."""
    
    def __init__(self, model_name: str, temperature: float = 0.1, **kwargs: Any):
        self.model_name = model_name
        self.llm = ChatGoogleGenerativeAI(
            model=model_name,
            temperature=temperature,
            google_api_key=settings.google_api_key,
            streaming=True,
            **kwargs
        )

    async def ainvoke(self, prompt: str, **kwargs: Any) -> str:
        res = await self.llm.ainvoke(prompt, **kwargs)
        if isinstance(res.content, list):
            return "".join(c.get("text", "") if isinstance(c, dict) else str(c) for c in res.content)
        return str(res.content).strip()

    async def astream(self, prompt: str, **kwargs: Any) -> AsyncIterator[str]:
        async for chunk in self.llm.astream(prompt, **kwargs):
            # Check for reasoning content in additional_kwargs (used by some providers like Google/Openrouter)
            # This ensures that even if we don't return it here, the underlying stream emits the data
            # correctly for astream_events to catch it.
            
            if chunk.content:
                if isinstance(chunk.content, list):
                    yield "".join(c.get("text", "") if isinstance(c, dict) else str(c) for c in chunk.content)
                else:
                    yield str(chunk.content)

    async def ainvoke_structured(self, prompt: str, schema: Any, **kwargs: Any) -> Any:
        try:
            structured_llm = self.llm.with_structured_output(schema)
            return await structured_llm.ainvoke(prompt, **kwargs)
        except Exception as e:
            logger.error(f"Structured output failed for Gemini: {e}")
            raise e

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
            drop_params=True, # Ensure LiteLLM drops unsupported params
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
        # Ensure litellm global setting is checked
        litellm.drop_params = True
        
        try:
            # Check if the LLM has with_structured_output (standard in modern LangChain)
            if hasattr(self.llm, "with_structured_output"):
                # Force drop_params and try different methods if default fail
                try:
                    structured_llm = self.llm.with_structured_output(schema)
                    return await structured_llm.ainvoke(prompt, **kwargs)
                except Exception as structured_err:
                    err_msg = str(structured_err)
                    if "tool_choice" in err_msg or "UnsupportedParamsError" in err_msg:
                        logger.warning(f"Default structured output failed, retrying with manual parsing: {structured_err}")
                        return await self._ainvoke_structured_manual(prompt, schema, **kwargs)
                    raise structured_err
            else:
                return await self._ainvoke_structured_manual(prompt, schema, **kwargs)
        except Exception as e:
            logger.error(f"Structured output failed: {e}")
            raise e

    async def _ainvoke_structured_manual(self, prompt: str, schema: Any, **kwargs: Any) -> Any:
        """Fallback method that uses plain text prompts and manual JSON parsing."""
        schema_json = schema.model_json_schema() if hasattr(schema, "model_json_schema") else str(schema)
        
        system_instructions = (
            f"You MUST return the output as a valid JSON object matching this schema: {schema_json}. "
            f"Do not include any other text, markdown formatting like ```json, or explanations."
        )
        
        full_prompt = f"{system_instructions}\n\nUser Question: {prompt}"
        
        # Use plain ainvoke
        res_text = await self.ainvoke(full_prompt, **kwargs)
        
        from app.agent.utils import clean_json_output
        import json
        
        cleaned = clean_json_output(res_text)
        try:
            data = json.loads(cleaned)
            return schema.model_validate(data)
        except Exception as parse_err:
            logger.error(f"Manual JSON parsing failed for response: {res_text}. Error: {parse_err}")
            raise parse_err

class LLMFactory:
    """Factory for creating LLM providers."""
    
    @staticmethod
    def get_provider(model_name: str = None, temperature: float = 1.0) -> BaseLLMProvider:
        model = model_name or settings.llm_model_name
        
        # Strip provider prefixes (e.g., 'gemini/gemini-1.5-flash' -> 'gemini-1.5-flash')
        # LiteLLM uses prefixes, but native providers usually don't.
        clean_model = model.split("/")[-1] if "/" in model else model
        
        # Use native Gemini provider if model starts with gemini
        if clean_model.startswith("gemini"):
            return GoogleGenerativeAIProvider(model_name=clean_model, temperature=temperature)
            
        return LiteLLMProvider(model_name=model, temperature=temperature)
