from pydantic import BaseModel, Field
from typing import List, Optional, Dict, Any
from datetime import datetime

class SurgeryChecklistItem(BaseModel):
    id: str
    label: str
    completed: bool = False

class SurgeryCreate(BaseModel):
    surgery_type: str = Field(..., min_length=2, max_length=150, description="Name of surgery")
    surgery_date: str = Field(..., description="YYYY-MM-DD")
    doctor_name: str = Field(..., min_length=2, max_length=100)
    hospital_name: str = Field(..., min_length=2, max_length=150)
    doctor_instructions: Optional[str] = Field(None, max_length=2000)
    checklist: Optional[List[SurgeryChecklistItem]] = None

class SurgeryResponse(BaseModel):
    id: str
    patient_id: str
    surgery_type: str
    surgery_date: str
    doctor_name: str
    hospital_name: str
    doctor_instructions: Optional[str] = None
    checklist: List[SurgeryChecklistItem]
    created_at: datetime

class HealthLogCreate(BaseModel):
    pain_level: int = Field(..., ge=0, le=10, description="Scale 0 (no pain) to 10 (worst pain)")
    temperature: float = Field(..., ge=90.0, le=110.0, description="Temperature in Fahrenheit")
    symptoms: List[str] = Field(default_factory=list)
    medication_taken: bool = True
    recovery_notes: Optional[str] = Field(None, max_length=1000)

class HealthLogResponse(BaseModel):
    id: str
    surgery_id: str
    patient_id: str
    pain_level: int
    temperature: float
    symptoms: List[str]
    medication_taken: bool
    recovery_notes: Optional[str] = None
    recorded_at: datetime
    warning: Optional[str] = None
