from fastapi import APIRouter, Depends, Query, status
from typing import List, Optional
from pydantic import BaseModel
from app.routes.auth import get_current_user
from app.schemas.auth import UserResponse
from app.schemas.surgery import (
    SurgeryCreate,
    SurgeryResponse,
    HealthLogCreate,
    HealthLogResponse
)
from app.services.surgery_service import surgery_service

router = APIRouter(prefix="/surgery", tags=["Surgery Monitoring & Care"])

class ChecklistToggleRequest(BaseModel):
    completed: bool

@router.post("", response_model=SurgeryResponse, status_code=status.HTTP_201_CREATED)
async def create_surgery(
    payload: SurgeryCreate,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Registers a pre-surgery care timeline with doctor instructions and preparation checklist.
    """
    return await surgery_service.create_surgery_record(current_user.id, payload)

@router.get("", response_model=List[SurgeryResponse])
async def list_surgeries(current_user: UserResponse = Depends(get_current_user)):
    """
    Lists surgery care plans for the authenticated patient.
    """
    return await surgery_service.get_patient_surgeries(current_user.id)

@router.put("/{surgery_id}/checklist/{item_id}", response_model=SurgeryResponse)
async def toggle_checklist_item(
    surgery_id: str,
    item_id: str,
    payload: ChecklistToggleRequest,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Updates completion state of a pre-surgery preparation checklist item.
    """
    return await surgery_service.update_checklist_item(
        current_user.id,
        surgery_id,
        item_id,
        payload.completed
    )

@router.post("/{surgery_id}/health-log", response_model=HealthLogResponse, status_code=status.HTTP_201_CREATED)
async def log_post_surgery_vitals(
    surgery_id: str,
    payload: HealthLogCreate,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Records daily post-operative health indicators (pain score 0-10, body temp, symptoms, meds).
    """
    return await surgery_service.add_health_log(current_user.id, surgery_id, payload)

@router.get("/{surgery_id}/health-log", response_model=List[HealthLogResponse])
async def get_surgery_health_logs(
    surgery_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Retrieves chronological recovery logs and vitals for a given surgery.
    """
    return await surgery_service.get_health_logs(current_user.id, surgery_id)

@router.get("/health-logs/all", response_model=List[HealthLogResponse])
async def get_all_patient_health_logs(current_user: UserResponse = Depends(get_current_user)):
    """
    Retrieves all recovery vitals logged across all patient procedures.
    """
    return await surgery_service.get_health_logs(current_user.id)
