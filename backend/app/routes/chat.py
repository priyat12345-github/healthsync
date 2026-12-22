from fastapi import APIRouter, Depends, HTTPException, status
from typing import List, Dict, Any, Optional
from app.routes.auth import get_current_user
from app.schemas.auth import UserResponse
from app.schemas.chat import (
    ChatMessageCreate,
    ChatMessageResponse,
    ChatSessionResponse,
    ChatResponse,
    CreateSessionResponse
)
from app.services.chat_service import chat_service

router = APIRouter(prefix="/chat", tags=["AI Healthcare Chatbot"])

@router.post("", response_model=ChatResponse)
async def send_chat_message(
    body: ChatMessageCreate,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Submits a message to the HealthSync AI Healthcare Assistant,
    persists conversational state, and returns educational guidance.
    """
    cleaned_text = body.message.strip()
    if not cleaned_text:
        raise HTTPException(
            status_code=422,
            detail="Message cannot be empty or purely whitespace."
        )

    return await chat_service.send_message(
        user_id=current_user.id,
        message_text=cleaned_text,
        session_id=body.session_id
    )

@router.post("/session", response_model=CreateSessionResponse)
async def create_chat_session(
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Explicitly creates a new conversational session.
    """
    session_id = await chat_service.create_session(user_id=current_user.id)
    return CreateSessionResponse(session_id=session_id)

@router.get("/history", response_model=List[ChatSessionResponse])
async def get_chat_history(
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Retrieves conversational sessions belonging strictly to the authenticated user.
    """
    return await chat_service.get_sessions(current_user.id)

# Compatibility alias for /sessions
@router.get("/sessions", response_model=List[ChatSessionResponse], include_in_schema=False)
async def list_chat_sessions_alias(
    current_user: UserResponse = Depends(get_current_user)
):
    return await chat_service.get_sessions(current_user.id)

@router.get("/{session_id}", response_model=List[ChatMessageResponse])
async def get_session_messages(
    session_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Retrieves full message history for a specific conversation session,
    enforcing that the session belongs to the authenticated user.
    """
    return await chat_service.get_session_messages(
        user_id=current_user.id,
        session_id=session_id
    )

# Compatibility alias for /sessions/{session_id}/messages
@router.get("/sessions/{session_id}/messages", response_model=List[ChatMessageResponse], include_in_schema=False)
async def get_session_messages_alias(
    session_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    return await chat_service.get_session_messages(
        user_id=current_user.id,
        session_id=session_id
    )

@router.delete("/{session_id}")
async def delete_chat_session(
    session_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Deletes a conversation session and all its messages.
    Enforces user ownership (returns 403 if attempting to delete another user's chat).
    """
    return await chat_service.delete_session(
        user_id=current_user.id,
        session_id=session_id
    )
