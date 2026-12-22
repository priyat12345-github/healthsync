import logging
from typing import Optional, Dict, Any
from fastapi import APIRouter, Depends, Query, HTTPException, status
from fastapi.security import HTTPBearer, HTTPAuthorizationCredentials
from app.utils.security import decode_access_token
from app.services.notification_service import notification_service
from app.schemas.notification import (
    NotificationResponse,
    NotificationListResponse,
    UnreadCountResponse
)

logger = logging.getLogger("healthsync.notifications_routes")
router = APIRouter(prefix="/notifications", tags=["Notifications"])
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
    role = payload.get("role", "patient")
    return {"id": user_id, "role": role}

@router.get("", response_model=NotificationListResponse)
async def list_my_notifications(
    page: int = Query(1, ge=1, description="Page number"),
    limit: int = Query(20, ge=1, le=100, description="Items per page"),
    unread_only: bool = Query(False, description="Filter only unread notifications"),
    actor: dict = Depends(get_current_actor)
):
    """
    Returns only the authenticated user's notifications sorted by newest first.
    Never exposes other users' notifications.
    """
    return await notification_service.get_user_notifications(
        user_id=actor["id"],
        role=actor["role"],
        page=page,
        limit=limit,
        unread_only=unread_only
    )

@router.get("/unread-count", response_model=UnreadCountResponse)
async def get_unread_notification_count(
    actor: dict = Depends(get_current_actor)
):
    """
    Returns live unread notification count for the authenticated actor.
    """
    return await notification_service.get_unread_count(user_id=actor["id"])

@router.patch("/{notification_id}/read", response_model=NotificationResponse)
async def mark_notification_read(
    notification_id: str,
    actor: dict = Depends(get_current_actor)
):
    """
    Marks a single notification as read. Verifies recipient authorization.
    """
    return await notification_service.mark_as_read(
        user_id=actor["id"],
        notification_id=notification_id
    )

@router.patch("/read-all", response_model=Dict[str, Any])
async def mark_all_notifications_read(
    actor: dict = Depends(get_current_actor)
):
    """
    Marks all notifications for the authenticated user as read.
    """
    return await notification_service.mark_all_as_read(user_id=actor["id"])
