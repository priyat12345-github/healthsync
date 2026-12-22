from fastapi import APIRouter, Depends
from app.routes.auth import get_current_user
from app.schemas.auth import UserResponse
from app.schemas.dashboard import DashboardResponse
from app.services.dashboard_service import dashboard_service

router = APIRouter(prefix="/dashboard", tags=["Patient Health Dashboard"])

@router.get("", response_model=DashboardResponse)
async def get_dashboard_overview(current_user: UserResponse = Depends(get_current_user)):
    """
    Returns aggregated health status, upcoming appointments, lab reports,
    and post-surgery tracking metrics for the patient dashboard.
    """
    return await dashboard_service.get_patient_dashboard(current_user.id)
