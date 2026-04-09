import re
import json
import asyncio
import logging

logger = logging.getLogger(__name__)

def clean_json_output(content: str) -> str:
    """Extract JSON block from a string and fix common LLM formatting issues."""
    # 1. Remove markdown code blocks
    match = re.search(r"```(?:json)?\s*([\s\S]*?)\s*```", content)
    if match:
        content = match.group(1).strip()
    else:
        # 2. If no code block, try to find the start and end of JSON list/object
        content = content.strip()
        sq_start = content.find('[')
        brace_start = content.find('{')
        
        start_idx = -1
        if sq_start != -1 and (brace_start == -1 or sq_start < brace_start):
            start_idx = sq_start
            end_idx = content.rfind(']')
        elif brace_start != -1:
            start_idx = brace_start
            end_idx = content.rfind('}')
            
        if start_idx != -1 and end_idx != -1:
            content = content[start_idx:end_idx+1]
    return content.strip()

async def call_llm_with_retry(func, *args, max_retries=2, initial_delay=2.0, **kwargs):
    """Wrapper to handle 503 UNAVAILABLE with exponential backoff."""
    # Note: 'func' should be an async function that performs the LLM call
    for attempt in range(max_retries + 1):
        try:
            return await func(*args, **kwargs)
        except Exception as e:
            error_str = str(e)
            if "503" in error_str or "UNAVAILABLE" in error_str or "high demand" in error_str:
                if attempt < max_retries:
                    delay = initial_delay * (2 ** attempt)
                    logger.warning(f"LLM 503 error (attempt {attempt+1}/{max_retries+1}). Retrying in {delay}s...")
                    await asyncio.sleep(delay)
                    continue
            raise e
