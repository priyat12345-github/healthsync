from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime
from enum import Enum

class ConditionStatus(str, Enum):
    PENDING = "PENDING"
    SUBMITTED = "SUBMITTED"
    CONFIRMED = "CONFIRMED"
    NEEDS_ATTENTION = "NEEDS_ATTENTION"
    NOT_APPLICABLE = "NOT_APPLICABLE"

class ReadinessStatus(str, Enum):
    PENDING_REVIEW = "PENDING_REVIEW"
    READY_FOR_SURGERY = "READY_FOR_SURGERY"
    NOT_READY = "NOT_READY"
    NEEDS_ATTENTION = "NEEDS_ATTENTION"

class SurgeryPhase(str, Enum):
    PRE_SURGERY = "PRE_SURGERY"
    SURGERY_COMPLETED = "SURGERY_COMPLETED"
    POST_SURGERY = "POST_SURGERY"

class FileMetadata(BaseModel):
    fileId: str
    fileType: str = Field(..., description="image, video, document")
    fileName: str
    fileUrl: str
    fileSize: Optional[int] = None
    uploadedBy: str
    uploadedAt: datetime

class PatientConditionSubmission(BaseModel):
    note: Optional[str] = None
    submittedAt: Optional[datetime] = None
    files: List[FileMetadata] = []

class SurgeryCondition(BaseModel):
    conditionId: str
    title: str
    description: Optional[str] = None
    status: ConditionStatus = ConditionStatus.PENDING
    is_required: bool = True
    patientSubmission: Optional[PatientConditionSubmission] = None
    doctorNote: Optional[str] = None
    confirmedAt: Optional[datetime] = None
    confirmedBy: Optional[str] = None

class SurgeryConditionCreate(BaseModel):
    title: str = Field(..., min_length=2, max_length=200)
    description: Optional[str] = Field(None, max_length=1000)
    is_required: bool = True

class SurgeryConditionUpdate(BaseModel):
    title: Optional[str] = None
    description: Optional[str] = None
    status: Optional[ConditionStatus] = None
    doctorNote: Optional[str] = None
    is_required: Optional[bool] = None

class PatientSubmitConditionRequest(BaseModel):
    note: Optional[str] = Field(None, max_length=1000)
    files: List[FileMetadata] = []

class SurgeryCareCreate(BaseModel):
    appointmentId: str
    surgeryName: str = Field(..., min_length=2, max_length=150)
    surgeryDate: str = Field(..., description="YYYY-MM-DD")
    conditions: Optional[List[SurgeryConditionCreate]] = None
    doctorInstructions: Optional[str] = Field(None, max_length=2000)

class DoctorReadinessDecisionRequest(BaseModel):
    decision: ReadinessStatus
    doctorNote: str = Field(..., min_length=2, max_length=2000)

class DoctorTransitionPhaseRequest(BaseModel):
    phase: SurgeryPhase
    note: Optional[str] = None

class PostSurgeryRecoveryUpdateRequest(BaseModel):
    feeling: str = Field(..., min_length=2, max_length=1000)
    problems: Optional[str] = Field(None, max_length=1000)
    painScore: Optional[int] = Field(None, ge=0, le=10)
    temperature: Optional[float] = Field(None, ge=90.0, le=110.0)
    files: List[FileMetadata] = []

class PostSurgeryUpdateRecord(BaseModel):
    updateId: str
    feeling: str
    problems: Optional[str] = None
    painScore: Optional[int] = None
    temperature: Optional[float] = None
    files: List[FileMetadata] = []
    doctorFeedback: Optional[str] = None
    createdAt: datetime

class SurgeryCareResponse(BaseModel):
    id: str
    patientId: str
    doctorId: str
    appointmentId: str
    patientName: str
    patientEmail: str
    patientPhone: Optional[str] = None
    doctorName: str
    doctorSpecialization: str
    doctorHospital: str
    surgeryName: str
    surgeryDate: str
    phase: SurgeryPhase
    readinessStatus: ReadinessStatus
    conditions: List[SurgeryCondition]
    doctorInstructions: Optional[str] = None
    readyByDoctorId: Optional[str] = None
    readyAt: Optional[datetime] = None
    readinessDoctorNote: Optional[str] = None
    surgeryCompletedAt: Optional[datetime] = None
    recoveryUpdates: List[PostSurgeryUpdateRecord] = []
    unreadMessagesCount: int = 0
    createdAt: datetime
    updatedAt: datetime

class SurgeryCareStatsResponse(BaseModel):
    pre_surgery_reviews: int = 0
    post_surgery_patients: int = 0
    unread_messages: int = 0
    total_surgery_cases: int = 0
