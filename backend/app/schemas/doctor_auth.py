from pydantic import BaseModel, EmailStr, Field, ConfigDict
from typing import Optional, List
from datetime import datetime

class DoctorLogin(BaseModel):
    email: EmailStr = Field(..., description="Registered doctor email address")
    password: str = Field(..., min_length=1, description="Doctor account password")

class DoctorInviteCreate(BaseModel):
    email: EmailStr = Field(..., description="Doctor's email address to invite")
    name: str = Field(..., min_length=2, max_length=100, description="Doctor's full name with title")
    specialization: Optional[str] = Field("General Physician", description="Primary medical specialty")
    hospital: Optional[str] = Field("HealthSync Partner Clinic", description="Affiliated healthcare facility name")
    hospital_id: Optional[str] = Field(None, description="Optional hospital reference identifier")
    location: Optional[str] = Field("Bengaluru", description="City / practicing location")
    address: Optional[str] = Field(None, description="Clinic or department address")
    qualification: Optional[str] = Field("MBBS", description="Medical degree/credentials")
    experience: Optional[int] = Field(5, ge=0, le=70, description="Years of clinical experience")
    license_number: Optional[str] = Field(None, description="Medical council registration number")
    expires_in_hours: Optional[int] = Field(48, ge=1, le=720, description="Invitation link validity duration in hours")

class DoctorInviteResponse(BaseModel):
    invitation_id: str
    doctor_email: str
    doctor_name: str
    specialization: Optional[str] = None
    hospital: Optional[str] = None
    hospital_id: Optional[str] = None
    location: Optional[str] = None
    invitation_token: str
    invitation_url: str
    status: str
    expires_at: datetime
    created_at: datetime

class DoctorInviteValidateResponse(BaseModel):
    doctor_email: str
    doctor_name: str
    specialization: Optional[str] = None
    hospital: Optional[str] = None
    location: Optional[str] = None
    qualification: Optional[str] = None
    status: str
    expires_at: datetime

class DoctorAcceptInvite(BaseModel):
    password: str = Field(..., min_length=8, max_length=128, description="Secure account password")
    confirm_password: str = Field(..., min_length=8, max_length=128, description="Password confirmation")
    phone: Optional[str] = Field(None, max_length=25, description="Doctor contact telephone")
    license_number: Optional[str] = Field(None, max_length=50, description="Medical registration license number")
    qualification: Optional[str] = Field(None, max_length=100, description="Medical qualification / degrees")
    experience: Optional[int] = Field(None, ge=0, le=70, description="Years of clinical practice")
    about: Optional[str] = Field(None, max_length=1000, description="Brief professional summary")
    consultation_fee: Optional[float] = Field(None, ge=0, description="Consultation fee in INR")
    available_days: Optional[List[str]] = None
    available_time: Optional[str] = None

class DoctorProfileResponse(BaseModel):
    id: str
    name: str
    email: str
    phone: Optional[str] = None
    specialization: str
    qualification: Optional[str] = None
    experience: int = 0
    hospital: str
    hospital_id: Optional[str] = None
    location: str
    address: Optional[str] = None
    license_number: Optional[str] = None
    consultation_fee: float = 0.0
    available_days: List[str] = []
    available_time: str = ""
    rating: float = 5.0
    consultation_type: str = "Both (In-person & Virtual)"
    about: Optional[str] = None
    role: str = "doctor"
    status: str = "active"
    invitation_status: str = "accepted"
    created_at: Optional[datetime] = None

    model_config = ConfigDict(from_attributes=True)

class DoctorProfileUpdate(BaseModel):
    name: Optional[str] = Field(None, min_length=2, max_length=100)
    phone: Optional[str] = Field(None, max_length=25)
    specialization: Optional[str] = Field(None, max_length=100)
    qualification: Optional[str] = Field(None, max_length=100)
    experience: Optional[int] = Field(None, ge=0, le=70)
    hospital: Optional[str] = Field(None, max_length=150)
    hospital_id: Optional[str] = None
    location: Optional[str] = Field(None, max_length=100)
    address: Optional[str] = Field(None, max_length=250)
    license_number: Optional[str] = Field(None, max_length=50)
    consultation_fee: Optional[float] = Field(None, ge=0)
    available_days: Optional[List[str]] = None
    available_time: Optional[str] = None
    consultation_type: Optional[str] = None
    about: Optional[str] = Field(None, max_length=1000)

class DoctorToken(BaseModel):
    access_token: str
    token_type: str = "bearer"
    doctor: DoctorProfileResponse
