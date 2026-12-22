from pydantic import BaseModel, Field
from typing import Optional, List
from datetime import datetime

class ChatMessageCreate(BaseModel):
    message: str = Field(..., min_length=1, max_length=2000, description="User's query")
    session_id: Optional[str] = Field(None, description="Optional chat session ID")

class ChatMessageResponse(BaseModel):
    id: str
    session_id: str
    user_id: str
    role: str = Field(..., description="'user' or 'assistant'")
    message: str
    text: Optional[str] = None
    is_emergency: bool = False
    created_at: datetime

class ChatSessionResponse(BaseModel):
    id: str
    title: str
    created_at: datetime

class ChatResponse(BaseModel):
    response: str
    session_id: str
    title: Optional[str] = None
    is_emergency: bool = False
    user_message: Optional[ChatMessageResponse] = None
    ai_message: Optional[ChatMessageResponse] = None

class CreateSessionResponse(BaseModel):
    session_id: str
