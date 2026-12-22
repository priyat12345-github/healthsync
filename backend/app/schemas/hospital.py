from pydantic import BaseModel
from typing import List, Optional

class HospitalResponse(BaseModel):
    id: str
    name: str
    address: str
    location: str
    contact: str
    emergency_services: bool
    specialties: List[str]
    rating: float
    operating_hours: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    distance: Optional[str] = "N/A"
    distance_km: Optional[float] = None
    total_beds: Optional[int] = None
    website: Optional[str] = None
