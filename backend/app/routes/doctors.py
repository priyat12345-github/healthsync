from fastapi import APIRouter, Query
from typing import List, Optional
from app.schemas.doctor import DoctorResponse
from app.services.doctor_service import doctor_service

router = APIRouter(prefix="/doctors", tags=["Doctor Recommendation & Discovery"])

@router.get("", response_model=List[DoctorResponse])
async def search_doctors(
    specialization: Optional[str] = Query(None, description="Specialty filter"),
    location: Optional[str] = Query(None, description="Location/City filter"),
    hospital: Optional[str] = Query(None, description="Hospital name or ID filter"),
    consultation_type: Optional[str] = Query(None, description="Virtual / In-person / Both"),
    search: Optional[str] = Query(None, description="General search keyword"),
    lat: Optional[float] = Query(None, description="User latitude for distance calculation"),
    lng: Optional[float] = Query(None, description="User longitude for distance calculation"),
    radius_km: Optional[float] = Query(None, description="Search radius in kilometers")
):
    """
    Search and recommend doctors filtered by specialty, location, hospital, radius, or mode.
    """
    return await doctor_service.get_doctors(
        specialization=specialization,
        location=location,
        hospital=hospital,
        consultation_type=consultation_type,
        search=search,
        lat=lat,
        lng=lng,
        radius_km=radius_km
    )

@router.get("/specializations", response_model=List[str])
async def get_doctor_specializations():
    """
    Retrieves the unique list of medical specializations available in the directory.
    """
    return await doctor_service.get_specializations()

@router.get("/locations", response_model=List[str])
async def get_doctor_locations():
    """
    Retrieves the unique list of cities/locations for doctors in the directory.
    """
    return await doctor_service.get_locations()

@router.get("/{doctor_id}", response_model=DoctorResponse)
async def get_doctor_detail(doctor_id: str):
    """
    Retrieves full profile details for an individual physician.
    """
    return await doctor_service.get_doctor_by_id(doctor_id)
