"""
ORM models package.
Import all models here so SQLAlchemy discovers them for table creation.
"""
from app.db.models.user import User
from app.db.models.datasource import DataSource
from app.db.models.semantic import SemanticTable, SemanticColumn, SemanticRelationship, SemanticEmbedding
from app.db.models.chat import Conversation, ChatMessage
from app.db.models.user_settings import UserSetting
from app.db.models.dashboard import DashboardItem
from app.db.models.workspace_file import WorkspaceFile

__all__ = [
    "User", "DataSource", "SemanticTable", "SemanticColumn", 
    "SemanticRelationship", "SemanticEmbedding", "Conversation", 
    "ChatMessage", "UserSetting", "DashboardItem", "WorkspaceFile"
]
