from celery import Celery
from app.core.config import settings

# Initialize Celery
# Broker: Redis
# Backend: Redis (to store task results if needed)
celery_app = Celery(
    "dataagent",
    broker=settings.redis_url,
    backend=settings.redis_url,
    include=["app.tasks.semantic"]
)

# Optional configuration
celery_app.conf.update(
    task_serializer="json",
    accept_content=["json"],
    result_serializer="json",
    timezone="Asia/Ho_Chi_Minh",
    enable_utc=True,
    # Optimize for small numbers of tasks
    worker_prefetch_multiplier=1,
)

if __name__ == "__main__":
    celery_app.start()
