from pydantic import BaseModel
from typing import List, Optional, Dict, Any
from app.schemas.appointment import AppointmentResponse
from app.schemas.report import MedicalReportResponse
from app.schemas.surgery import SurgeryResponse, HealthLogResponse
from app.schemas.chat import ChatMessageResponse
from app.schemas.symptom import SymptomAnalysisResponse

class DashboardStats(BaseModel):
    total_appointments: int
    upcoming_appointments_count: int
    medical_reports_count: int
    surgery_records_count: int
    recent_symptoms_count: int

class DashboardResponse(BaseModel):
    stats: DashboardStats
    upcoming_appointments: List[AppointmentResponse]
    recent_reports: List[MedicalReportResponse]
    active_surgery: Optional[SurgeryResponse] = None
    recent_health_logs: List[HealthLogResponse] = []
    recent_symptoms: List[SymptomAnalysisResponse] = []
    recent_chat_messages: List[ChatMessageResponse] = []
