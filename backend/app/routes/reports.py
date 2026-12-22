from fastapi import APIRouter, Depends, UploadFile, File, HTTPException
from typing import List, Dict, Any
from app.routes.auth import get_current_user
from app.schemas.auth import UserResponse
from app.schemas.report import MedicalReportResponse
from app.services.report_service import report_service

router = APIRouter(prefix="/reports", tags=["Medical Report Analyzer"])

@router.post("/upload", response_model=MedicalReportResponse)
async def upload_medical_report(
    file: UploadFile = File(...),
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Receives an uploaded medical report (PDF/PNG/JPG/JPEG),
    validates the file, runs OCR, parses biomarkers, generates an AI explanation,
    persists record in MongoDB, and returns the result.
    Patient identity is strictly derived from JWT.
    """
    contents = await file.read()
    if not contents:
        raise HTTPException(
            status_code=400,
            detail="Uploaded file is empty. Please upload a valid medical report."
        )

    return await report_service.process_report_upload(
        user_id=current_user.id,
        filename=file.filename or "medical_report.pdf",
        file_bytes=contents,
        content_type=file.content_type
    )

@router.get("/history", response_model=List[MedicalReportResponse])
async def get_report_history(current_user: UserResponse = Depends(get_current_user)):
    """
    Returns list of all analyzed reports belonging solely to the logged-in patient, sorted newest first.
    """
    return await report_service.get_patient_reports(current_user.id)

@router.get("", response_model=List[MedicalReportResponse])
async def list_patient_reports(current_user: UserResponse = Depends(get_current_user)):
    """
    Alias for /reports/history to ensure compatibility.
    """
    return await report_service.get_patient_reports(current_user.id)

@router.get("/{report_id}", response_model=MedicalReportResponse)
async def get_report_detail(
    report_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Retrieves full OCR extraction, test results, and AI explanation for a specific report.
    Enforces patient ownership verification.
    """
    return await report_service.get_report_by_id(current_user.id, report_id)

@router.delete("/{report_id}")
async def delete_medical_report(
    report_id: str,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Deletes a medical report owned by the authenticated patient.
    """
    return await report_service.delete_report_by_id(current_user.id, report_id)
