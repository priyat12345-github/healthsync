import uuid
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import HTTPException, status
from app.database import get_symptom_collection
from app.schemas.symptom import SymptomAnalysisRequest, SymptomRecordResponse, SymptomAnalysisDetails, ConditionItem
from app.services.ai_service import ai_service, AIServiceError

class SymptomService:
    async def init_indexes(self):
        """Initializes database indexes for symptom records collection."""
        try:
            col = get_symptom_collection()
            await col.create_index("user_id")
            await col.create_index("created_at")
        except Exception:
            pass

    async def analyze_symptoms(self, user_id: str, request: SymptomAnalysisRequest) -> SymptomRecordResponse:
        cleaned_symptoms = request.symptoms.strip()
        cleaned_duration = request.duration.strip()
        cleaned_info = request.additional_info.strip() if request.additional_info else None

        now = datetime.now(timezone.utc)

        # Call AI Service for structured clinical guidance
        try:
            analysis_dict = await ai_service.analyze_symptoms_structured(
                symptoms=cleaned_symptoms,
                duration=cleaned_duration,
                age=request.age,
                gender=request.gender,
                additional_info=cleaned_info
            )
        except AIServiceError as e:
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(e)
            )

        # Save record in MongoDB collection symptom_records
        record_id = str(uuid.uuid4())
        doc = {
            "_id": record_id,
            "user_id": user_id,
            "age": request.age,
            "gender": request.gender,
            "symptoms": cleaned_symptoms,
            "duration": cleaned_duration,
            "additional_info": cleaned_info,
            "analysis": analysis_dict,
            "created_at": now
        }

        col = get_symptom_collection()
        await col.insert_one(doc)

        return SymptomRecordResponse(
            id=record_id,
            user_id=user_id,
            age=request.age,
            gender=request.gender,
            symptoms=cleaned_symptoms,
            duration=cleaned_duration,
            additional_info=cleaned_info,
            analysis=SymptomAnalysisDetails(
                possible_conditions=[
                    ConditionItem(**c) for c in analysis_dict.get("possible_conditions", [])
                ],
                severity=analysis_dict.get("severity", "Low"),
                guidance=analysis_dict.get("guidance", []),
                warning_signs=analysis_dict.get("warning_signs", []),
                medical_attention=analysis_dict.get("medical_attention", "")
            ),
            possible_causes=[c.get("name") if isinstance(c, dict) else str(c) for c in analysis_dict.get("possible_conditions", [])],
            explanation=analysis_dict.get("medical_attention", ""),
            severity=analysis_dict.get("severity", "Low"),
            doctor_consultation_advised=True,
            created_at=now
        )

    async def get_patient_symptom_history(self, user_id: str) -> List[SymptomRecordResponse]:
        col = get_symptom_collection()
        cursor = col.find({"$or": [{"user_id": user_id}, {"patient_id": user_id}]}).sort("created_at", -1)
        docs = await cursor.to_list(100)

        history = []
        for d in docs:
            analysis_raw = d.get("analysis", {})
            # Handle legacy/backward compatibility format if present
            if not analysis_raw and "possible_causes" in d:
                analysis_raw = {
                    "possible_conditions": [{"name": c, "reason": "Reported symptom correlation"} for c in d.get("possible_causes", [])],
                    "severity": d.get("severity", "Low"),
                    "guidance": d.get("recommended_next_steps", []),
                    "warning_signs": d.get("warning_signs", []),
                    "medical_attention": "Consult a healthcare provider if symptoms persist."
                }

            history.append(
                SymptomRecordResponse(
                    id=str(d["_id"]),
                    user_id=str(d.get("user_id") or d.get("patient_id", user_id)),
                    age=d.get("age"),
                    gender=d.get("gender"),
                    symptoms=d.get("symptoms", ""),
                    duration=d.get("duration", ""),
                    additional_info=d.get("additional_info"),
                    analysis=SymptomAnalysisDetails(
                        possible_conditions=[
                            ConditionItem(**c) if isinstance(c, dict) else ConditionItem(name=str(c), reason="Correlated symptom")
                            for c in analysis_raw.get("possible_conditions", [])
                        ],
                        severity=analysis_raw.get("severity", "Low"),
                        guidance=analysis_raw.get("guidance", []),
                        warning_signs=analysis_raw.get("warning_signs", []),
                        medical_attention=analysis_raw.get("medical_attention", "Consult a physician if needed.")
                    ),
                    possible_causes=[c.get("name") if isinstance(c, dict) else str(c) for c in analysis_raw.get("possible_conditions", [])],
                    explanation=analysis_raw.get("medical_attention", ""),
                    severity=analysis_raw.get("severity", "Low"),
                    doctor_consultation_advised=True,
                    created_at=d.get("created_at") or datetime.now(timezone.utc)
                )
            )
        return history

    async def get_record_by_id(self, user_id: str, record_id: str) -> SymptomRecordResponse:
        col = get_symptom_collection()
        doc = await col.find_one({"_id": record_id})
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Symptom record not found.")

        owner_id = doc.get("user_id") or doc.get("patient_id")
        if str(owner_id) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: You do not have permission to view this symptom record."
            )

        analysis_raw = doc.get("analysis", {})
        if not analysis_raw and "possible_causes" in doc:
            analysis_raw = {
                "possible_conditions": [{"name": c, "reason": "Reported symptom correlation"} for c in doc.get("possible_causes", [])],
                "severity": doc.get("severity", "Low"),
                "guidance": doc.get("recommended_next_steps", []),
                "warning_signs": doc.get("warning_signs", []),
                "medical_attention": "Consult a healthcare provider if symptoms persist."
            }

        return SymptomRecordResponse(
            id=str(doc["_id"]),
            user_id=str(owner_id),
            age=doc.get("age"),
            gender=doc.get("gender"),
            symptoms=doc.get("symptoms", ""),
            duration=doc.get("duration", ""),
            additional_info=doc.get("additional_info"),
            analysis=SymptomAnalysisDetails(
                possible_conditions=[
                    ConditionItem(**c) if isinstance(c, dict) else ConditionItem(name=str(c), reason="Correlated symptom")
                    for c in analysis_raw.get("possible_conditions", [])
                ],
                severity=analysis_raw.get("severity", "Low"),
                guidance=analysis_raw.get("guidance", []),
                warning_signs=analysis_raw.get("warning_signs", []),
                medical_attention=analysis_raw.get("medical_attention", "Consult a physician if needed.")
            ),
            possible_causes=[c.get("name") if isinstance(c, dict) else str(c) for c in analysis_raw.get("possible_conditions", [])],
            explanation=analysis_raw.get("medical_attention", ""),
            severity=analysis_raw.get("severity", "Low"),
            doctor_consultation_advised=True,
            created_at=doc.get("created_at") or datetime.now(timezone.utc)
        )

    async def delete_record_by_id(self, user_id: str, record_id: str) -> Dict[str, str]:
        col = get_symptom_collection()
        doc = await col.find_one({"_id": record_id})
        if not doc:
            raise HTTPException(status_code=status.HTTP_404_NOT_FOUND, detail="Symptom record not found.")

        owner_id = doc.get("user_id") or doc.get("patient_id")
        if str(owner_id) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: You do not have permission to delete this symptom record."
            )

        await col.delete_one({"_id": record_id})
        return {"message": "Symptom analysis record deleted successfully."}

symptom_service = SymptomService()
