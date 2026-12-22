import math
from typing import List, Optional
from fastapi import HTTPException, status
from app.database import get_hospital_collection
from app.schemas.hospital import HospitalResponse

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

class HospitalService:
    async def get_hospitals(
        self,
        specialty: Optional[str] = None,
        location: Optional[str] = None,
        search: Optional[str] = None,
        lat: Optional[float] = None,
        lng: Optional[float] = None,
        radius_km: Optional[float] = None
    ) -> List[HospitalResponse]:
        col = get_hospital_collection()
        docs = await col.find({}).to_list(100)
        results = []

        for h in docs:
            # Clinical specialty filter
            if specialty and specialty.strip() and specialty.lower() != "all":
                specs = [s.lower() for s in h.get("specialties", [])]
                if not any(specialty.lower() in s for s in specs):
                    continue

            # Location filter
            if location and location.strip() and location.lower() != "all":
                h_loc = (h.get("location", "") + " " + h.get("address", "")).lower()
                if location.lower() not in h_loc:
                    continue

            # Search term
            if search and search.strip():
                term = search.strip().lower()
                matches = (
                    term in h.get("name", "").lower()
                    or term in h.get("address", "").lower()
                    or term in h.get("location", "").lower()
                    or any(term in s.lower() for s in h.get("specialties", []))
                )
                if not matches:
                    continue

            # Distance calculation
            distance_km = None
            h_lat = h.get("latitude")
            h_lng = h.get("longitude")
            if lat is not None and lng is not None and h_lat is not None and h_lng is not None:
                distance_km = calculate_haversine_distance(lat, lng, float(h_lat), float(h_lng))
                if radius_km is not None and distance_km > radius_km:
                    continue

            dist_str = f"{distance_km} km" if distance_km is not None else None

            results.append(HospitalResponse(
                id=str(h["_id"]),
                name=h.get("name", ""),
                address=h.get("address", ""),
                location=h.get("location", ""),
                contact=h.get("contact", ""),
                emergency_services=h.get("emergency_services", True),
                specialties=h.get("specialties", []),
                distance=dist_str,
                distance_km=distance_km,
                rating=float(h.get("rating", 4.5)),
                operating_hours=h.get("operating_hours", "24/7"),
                latitude=h_lat,
                longitude=h_lng,
                total_beds=h.get("total_beds"),
                website=h.get("website")
            ))

        if lat is not None and lng is not None:
            results.sort(key=lambda x: (x.distance_km if x.distance_km is not None else 999999))
        else:
            results.sort(key=lambda x: x.rating, reverse=True)

        return results

    async def get_hospital_by_id(self, hospital_id: str) -> HospitalResponse:
        col = get_hospital_collection()
        h = await col.find_one({"_id": hospital_id})
        if not h:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail=f"Hospital with ID '{hospital_id}' was not found."
            )
        return HospitalResponse(
            id=str(h["_id"]),
            name=h.get("name", ""),
            address=h.get("address", ""),
            location=h.get("location", ""),
            contact=h.get("contact", ""),
            emergency_services=h.get("emergency_services", True),
            specialties=h.get("specialties", []),
            distance=h.get("distance", "N/A"),
            distance_km=None,
            rating=float(h.get("rating", 4.5)),
            operating_hours=h.get("operating_hours", "24/7"),
            latitude=h.get("latitude"),
            longitude=h.get("longitude"),
            total_beds=h.get("total_beds"),
            website=h.get("website")
        )

    async def get_specialties(self) -> List[str]:
        col = get_hospital_collection()
        docs = await col.find({}).to_list(100)
        all_specs = set()
        for h in docs:
            for s in h.get("specialties", []):
                all_specs.add(s.strip())
        return sorted(list(all_specs))

    async def get_locations(self) -> List[str]:
        col = get_hospital_collection()
        docs = await col.find({}).to_list(100)
        return sorted(list(set(h.get("location", "").strip() for h in docs if h.get("location"))))

hospital_service = HospitalService()
