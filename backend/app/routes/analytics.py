import logging
from fastapi import APIRouter, Depends
from app.routes.auth import get_current_user
from app.routes.doctor_portal import get_current_doctor
from app.schemas.auth import UserResponse
from app.schemas.doctor_auth import DoctorProfileResponse
from app.schemas.analytics import PatientAnalyticsResponse, DoctorAnalyticsResponse
from app.services.analytics_service import analytics_service

logger = logging.getLogger("healthsync.analytics_routes")
router = APIRouter(prefix="/analytics", tags=["Analytics"])

@router.get("/patient", response_model=PatientAnalyticsResponse)
async def get_patient_analytics(
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Returns live dynamic health activity analytics for the authenticated patient.
    Strictly isolated to current_user.id.
    """
    return await analytics_service.get_patient_analytics(patient_id=current_user.id)

@router.get("/doctor", response_model=DoctorAnalyticsResponse)
async def get_doctor_analytics(
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Returns live dynamic clinical practice analytics for the authenticated doctor.
    Strictly isolated to current_doctor.id.
    """
    return await analytics_service.get_doctor_analytics(doctor_id=current_doctor.id)
