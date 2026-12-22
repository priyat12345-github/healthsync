import math
from typing import List, Optional
from fastapi import HTTPException, status
from app.database import get_doctor_collection
from app.schemas.doctor import DoctorResponse

def calculate_haversine_distance(lat1: float, lon1: float, lat2: float, lon2: float) -> float:
    """Calculates the great circle distance in kilometers between two GPS coordinates."""
    R = 6371.0  # Earth's radius in kilometers
    dlat = math.radians(lat2 - lat1)
    dlon = math.radians(lon2 - lon1)
    a = (math.sin(dlat / 2) ** 2 +
         math.cos(math.radians(lat1)) * math.cos(math.radians(lat2)) *
         math.sin(dlon / 2) ** 2)
    c = 2 * math.atan2(math.sqrt(a), math.sqrt(1 - a))
    return round(R * c, 1)

class DoctorService:
    async def get_doctors(
        self,
        specialization: Optional[str] = None,
        location: Optional[str] = None,
        hospital: Optional[str] = None,
        consultation_type: Optional[str] = None,
        search: Optional[str] = None,
        lat: Optional[float] = None,
        lng: Optional[float] = None,
        radius_km: Optional[float] = None
    ) -> List[DoctorResponse]:
        col = get_doctor_collection()
        docs = await col.find({}).to_list(200)
        results = []

        for d in docs:
            # Specialization filter
            if specialization and specialization.strip() and specialization.lower() != "all":
                doc_spec = d.get("specialization", "").lower()
                if specialization.lower() not in doc_spec:
                    continue

            # Location filter
            if location and location.strip() and location.lower() != "all":
                doc_loc = (d.get("location", "") + " " + d.get("address", "")).lower()
                if location.lower() not in doc_loc:
                    continue

            # Hospital filter
            if hospital and hospital.strip() and hospital.lower() != "all":
                h_name = d.get("hospital", "").lower()
                h_id = d.get("hospital_id", "").lower()
                req_h = hospital.lower()
                if req_h not in h_name and req_h != h_id:
                    continue

            # Consultation mode filter
            if consultation_type and consultation_type.strip() and consultation_type.lower() != "all":
                doc_type = d.get("consultation_type", "").lower()
                req_type = consultation_type.lower()
                if req_type not in doc_type and "both" not in doc_type:
                    continue

            # Text Search
            if search and search.strip():
                term = search.strip().lower()
                matches = (
                    term in d.get("name", "").lower()
                    or term in d.get("specialization", "").lower()
                    or term in d.get("hospital", "").lower()
                    or term in d.get("location", "").lower()
                    or term in d.get("address", "").lower()
                    or term in d.get("about", "").lower()
                )
                if not matches:
                    continue

            # Distance calculation
            distance_km = None
            d_lat = d.get("latitude")
            d_lng = d.get("longitude")
            if lat is not None and lng is not None and d_lat is not None and d_lng is not None:
                distance_km = calculate_haversine_distance(lat, lng, float(d_lat), float(d_lng))
                if radius_km is not None and distance_km > radius_km:
                    continue

            results.append(DoctorResponse(
                id=str(d["_id"]),
                name=d.get("name", ""),
                specialization=d.get("specialization", ""),
                hospital=d.get("hospital", ""),
                hospital_id=d.get("hospital_id"),
                location=d.get("location", ""),
                address=d.get("address"),
                experience=int(d.get("experience", 0)),
                consultation_fee=float(d.get("consultation_fee", 0.0)),
                available_days=d.get("available_days", []),
                available_time=d.get("available_time", ""),
                contact=d.get("contact", ""),
                rating=float(d.get("rating", 4.5)),
                consultation_type=d.get("consultation_type", "Both (In-person & Virtual)"),
                latitude=d_lat,
                longitude=d_lng,
                distance_km=distance_km,
                about=d.get("about"),
                education=d.get("education")
            ))

        # Sort: if user provided location, sort by distance ascending; otherwise rating descending
        if lat is not None and lng is not None:
            results.sort(key=lambda x: (x.distance_km if x.distance_km is not None else 999999))
        else:
            results.sort(key=lambda x: x.rating, reverse=True)

        return results

    async def get_doctor_by_id(self, doctor_id: str) -> DoctorResponse:
        col = get_doctor_collection()
        d = await col.find_one({"_id": doctor_id})
        if not d:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Doctor with ID '{doctor_id}' was not found."
            )
        return DoctorResponse(
            id=str(d["_id"]),
            name=d.get("name", ""),
            specialization=d.get("specialization", ""),
            hospital=d.get("hospital", ""),
            hospital_id=d.get("hospital_id"),
            location=d.get("location", ""),
            address=d.get("address"),
            experience=int(d.get("experience", 0)),
            consultation_fee=float(d.get("consultation_fee", 0.0)),
            available_days=d.get("available_days", []),
            available_time=d.get("available_time", ""),
            contact=d.get("contact", ""),
            rating=float(d.get("rating", 4.5)),
            consultation_type=d.get("consultation_type", "Both (In-person & Virtual)"),
            latitude=d.get("latitude"),
            longitude=d.get("longitude"),
            about=d.get("about"),
            education=d.get("education")
        )

    async def get_specializations(self) -> List[str]:
        col = get_doctor_collection()
        docs = await col.find({}).to_list(200)
        specs = sorted(list(set(d.get("specialization", "").strip() for d in docs if d.get("specialization"))))
        return specs

    async def get_locations(self) -> List[str]:
        col = get_doctor_collection()
        docs = await col.find({}).to_list(200)
        locs = sorted(list(set(d.get("location", "").strip() for d in docs if d.get("location"))))
        return locs

doctor_service = DoctorService()
