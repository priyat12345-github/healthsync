import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status
from app.database import get_surgery_collection, get_health_log_collection
from app.utils.date_validation import validate_future_date
from app.schemas.surgery import (
    SurgeryCreate,
    SurgeryResponse,
    SurgeryChecklistItem,
    HealthLogCreate,
    HealthLogResponse
)

DEFAULT_CHECKLIST = [
    {"id": "c1", "label": "Pre-surgery consultation completed", "completed": False},
    {"id": "c2", "label": "Required laboratory & imaging tests completed", "completed": False},
    {"id": "c3", "label": "Doctor preparation instructions reviewed", "completed": False},
    {"id": "c4", "label": "Hospital admission documents prepared", "completed": False},
    {"id": "c5", "label": "Arrival time and transportation arranged", "completed": False}
]

class SurgeryService:
    async def create_surgery_record(self, user_id: str, surgery_in: SurgeryCreate) -> SurgeryResponse:
        validate_future_date(surgery_in.surgery_date, label="surgery")
        col = get_surgery_collection()
        now = datetime.now(timezone.utc)
        surgery_id = str(uuid.uuid4())

        checklist = [
            item.dict() for item in surgery_in.checklist
        ] if surgery_in.checklist else DEFAULT_CHECKLIST

        record = {
            "_id": surgery_id,
            "patient_id": user_id,
            "surgery_type": surgery_in.surgery_type.strip(),
            "surgery_date": surgery_in.surgery_date,
            "doctor_name": surgery_in.doctor_name.strip(),
            "hospital_name": surgery_in.hospital_name.strip(),
            "doctor_instructions": surgery_in.doctor_instructions,
            "checklist": checklist,
            "created_at": now
        }

        await col.insert_one(record)

        return SurgeryResponse(
            id=surgery_id,
            patient_id=user_id,
            surgery_type=record["surgery_type"],
            surgery_date=record["surgery_date"],
            doctor_name=record["doctor_name"],
            hospital_name=record["hospital_name"],
            doctor_instructions=record["doctor_instructions"],
            checklist=[SurgeryChecklistItem(**c) for c in checklist],
            created_at=now
        )

    async def get_patient_surgeries(self, user_id: str) -> List[SurgeryResponse]:
        col = get_surgery_collection()
        cursor = col.find({"patient_id": user_id}).sort("surgery_date", -1)
        docs = await cursor.to_list(20)
        return [
            SurgeryResponse(
                id=str(d["_id"]),
                patient_id=str(d["patient_id"]),
                surgery_type=d.get("surgery_type", ""),
                surgery_date=d.get("surgery_date", ""),
                doctor_name=d.get("doctor_name", ""),
                hospital_name=d.get("hospital_name", ""),
                doctor_instructions=d.get("doctor_instructions"),
                checklist=[SurgeryChecklistItem(**c) for c in d.get("checklist", DEFAULT_CHECKLIST)],
                created_at=d.get("created_at") or datetime.now(timezone.utc)
            )
            for d in docs
        ]

    async def update_checklist_item(self, user_id: str, surgery_id: str, item_id: str, completed: bool) -> SurgeryResponse:
        col = get_surgery_collection()
        doc = await col.find_one({"_id": surgery_id, "patient_id": user_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery record not found.")

        checklist = doc.get("checklist", [])
        for item in checklist:
            if item.get("id") == item_id:
                item["completed"] = completed
                break

        await col.update_one({"_id": surgery_id}, {"$set": {"checklist": checklist}})

        return SurgeryResponse(
            id=str(doc["_id"]),
            patient_id=str(doc["patient_id"]),
            surgery_type=doc.get("surgery_type", ""),
            surgery_date=doc.get("surgery_date", ""),
            doctor_name=doc.get("doctor_name", ""),
            hospital_name=doc.get("hospital_name", ""),
            doctor_instructions=doc.get("doctor_instructions"),
            checklist=[SurgeryChecklistItem(**c) for c in checklist],
            created_at=doc.get("created_at") or datetime.now(timezone.utc)
        )

    async def add_health_log(self, user_id: str, surgery_id: str, log_in: HealthLogCreate) -> HealthLogResponse:
        col = get_health_log_collection()
        now = datetime.now(timezone.utc)
        log_id = str(uuid.uuid4())

        # Evaluate clinical warning signs
        warning = None
        symptom_str = " ".join(log_in.symptoms).lower()
        if log_in.temperature >= 101.5 or log_in.pain_level >= 8 or "shortness of breath" in symptom_str or "pus" in symptom_str:
            warning = (
                "⚠️ Clinical Caution: A high temperature, severe pain, or acute respiratory/wound symptoms "
                "may require prompt evaluation. Please contact your surgeon or post-operative care hotline."
            )

        record = {
            "_id": log_id,
            "surgery_id": surgery_id,
            "patient_id": user_id,
            "pain_level": log_in.pain_level,
            "temperature": log_in.temperature,
            "symptoms": log_in.symptoms,
            "medication_taken": log_in.medication_taken,
            "recovery_notes": log_in.recovery_notes,
            "recorded_at": now,
            "warning": warning
        }

        await col.insert_one(record)

        return HealthLogResponse(
            id=log_id,
            surgery_id=surgery_id,
            patient_id=user_id,
            pain_level=log_in.pain_level,
            temperature=log_in.temperature,
            symptoms=log_in.symptoms,
            medication_taken=log_in.medication_taken,
            recovery_notes=log_in.recovery_notes,
            recorded_at=now,
            warning=warning
        )

    async def get_health_logs(self, user_id: str, surgery_id: Optional[str] = None) -> List[HealthLogResponse]:
        col = get_health_log_collection()
        filt: Dict[str, Any] = {"patient_id": user_id}
        if surgery_id:
            filt["surgery_id"] = surgery_id

        cursor = col.find(filt).sort("recorded_at", 1)
        docs = await cursor.to_list(100)

        return [
            HealthLogResponse(
                id=str(d["_id"]),
                surgery_id=str(d.get("surgery_id", "")),
                patient_id=str(d["patient_id"]),
                pain_level=d.get("pain_level", 0),
                temperature=float(d.get("temperature", 98.6)),
                symptoms=d.get("symptoms", []),
                medication_taken=d.get("medication_taken", True),
                recovery_notes=d.get("recovery_notes"),
                recorded_at=d.get("recorded_at") or datetime.now(timezone.utc),
                warning=d.get("warning")
            )
            for d in docs
        ]

surgery_service = SurgeryService()
