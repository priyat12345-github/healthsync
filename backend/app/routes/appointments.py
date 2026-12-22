from fastapi import APIRouter, Depends, status, Query
from typing import List, Optional, Dict
from app.routes.auth import get_current_user
from app.routes.doctor_portal import get_current_doctor
from app.schemas.auth import UserResponse
from app.schemas.doctor_auth import DoctorProfileResponse
from app.schemas.appointment import (
    AppointmentCreate,
    AppointmentUpdate,
    AppointmentResponse,
    AppointmentRejectRequest,
    AppointmentStatsResponse
)
from app.services.appointment_service import appointment_service

router = APIRouter(tags=["Appointment Booking"])

# ============================================================================
# PATIENT APPOINTMENT ENDPOINTS
# ============================================================================

@router.post("/appointments", response_model=AppointmentResponse, status_code=status.HTTP_201_CREATED)
async def request_appointment(
    payload: AppointmentCreate,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Patient requests an appointment with an active doctor.
    Initial status is set to PENDING.
    """
    return await appointment_service.create_appointment(current_user.id, payload)

@router.get("/appointments", response_model=List[AppointmentResponse])
async def list_patient_appointments(
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Retrieve all appointments requested by or booked for the authenticated patient.
    """
    return await appointment_service.get_patient_appointments(current_user.id)

@router.patch("/appointments/{appointment_id}/cancel", response_model=AppointmentResponse)
async def cancel_patient_appointment(
    appointment_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Patient cancels their own pending or accepted appointment.
    """
    return await appointment_service.cancel_patient_appointment(current_user.id, appointment_id)

@router.delete("/appointments/{appointment_id}")
async def delete_or_cancel_appointment(
    appointment_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Delete / Cancel alias for patient appointment.
    """
    return await appointment_service.cancel_appointment(current_user.id, appointment_id)

@router.put("/appointments/{appointment_id}", response_model=AppointmentResponse)
async def update_or_reschedule_appointment(
    appointment_id: str,
    payload: AppointmentUpdate,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Update or reschedule appointment details.
    """
    return await appointment_service.update_appointment(current_user.id, appointment_id, payload)


@router.post("/appointments/clean-test-data")
async def clean_test_appointments(
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Remove automated synthetic test appointments created during validation tests.
    Restricted to authenticated development callers.
    """
    from app.config import get_settings
    from fastapi import HTTPException
    settings = get_settings()
    if settings.ENVIRONMENT != "development":
        raise HTTPException(status_code=status.HTTP_403_FORBIDDEN, detail="Purge operations are prohibited in production.")

    from app.database import get_appointment_collection
    col = get_appointment_collection()
    await col.delete_many({
        "$or": [
            {"patientEmail": "live_patient_m8@healthsync.io"},
            {"patient_email": "live_patient_m8@healthsync.io"},
            {"patientName": "Ramesh Kumar"},
            {"patient_name": "Ramesh Kumar"}
        ]
    })
    return {"message": "Test records purged successfully."}


# ============================================================================
# DOCTOR APPOINTMENT ENDPOINTS
# ============================================================================

@router.get("/doctor/appointments", response_model=List[AppointmentResponse])
async def list_doctor_appointments(
    status_filter: Optional[str] = Query(None, alias="status", description="Filter by status (PENDING, ACCEPTED, etc.)"),
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor retrieves all appointments assigned to them, optionally filtered by status.
    """
    return await appointment_service.get_doctor_appointments(current_doctor.id, status_filter)

@router.get("/doctor/appointments/stats", response_model=AppointmentStatsResponse)
async def get_doctor_appointment_stats(
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Retrieve live dynamic counts of pending, upcoming, completed, and rejected appointments for the doctor.
    """
    return await appointment_service.get_doctor_appointment_stats(current_doctor.id)

@router.patch("/appointments/{appointment_id}/accept", response_model=AppointmentResponse)
async def doctor_accept_appointment(
    appointment_id: str,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor accepts a pending appointment request.
    Verifies ownership and prevents double-booking conflict.
    """
    return await appointment_service.doctor_accept_appointment(current_doctor.id, appointment_id)

@router.patch("/appointments/{appointment_id}/reject", response_model=AppointmentResponse)
async def doctor_reject_appointment(
    appointment_id: str,
    payload: Optional[AppointmentRejectRequest] = None,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor rejects a pending appointment request with an optional clinical note.
    """
    reason = payload.get_reason() if payload else "Unavailable at the requested time."
    return await appointment_service.doctor_reject_appointment(current_doctor.id, appointment_id, reason)

@router.patch("/appointments/{appointment_id}/complete", response_model=AppointmentResponse)
async def doctor_complete_appointment(
    appointment_id: str,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor marks an accepted appointment as completed after consultation.
    """
    return await appointment_service.doctor_complete_appointment(current_doctor.id, appointment_id)
