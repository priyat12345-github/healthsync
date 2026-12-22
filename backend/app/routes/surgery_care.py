import logging
import os
import uuid
import shutil
from datetime import datetime, timezone
from typing import List, Optional
from fastapi import APIRouter, Depends, HTTPException, status, UploadFile, File, Form, Query
from fastapi.responses import FileResponse
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials

from app.routes.auth import get_current_user
from app.routes.doctor_portal import get_current_doctor
from app.schemas.auth import UserResponse
from app.schemas.doctor_auth import DoctorProfileResponse
from app.schemas.surgery_care import (
    SurgeryCareCreate,
    SurgeryCareResponse,
    SurgeryConditionCreate,
    SurgeryConditionUpdate,
    PatientSubmitConditionRequest,
    DoctorReadinessDecisionRequest,
    DoctorTransitionPhaseRequest,
    PostSurgeryRecoveryUpdateRequest,
    SurgeryCareStatsResponse,
    FileMetadata
)
from app.services.surgery_care_service import surgery_care_service
from app.utils.security import decode_access_token

logger = logging.getLogger("healthsync.surgery_care_routes")
router = APIRouter(prefix="/surgery-care", tags=["Surgery Care & Post-Op Monitoring"])

UPLOAD_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.dirname(__file__))), "uploads", "surgery_media")
os.makedirs(UPLOAD_DIR, exist_ok=True)

security_scheme = HTTPBearer(auto_error=False)

async def get_current_actor(
    credentials: HTTPAuthorizationCredentials = Depends(security_scheme)
) -> dict:
    """
    Unified dependency to resolve identity and role for either Patient or Doctor.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is missing.",
            headers={"WWW-Authenticate": "Bearer"}
        )
    payload = decode_access_token(credentials.credentials)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or token is invalid.",
            headers={"WWW-Authenticate": "Bearer"}
        )
    user_id = payload.get("sub")
    role = payload.get("role", "patient")  # default to patient if role claim omitted
    return {"id": user_id, "role": role}

# ----------------- CARE PLAN MANAGEMENT ----------------- #

@router.post("", response_model=SurgeryCareResponse, status_code=status.HTTP_201_CREATED)
async def create_surgery_care(
    payload: SurgeryCareCreate,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only: Creates a comprehensive Pre-Surgery Care & Verification Plan
    linked to an accepted consultation appointment.
    """
    return await surgery_care_service.create_surgery_care_plan(current_doctor.id, payload)

