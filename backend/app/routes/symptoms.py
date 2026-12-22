from fastapi import APIRouter, Depends, HTTPException
from typing import List, Dict, Any
from app.routes.auth import get_current_user
from app.schemas.auth import UserResponse
from app.schemas.symptom import SymptomAnalysisRequest, SymptomRecordResponse
from app.services.symptom_service import symptom_service

router = APIRouter(prefix="/symptoms", tags=["Symptom Analysis"])

@router.post("/analyze", response_model=SymptomRecordResponse)
async def analyze_symptoms(
    payload: SymptomAnalysisRequest,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Submits patient symptoms for structured educational health analysis.
    Identifies patient from JWT token.
    """
    # Fallback to user profile age/gender if not explicitly provided in the form
    if payload.age is None and current_user.age is not None:
        payload.age = current_user.age
    if payload.gender is None and current_user.gender is not None:
        payload.gender = current_user.gender

    return await symptom_service.analyze_symptoms(current_user.id, payload)

@router.get("/history", response_model=List[SymptomRecordResponse])
async def get_symptom_history(current_user: UserResponse = Depends(get_current_user)):
    """
    Retrieves previous symptom analysis entries belonging solely to the logged-in patient.
    """
    return await symptom_service.get_patient_symptom_history(current_user.id)

@router.get("/{record_id}", response_model=SymptomRecordResponse)
async def get_symptom_record(
    record_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Retrieves a single previous symptom analysis record with ownership verification.
    """
    return await symptom_service.get_record_by_id(current_user.id, record_id)

@router.delete("/{record_id}")
async def delete_symptom_record(
    record_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Deletes a symptom analysis record owned by the authenticated patient.
    """
    return await symptom_service.delete_record_by_id(current_user.id, record_id)
