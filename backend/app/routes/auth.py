from fastapi import APIRouter, Depends, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.schemas.auth import UserCreate, UserLogin, UserResponse, Token, UserProfileUpdate
from app.services.auth_service import auth_service
from app.utils.security import decode_access_token

router = APIRouter(prefix="/auth", tags=["Authentication"])
security_scheme = HTTPBearer(auto_error=False)

async def get_current_user(credentials: HTTPAuthorizationCredentials = Depends(security_scheme)) -> UserResponse:
    if not credentials or not credentials.credentials:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Authentication token is missing or invalid.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    token = credentials.credentials
    payload = decode_access_token(token)
    if not payload:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Session expired or token is invalid. Please log in again.",
            headers={"WWW-Authenticate": "Bearer"},
        )
    user_id = payload.get("sub")
    if not user_id:
        raise HTTPException(
            status_code=status.HTTP_401_UNAUTHORIZED,
            detail="Invalid token claims.",
            headers={"WWW-Authenticate": "Bearer"},
        )

    # Strict Role Guard: Ensure doctor tokens cannot access patient endpoints
    role = payload.get("role")
    if role and role == "doctor":
        raise HTTPException(
            status_code=status.HTTP_403_FORBIDDEN,
            detail="Access forbidden. Doctor accounts cannot access patient endpoints."
        )

    return await auth_service.get_current_user_profile(user_id)

@router.post("/signup", response_model=Token, status_code=status.HTTP_201_CREATED)
async def signup(user_in: UserCreate):
    """
    Register a new patient user.
    Hashes password, stores record in MongoDB, and returns JWT session token.
    """
    return await auth_service.register_user(user_in)

@router.post("/login", response_model=Token)
async def login(login_in: UserLogin):
    """
    Authenticate an existing user with email and password.
    Returns signed JWT access token and user profile information.
    """
    return await auth_service.login_user(login_in)

@router.get("/me", response_model=UserResponse)
async def get_current_user_info(current_user: UserResponse = Depends(get_current_user)):
    """
    Retrieve profile details for the authenticated user.
    """
    return current_user

@router.put("/profile", response_model=UserResponse)
async def update_profile(
    updates: UserProfileUpdate,
    current_user: UserResponse = Depends(get_current_user)
):
    """
    Update patient personal details (name, age, gender, phone).
    """
    return await auth_service.update_user_profile(current_user.id, updates)
