from typing import List, Optional
from sqlalchemy.ext.asyncio import AsyncSession
from sqlalchemy.future import select
from sqlalchemy.orm import selectinload
from sqlalchemy import desc, delete

from app.db.crud.base import CRUDBase
from app.db.models.chat import Conversation, ChatMessage
from app.models.chat import ConversationCreate, ChatMessageCreate

class CRUDConversation(CRUDBase[Conversation, ConversationCreate, ConversationCreate]):
    async def get_by_user(self, db: AsyncSession, user_id: str, datasource_id: str = None, skip: int = 0, limit: int = 100) -> List[Conversation]:
        query = select(self.model).where(self.model.user_id == user_id)
        if datasource_id and str(datasource_id).strip():
            query = query.where(self.model.datasource_id == str(datasource_id).strip())
        query = query.order_by(desc(self.model.created_at)).offset(skip).limit(limit)
        result = await db.execute(query)
        return list(result.scalars().all())
    
    async def get_with_messages(self, db: AsyncSession, id: str) -> Optional[Conversation]:
        query = select(self.model).options(selectinload(self.model.messages)).where(self.model.id == id)
        result = await db.execute(query)
        conv = result.scalar_one_or_none()
        if conv:
            # Sort messages by created_at asc
            conv.messages.sort(key=lambda m: m.created_at)
        return conv

    async def delete_conversation(self, db: AsyncSession, conversation_id: str, user_id: str) -> bool:
        """Xóa conversation và tất cả messages của nó. Trả về True nếu thành công."""
        query = select(self.model).where(self.model.id == conversation_id)
        result = await db.execute(query)
        conv = result.scalar_one_or_none()
        if not conv:
            return False
        if conv.user_id != user_id:
            return None  # None = forbidden
        # Cascade delete messages
        await db.execute(delete(ChatMessage).where(ChatMessage.conversation_id == conversation_id))
        await db.delete(conv)
        await db.commit()
        return True

class CRUDChatMessage(CRUDBase[ChatMessage, ChatMessageCreate, ChatMessageCreate]):
    async def get_by_conversation(self, db: AsyncSession, conversation_id: str) -> List[ChatMessage]:
        query = select(self.model).where(self.model.conversation_id == conversation_id).order_by(self.model.created_at)
        result = await db.execute(query)
        return list(result.scalars().all())

conversation_crud = CRUDConversation(Conversation)
chat_message_crud = CRUDChatMessage(ChatMessage)
