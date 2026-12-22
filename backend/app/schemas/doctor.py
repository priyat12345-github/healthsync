from pydantic import BaseModel
from typing import List, Optional

class DoctorResponse(BaseModel):
    id: str
    name: str
    specialization: str
    hospital: str
    hospital_id: Optional[str] = None
    location: str
    address: Optional[str] = None
    experience: int
    consultation_fee: float
    available_days: List[str]
    available_time: str
    contact: str
    rating: float
    consultation_type: str
    latitude: Optional[float] = None
    longitude: Optional[float] = None
    distance_km: Optional[float] = None
    about: Optional[str] = None
    education: Optional[str] = None
