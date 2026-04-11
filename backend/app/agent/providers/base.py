from abc import ABC, abstractmethod
from typing import Any, Optional, AsyncIterator

class BaseLLMProvider(ABC):
    """Abstract base class for LLM providers."""
    
    @abstractmethod
    async def ainvoke(self, prompt: str, **kwargs: Any) -> str:
        """Invoke the LLM for a single response."""
        pass

    @abstractmethod
    async def astream(self, prompt: str, **kwargs: Any) -> AsyncIterator[str]:
        """Stream the LLM response."""
        pass

    @abstractmethod
    async def ainvoke_structured(self, prompt: str, schema: Any, **kwargs: Any) -> Any:
        """Invoke the LLM and return a structured output (Pydantic model)."""
        pass
