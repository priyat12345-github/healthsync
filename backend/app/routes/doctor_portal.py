from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.schemas.doctor_auth import (
    DoctorLogin,
    DoctorInviteCreate,
    DoctorInviteResponse,
    DoctorInviteValidateResponse,
    DoctorAcceptInvite,
    DoctorProfileResponse,
    DoctorProfileUpdate,
    DoctorToken
)
from app.services.doctor_auth_service import doctor_auth_service
from app.utils.security import decode_access_token

router = APIRouter(prefix="/doctor", tags=["Doctor Portal & Onboarding"])
doctor_security_scheme = HTTPBearer(auto_error=False)

async def get_current_doctor(
    credentials: HTTPAuthorizationCredentials = Depends(doctor_security_scheme)
) -> DoctorProfileResponse:
    """
    Dependency that enforces JWT authentication and strict doctor role verification.
    Rejects patient tokens and unauthorized users.
    """
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Doctor authentication token is missing.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    token = credentials.credentials
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Doctor session expired or token is invalid. Please sign in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Strict Role Verification
    role = payload.get("role")
    if role != "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden. Only authenticated doctors can access this resource."
        )

    doctor_id = payload.get("sub")
    if not doctor_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid doctor token claims.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    return await doctor_auth_service.get_doctor_profile(doctor_id)

@router.post("/login", response_model=DoctorToken)
async def login_doctor(login_in: DoctorLogin):
    """
    Authenticate a verified physician into the Doctor Portal.
    Verifies credentials, active status, and doctor role. Rejects patient credentials.
    """
    return await doctor_auth_service.login_doctor(login_in)

@router.post("/invite", response_model=DoctorInviteResponse, status_code=status.HTTP_201_CREATED)
async def create_doctor_invitation(invite_in: DoctorInviteCreate):
    """
    Generate an expiring, cryptographically secure invitation link for a new physician.
    Restricted to authorized system/administrative onboarding.
    """
    return await doctor_auth_service.create_invitation(invite_in)

@router.get("/invite/{token}", response_model=DoctorInviteValidateResponse)
async def validate_doctor_invitation(token: str):
    """
    Verify an invitation token status, non-expiration, and single-use eligibility.
    Used by the Doctor Portal accept-invite page to display invited details.
    """
    return await doctor_auth_service.validate_invitation(token)

@router.post("/invite/{token}/accept", response_model=DoctorToken)
async def accept_doctor_invitation(token: str, accept_in: DoctorAcceptInvite):
    """
    Accept an invitation, set secure password, activate doctor account, and return session token.
    Invalidates the single-use token upon completion.
    """
    return await doctor_auth_service.accept_invitation(token, accept_in)

@router.get("/me", response_model=DoctorProfileResponse)
async def get_doctor_self(current_doctor: DoctorProfileResponse = Depends(get_current_doctor)):
    """
    Retrieve current authenticated doctor's full profile.
    """
    return current_doctor

@router.get("/profile", response_model=DoctorProfileResponse)
async def get_doctor_profile_endpoint(current_doctor: DoctorProfileResponse = Depends(get_current_doctor)):
    """
    Retrieve profile details for the doctor portal profile view.
    """
    return current_doctor

@router.put("/profile", response_model=DoctorProfileResponse)
async def update_doctor_profile_endpoint(
    updates: DoctorProfileUpdate,
    current_doctor: DoctorProfileResponse = Depends(get_current_doctor)
):
    """
    Update practicing details, contact desk, fee, and clinical hours for the physician.
    Immutable fields (role, status, id) cannot be modified.
    """
    return await doctor_auth_service.update_doctor_profile(current_doctor.id, updates)
