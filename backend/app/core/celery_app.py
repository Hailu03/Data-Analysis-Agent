from celery import Celery
from celery.signals import worker_process_init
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
    # Optimize for small numbers of tasks
    worker_prefetch_multiplier=1,
)

@worker_process_init.connect
def init_worker_process(*args, **kwargs):
    """
    Called when a new celery worker process is forked.
    We need to dispose of the existing SQLAlchemy engine pool
    to ensure each child starts with its own connections.
    """
    from app.db.database import engine
    from app.core.redis import redis_raw_client
    
    # Dispose of the engine pool 
    # ( SQLAlchemy will recreate it on first use in the child )
    try:
        engine.sync_engine.dispose()
        # Also ensure Redis is ready
        redis_raw_client.ping()
    except Exception:
        pass

if __name__ == "__main__":
    celery_app.start()
