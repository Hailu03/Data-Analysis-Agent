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

def extract_chart_config_from_text(content: str) -> tuple[str, dict | None]:
    """
    Extracts a JSON block representing a chart config from text output.
    Returns: (cleaned_text, chart_config)
    """
    match = re.search(r"```(?:json)?\s*(\{[\s\S]*?\})\s*```", content)
        
    if match:
        json_str = match.group(1)
        try:
            config = json.loads(json_str)
            if isinstance(config, dict) and "type" in config:
                cleaned = content[:match.start()].strip() + "\n" + content[match.end():].strip()
                return cleaned.strip(), config
        except json.JSONDecodeError:
            pass
            
    return content, None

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

def summarize_data(results: list[dict], max_rows: int = 5) -> str:
    """
    Summarize query results for the LLM context.
    Provides columns, total row count, and a small sample to avoid context overflow.
    """
    if not results:
        return "No results found."
    
    total_rows = len(results)
    columns = list(results[0].keys())
    sample = results[:max_rows]
    
    summary = {
        "status": "Success",
        "total_rows_found": total_rows,
        "columns": columns,
        "sample_data": sample,
        "note": f"Showing first {len(sample)} rows out of {total_rows}." if total_rows > max_rows else "Showing all rows."
    }
    
    return json.dumps(summary, indent=2, default=str)
