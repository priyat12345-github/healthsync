from pydantic import BaseModel, Field, model_validator, ConfigDict
from typing import Optional, Any
from datetime import datetime
from app.schemas.doctor import DoctorResponse
from app.schemas.hospital import HospitalResponse

class AppointmentCreate(BaseModel):
    doctor_id: Optional[str] = Field(None, description="ID of selected doctor")
    doctorId: Optional[str] = Field(None, description="CamelCase alias for doctor ID")
    hospital_id: Optional[str] = Field(None, description="Optional hospital ID")
    hospitalId: Optional[str] = Field(None, description="CamelCase alias for hospital ID")
    date: Optional[str] = Field(None, description="YYYY-MM-DD")
    appointmentDate: Optional[str] = Field(None, description="CamelCase alias for date")
    time: Optional[str] = Field(None, description="Time slot, e.g. 10:30 AM")
    appointmentTime: Optional[str] = Field(None, description="CamelCase alias for time slot")
    reason: str = Field(..., min_length=3, max_length=500, description="Visit reason")

    @model_validator(mode="after")
    def resolve_aliases(self):
        # Resolve doctorId
        doc_id = self.doctor_id or self.doctorId
        if not doc_id:
            raise ValueError("doctorId (or doctor_id) is required.")
        self.doctor_id = doc_id
        self.doctorId = doc_id

        # Resolve date
        appt_date = self.date or self.appointmentDate
        if not appt_date:
            raise ValueError("appointmentDate (or date) is required.")
        self.date = appt_date
        self.appointmentDate = appt_date

        # Resolve time
        appt_time = self.time or self.appointmentTime
        if not appt_time:
            raise ValueError("appointmentTime (or time) is required.")
        self.time = appt_time
        self.appointmentTime = appt_time

        # Resolve hospital
        hosp_id = self.hospital_id or self.hospitalId
        self.hospital_id = hosp_id
        self.hospitalId = hosp_id

        return self

class AppointmentRejectRequest(BaseModel):
    doctorResponse: Optional[str] = None
    doctor_response: Optional[str] = None
    reason: Optional[str] = None
    rejection_reason: Optional[str] = None

    def get_reason(self) -> str:
        return (
            self.doctorResponse or
            self.doctor_response or
            self.reason or
            self.rejection_reason or
            "Unavailable at the requested time."
        ).strip()

class AppointmentUpdate(BaseModel):
    status: Optional[str] = None
    date: Optional[str] = None
    time: Optional[str] = None
    reason: Optional[str] = None
    doctorResponse: Optional[str] = None

class AppointmentResponse(BaseModel):
    id: str
    patient_id: str
    patientId: Optional[str] = None
    patient_name: Optional[str] = None
    patientName: Optional[str] = None
    patient_email: Optional[str] = None
    patientEmail: Optional[str] = None
    patient_phone: Optional[str] = None
    patientPhone: Optional[str] = None
    doctor_id: str
    doctorId: Optional[str] = None
    doctor_name: Optional[str] = None
    doctorName: Optional[str] = None
    doctor_specialization: Optional[str] = None
    doctorSpecialization: Optional[str] = None
    hospital: Optional[str] = None
    hospital_name: Optional[str] = None
    hospital_id: Optional[str] = None
    hospitalId: Optional[str] = None
    date: str
    appointmentDate: Optional[str] = None
    time: str
    appointmentTime: Optional[str] = None
    reason: str
    status: str
    doctor_response: Optional[str] = None
    doctorResponse: Optional[str] = None
    created_at: datetime
    createdAt: Optional[datetime] = None
    updated_at: Optional[datetime] = None
    updatedAt: Optional[datetime] = None
    doctor: Optional[Any] = None
    hospital_obj: Optional[Any] = None

    model_config = ConfigDict(populate_by_name=True, from_attributes=True)

class AppointmentStatsResponse(BaseModel):
    pending_requests: int = 0
    upcoming_appointments: int = 0
    completed_appointments: int = 0
    rejected_appointments: int = 0
    cancelled_appointments: int = 0
    total_appointments: int = 0
