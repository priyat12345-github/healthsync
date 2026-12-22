from fastapi import APIRouter, Query
from typing import List, Optional
from app.schemas.hospital import HospitalResponse
from app.services.hospital_service import hospital_service

router = APIRouter(prefix="/hospitals", tags=["Hospital Search & Discovery"])

@router.get("", response_model=List[HospitalResponse])
async def search_hospitals(
    specialty: Optional[str] = Query(None, description="Clinical specialty filter"),
    location: Optional[str] = Query(None, description="Location/City filter"),
    search: Optional[str] = Query(None, description="Search term for hospital name or address"),
    lat: Optional[float] = Query(None, description="User latitude for distance calculation"),
    lng: Optional[float] = Query(None, description="User longitude for distance calculation"),
    radius_km: Optional[float] = Query(None, description="Search radius in kilometers")
):
    """
    Search hospitals by clinical department, location, coordinates, or name.
    """
    return await hospital_service.get_hospitals(
        specialty=specialty,
        location=location,
        search=search,
        lat=lat,
        lng=lng,
        radius_km=radius_km
    )

@router.get("/specialties", response_model=List[str])
async def get_hospital_specialties():
    """
    Retrieves the unique list of medical departments and specialties available across hospitals.
    """
    return await hospital_service.get_specialties()

@router.get("/locations", response_model=List[str])
async def get_hospital_locations():
    """
    Retrieves the unique list of cities/locations where hospitals are registered.
    """
    return await hospital_service.get_locations()

@router.get("/{hospital_id}", response_model=HospitalResponse)
async def get_hospital_detail(hospital_id: str):
    """
    Retrieves full details for a healthcare facility.
    """
    return await hospital_service.get_hospital_by_id(hospital_id)
