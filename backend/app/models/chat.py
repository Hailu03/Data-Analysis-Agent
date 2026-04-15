from pydantic import BaseModel, ConfigDict
from typing import Optional, List, Any
import datetime

class ChatMessageBase(BaseModel):
    role: str
    content: str
    reasoning_content: Optional[str] = None
    generated_sql: Optional[str] = None
    native_sql: Optional[str] = None
    sql_results: Optional[List[dict]] = None
    chart_config: Optional[dict] = None

class ChatMessageCreate(ChatMessageBase):
    conversation_id: str

class ChatMessageRead(ChatMessageBase):
    id: str
    conversation_id: str
    created_at: datetime.datetime
    model_config = ConfigDict(from_attributes=True)

class ConversationBase(BaseModel):
    title: str

class ConversationCreate(ConversationBase):
    user_id: str
    datasource_id: str

class ConversationRead(ConversationBase):
    id: str
    user_id: str
    datasource_id: str
    created_at: datetime.datetime
    model_config = ConfigDict(from_attributes=True)

class ConversationWithMessages(ConversationRead):
    messages: List[ChatMessageRead] = []

class ChatRequest(BaseModel):
    datasource_id: str
    message: str
    conversation_id: Optional[str] = None

class ChatResponse(BaseModel):
    conversation_id: str
    final_answer: str
    reasoning_content: Optional[str] = None
    generated_sql: Optional[str] = None
    native_sql: Optional[str] = None
    chart_config: Optional[dict] = None
    sql_results: List[dict] = []
