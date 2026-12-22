from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime
from app.schemas.surgery_care import FileMetadata

class MessageCreate(BaseModel):
    message: str = Field(..., min_length=1, max_length=4000)
    attachments: List[FileMetadata] = []

class MessageResponse(BaseModel):
    id: str
    conversationId: str
    senderId: str
    senderRole: str  # "patient" or "doctor"
    senderName: str
    message: str
    attachments: List[FileMetadata] = []
    createdAt: datetime
    readAt: Optional[datetime] = None

class ConversationResponse(BaseModel):
    id: str
    patientId: str
    doctorId: str
    patientName: str
    patientEmail: str
    doctorName: str
    doctorSpecialization: str
    doctorHospital: str
    surgeryCareId: str
    surgeryName: str
    surgeryPhase: str
    lastMessage: Optional[Dict[str, Any]] = None
    unreadCount: int = 0
    createdAt: datetime
    updatedAt: datetime
