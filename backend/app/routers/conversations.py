from fastapi import APIRouter, Depends, HTTPException, status
from typing import List
from sqlalchemy.ext.asyncio import AsyncSession

from app.db.database import get_db
from app.dependencies.auth import get_current_user
from app.models.auth import UserRead
from app.db.crud.chat import conversation_crud
from app.models.chat import ConversationRead, ConversationWithMessages

router = APIRouter(prefix="/api/conversations", tags=["conversations"])

@router.get("", response_model=List[ConversationRead])
async def list_conversations(
    datasource_id: str = None,
    skip: int = 0,
    limit: int = 100,
    db: AsyncSession = Depends(get_db),
    current_user: UserRead = Depends(get_current_user)
):
    """Lấy danh sách các cuộc hội thoại của user hiện tại, có thể lọc theo datasource"""
    print(f"DEBUG: list_conversations - user_id={current_user.id}, datasource_id='{datasource_id}'")
    conversations = await conversation_crud.get_by_user(db, current_user.id, datasource_id=datasource_id, skip=skip, limit=limit)
    return conversations

@router.get("/{conversation_id}", response_model=ConversationWithMessages)
async def get_conversation(
    conversation_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: UserRead = Depends(get_current_user)
):
    """Lấy chi tiết một cuộc hội thoại kèm theo messages"""
    conv = await conversation_crud.get_with_messages(db, conversation_id)
    if not conv:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy cuộc hội thoại")
    
    if conv.user_id != current_user.id:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn không có quyền xem cuộc hội thoại này")
        
    return conv

@router.delete("/{conversation_id}", status_code=status.HTTP_204_NO_CONTENT)
async def delete_conversation(
    conversation_id: str,
    db: AsyncSession = Depends(get_db),
    current_user: UserRead = Depends(get_current_user)
):
    """Xóa một cuộc hội thoại và toàn bộ messages của nó"""
    result = await conversation_crud.delete_conversation(db, conversation_id, current_user.id)
    if result is False:
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Không tìm thấy cuộc hội thoại")
    if result is None:
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Bạn không có quyền xóa cuộc hội thoại này")
