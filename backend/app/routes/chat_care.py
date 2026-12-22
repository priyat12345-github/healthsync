import logging
from typing import List, Dict
from fastapi import APIRouter, Depends, HTTPException, status

from app.routes.surgery_care import get_current_actor
from app.schemas.chat_care import (
    MessageCreate,
    MessageResponse,
    ConversationResponse
)
from app.services.chat_care_service import chat_care_service

logger = logging.getLogger("healthsync.chat_care_routes")
router = APIRouter(prefix="/conversations", tags=["Private Doctor-Patient Chat"])

@router.get("", response_model=List[ConversationResponse])
async def list_conversations(actor: dict = Depends(get_current_actor)):
    """
    Lists all private 1-on-1 surgical recovery conversations for the authenticated user.
    """
    return await chat_care_service.list_conversations(actor["id"], actor["role"])

@router.get("/care/{care_id}", response_model=ConversationResponse)
async def get_or_create_care_conversation(
    care_id: str,
    actor: dict = Depends(get_current_actor)
):
    """
    Retrieves or establishes the private conversation for a specific surgery care plan.
    Enforces that only the assigned patient or assigned doctor can access.
    """
    return await chat_care_service.get_or_create_conversation(
        actor["id"], actor["role"], care_id
    )

@router.get("/{conversation_id}/messages", response_model=List[MessageResponse])
async def get_conversation_messages(
    conversation_id: str,
    actor: dict = Depends(get_current_actor)
):
    """
    Fetches all chronological messages in the private conversation and marks
    incoming messages as read.
    """
    return await chat_care_service.get_conversation_messages(
        actor["id"], actor["role"], conversation_id
    )

@router.post("/{conversation_id}/messages", response_model=MessageResponse, status_code=status.HTTP_201_CREATED)
async def send_message(
    conversation_id: str,
    payload: MessageCreate,
    actor: dict = Depends(get_current_actor)
):
    """
    Sends an access-controlled message with optional photos/videos/reports.
    """
    return await chat_care_service.send_message(
        actor["id"], actor["role"], conversation_id, payload
    )

@router.patch("/{conversation_id}/read")
async def mark_conversation_read(
    conversation_id: str,
    actor: dict = Depends(get_current_actor)
):
    """
    Marks all unread incoming messages in the conversation as read.
    """
    await chat_care_service.mark_messages_read(actor["id"], actor["role"], conversation_id)
    return {"status": "success", "message": "Messages marked as read."}

@router.get("/{conversation_id}/ai-summary")
async def get_ai_conversation_summary(
    conversation_id: str,
    actor: dict = Depends(get_current_actor)
):
    """
    AI Clinical Assistant: Summarizes patient updates and conversation history
    for the physician's review. Clearly labeled as AI-generated and informational only.
    """
    return await chat_care_service.generate_ai_clinical_summary(
        actor["id"], actor["role"], conversation_id
    )