@router.get("/patient", response_model=List[SurgeryCareResponse])
async def list_patient_surgery_care(
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Patient-only: Lists all surgical care plans and pre/post checklists for the patient.
    """
    return await surgery_care_service.list_patient_surgery_care(current_user.id)

@router.get("/doctor", response_model=List[SurgeryCareResponse])
async def list_doctor_surgery_care(
    phase: Optional[str] = None,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only: Lists all surgical patients assigned to the authenticated physician.
    """
    return await surgery_care_service.list_doctor_surgery_care(current_doctor.id, phase=phase)

@router.get("/doctor/stats", response_model=SurgeryCareStatsResponse)
async def get_doctor_surgery_stats(
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only: Retrieves live KPI statistics for pre-surgery reviews,
    post-surgery monitoring cases, and unread patient messages.
    """
    return await surgery_care_service.get_doctor_surgery_stats(current_doctor.id)

@router.get("/{care_id}", response_model=SurgeryCareResponse)
async def get_surgery_care(
    care_id: str,
    actor: dict = Depends(get_current_actor)
):
    """
    Retrieves full surgery care details with strict ownership verification.
    """
    return await surgery_care_service.get_surgery_care_by_id(actor["id"], actor["role"], care_id)

# ----------------- CONDITIONS WORKFLOW ----------------- #

@router.post("/{care_id}/conditions", response_model=SurgeryCareResponse)
async def doctor_add_condition(
    care_id: str,
    condition_in: SurgeryConditionCreate,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only: Adds a surgery-specific condition check before the procedure.
    """
    return await surgery_care_service.doctor_add_condition(current_doctor.id, care_id, condition_in)

@router.patch("/{care_id}/conditions/{condition_id}", response_model=SurgeryCareResponse)
async def doctor_update_condition(
    care_id: str,
    condition_id: str,
    updates: SurgeryConditionUpdate,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only: Individually reviews, writes notes, or confirms a pre-surgery condition.
    """
    return await surgery_care_service.doctor_update_condition(
        current_doctor.id, care_id, condition_id, updates
    )

@router.delete("/{care_id}/conditions/{condition_id}", response_model=SurgeryCareResponse)
async def doctor_remove_condition(
    care_id: str,
    condition_id: str,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only: Removes an unnecessary condition from the surgery checklist.
    """
    return await surgery_care_service.doctor_remove_condition(current_doctor.id, care_id, condition_id)

@router.post("/{care_id}/conditions/{condition_id}/submit", response_model=SurgeryCareResponse)
async def patient_submit_condition(
    care_id: str,
    condition_id: str,
    payload: PatientSubmitConditionRequest,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Patient-only: Submits reports, proof, or instructions confirmation for a required condition.
    Updates status to SUBMITTED for physician review.
    """
    return await surgery_care_service.patient_submit_condition(
        current_user.id, care_id, condition_id, payload
    )

# ----------------- SURGICAL READINESS & PHASE DECISIONS ----------------- #

@router.post("/{care_id}/ready", response_model=SurgeryCareResponse)
async def doctor_decide_readiness(
    care_id: str,
    payload: DoctorReadinessDecisionRequest,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only explicit action: Confirms patient READY_FOR_SURGERY or NOT_READY / NEEDS_ATTENTION.
    """
    return await surgery_care_service.doctor_decide_readiness(
        current_doctor.id, care_id, payload
    )

@router.post("/{care_id}/transition-phase", response_model=SurgeryCareResponse)
async def doctor_transition_phase(
    care_id: str,
    payload: DoctorTransitionPhaseRequest,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Doctor-only action: Marks procedure completed and transitions care plan to POST_SURGERY.
    """
    return await surgery_care_service.doctor_transition_phase(
        current_doctor.id, care_id, payload.phase, payload.note
    )

# ----------------- POST-SURGERY RECOVERY CHECK-INS ----------------- #

@router.post("/{care_id}/recovery-updates", response_model=SurgeryCareResponse)
async def patient_add_recovery_update(
    care_id: str,
    payload: PostSurgeryRecoveryUpdateRequest,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Patient-only: Records a daily post-operative recovery check-in with symptoms,
    pain level (0-10), body temp, and attached wound photos/videos.
    """
    return await surgery_care_service.patient_add_recovery_update(
        current_user.id, care_id, payload
    )

# ----------------- SECURE MEDIA UPLOAD & STORAGE ----------------- #

ALLOWED_MEDIA_EXTENSIONS = {
    "image": {".jpg", ".jpeg", ".png", ".webp"},
    "video": {".mp4", ".webm", ".mov"},
    "document": {".pdf"}
}
MAX_MEDIA_FILE_SIZES = {
    "image": 15 * 1024 * 1024,      # 15 MB
    "document": 25 * 1024 * 1024,   # 25 MB
    "video": 50 * 1024 * 1024       # 50 MB
}

@router.post("/upload-media", response_model=FileMetadata)
async def upload_medical_media(
    file: UploadFile = File(...),
    file_type: str = Form("image"),  # image, video, document
    actor: dict = Depends(get_current_actor)
):
    """
    Secure access-controlled upload for wound photos, recovery videos, and medical reports.
    Saves file with cryptographic UUID and enforces strict size/type constraints.
    """
    clean_type = (file_type or "image").lower().strip()
    if clean_type not in ALLOWED_MEDIA_EXTENSIONS:
        clean_type = "image"

    allowed_exts = ALLOWED_MEDIA_EXTENSIONS[clean_type]
    ext = os.path.splitext(file.filename)[1].lower() if file.filename else ""
    
    all_allowed = set.union(*ALLOWED_MEDIA_EXTENSIONS.values())
    if ext not in all_allowed:
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail=f"Unsupported or unsafe file extension '{ext}'. Executable and unapproved files are prohibited."
        )

    max_size = MAX_MEDIA_FILE_SIZES.get(clean_type, 15 * 1024 * 1024)
    file_id = f"med-{uuid.uuid4().hex[:12]}{ext}"
    dest_path = os.path.join(UPLOAD_DIR, file_id)

    total_bytes = 0
    try:
        with open(dest_path, "wb") as buffer:
            while True:
                chunk = await file.read(1024 * 1024)  # 1MB chunks
                if not chunk:
                    break
                total_bytes += len(chunk)
                if total_bytes > max_size:
                    buffer.close()
                    if os.path.exists(dest_path):
                        os.remove(dest_path)
                    raise HTTPException(
                        status_code=status.HTTP_400_BAD_REQUEST,
                        detail=f"Uploaded file exceeds the maximum allowed limit of {max_size // (1024 * 1024)} MB."
                    )
                buffer.write(chunk)
    except HTTPException:
        raise
    except Exception as e:
        if os.path.exists(dest_path):
            os.remove(dest_path)
        logger.error(f"Error saving media upload: {e}")
        raise HTTPException(status_code=500, detail="Failed to securely store uploaded media.")

    if total_bytes == 0:
        if os.path.exists(dest_path):
            os.remove(dest_path)
        raise HTTPException(
            status_code=status.HTTP_400_BAD_REQUEST,
            detail="Uploaded file is empty."
        )

    file_url = f"/surgery-care/media/{file_id}"

    return FileMetadata(
        fileId=file_id,
        fileType=clean_type,
        fileName=os.path.basename(file.filename or file_id),
        fileUrl=file_url,
        fileSize=total_bytes,
        uploadedBy=actor["id"],
        uploadedAt=datetime.now(timezone.utc)
    )

@router.get("/media/{file_id}")
async def get_medical_media(
    file_id: str,
    token: Optional[str] = Query(None),
    credentials: Optional[HTTPAuthorizationCredentials] = Depends(security_scheme)
):
    """
    Access-controlled media retrieval. Supports direct browser viewing with query token,
    bearer token, and strict path traversal protection.
    """
    clean_file_id = os.path.basename(file_id)
    if clean_file_id != file_id or ".." in file_id:
        raise HTTPException(status_code=status.HTTP_400_BAD_REQUEST, detail="Invalid file identifier.")

    auth_token = None
    if credentials and credentials.credentials:
        auth_token = credentials.credentials
    elif token:
        auth_token = token

    if not auth_token:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is required to view medical media.",
            headers={"WWW-Authenticate": "Bearer"}
        )

    payload = decode_access_token(auth_token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or token is invalid.",
            headers={"WWW-Authenticate": "Bearer"}
        )

    file_path = os.path.join(UPLOAD_DIR, clean_file_id)
    if not os.path.exists(file_path):
        raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Requested medical media file was not found.")

    return FileResponse(file_path)
