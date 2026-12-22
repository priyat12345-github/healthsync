from enum import Enum
from datetime import datetime, timezone
from typing import List, Optional
from pydantic import BaseModel, Field, ConfigDict

class NotificationType(str, Enum):
    # Patient event types
    APPOINTMENT_REQUEST = "APPOINTMENT_REQUEST"
    APPOINTMENT_ACCEPTED = "APPOINTMENT_ACCEPTED"
    APPOINTMENT_REJECTED = "APPOINTMENT_REJECTED"
    APPOINTMENT_CANCELLED = "APPOINTMENT_CANCELLED"
    DOCTOR_RESPONSE = "DOCTOR_RESPONSE"
    PRE_SURGERY_REVIEW_COMPLETED = "PRE_SURGERY_REVIEW_COMPLETED"
    PRE_SURGERY_NEEDS_ATTENTION = "PRE_SURGERY_NEEDS_ATTENTION"
    SURGERY_MARKED_READY = "SURGERY_MARKED_READY"
    SURGERY_STATUS_CHANGED = "SURGERY_STATUS_CHANGED"
    NEW_DOCTOR_MESSAGE = "NEW_DOCTOR_MESSAGE"
    POST_SURGERY_RESPONSE = "POST_SURGERY_RESPONSE"
    MEDICAL_REPORT_ANALYZED = "MEDICAL_REPORT_ANALYZED"
    MEDICAL_REPORT_FAILED = "MEDICAL_REPORT_FAILED"

    # Doctor event types
    NEW_APPOINTMENT_REQUEST = "NEW_APPOINTMENT_REQUEST"
    PATIENT_CANCELLED_APPOINTMENT = "PATIENT_CANCELLED_APPOINTMENT"
    PATIENT_SUBMITTED_PRE_SURGERY = "PATIENT_SUBMITTED_PRE_SURGERY"
    PATIENT_UPLOADED_REPORT = "PATIENT_UPLOADED_REPORT"
    PATIENT_UPLOADED_PHOTO = "PATIENT_UPLOADED_PHOTO"
    PATIENT_UPLOADED_VIDEO = "PATIENT_UPLOADED_VIDEO"
    PATIENT_SENT_RECOVERY_UPDATE = "PATIENT_SENT_RECOVERY_UPDATE"
    NEW_PATIENT_MESSAGE = "NEW_PATIENT_MESSAGE"
    SURGERY_CARE_UPDATE = "SURGERY_CARE_UPDATE"

    GENERAL = "GENERAL"

class NotificationRole(str, Enum):
    PATIENT = "patient"
    DOCTOR = "doctor"

class NotificationCreate(BaseModel):
    recipientId: str
    recipientRole: str = "patient"
    type: str = "GENERAL"
    title: str
    message: str
    relatedId: Optional[str] = None
    link: Optional[str] = None

class NotificationResponse(BaseModel):
    id: str = ""
    _id: Optional[str] = None
    recipientId: str
    recipientRole: str
    type: str
    title: str
    message: str
    relatedId: Optional[str] = None
    link: Optional[str] = None
    isRead: bool = False
    createdAt: datetime

    model_config = ConfigDict(populate_by_name=True)

class NotificationListResponse(BaseModel):
    notifications: List[NotificationResponse]
    total: int
    unread_count: int
    unreadCount: int = 0
    page: int
    limit: int

    model_config = ConfigDict(populate_by_name=True)

class UnreadCountResponse(BaseModel):
    unread_count: int
    unreadCount: int = 0

    model_config = ConfigDict(populate_by_name=True)
