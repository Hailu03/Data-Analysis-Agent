from redis import Redis
from app.core.config import settings

# Global redis client for application data and schema (decoded)
redis_client = Redis.from_url(settings.redis_url, decode_responses=True)

# Raw redis client for LangChain LLM caching (not decoded)
# LangChain's RedisCache handles its own serialization/deserialization.
redis_raw_client = Redis.from_url(settings.redis_url, decode_responses=False)
