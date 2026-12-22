import logging
import uuid
from datetime import datetime, timezone
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status

from app.database import (
    get_surgery_care_collection,
    get_appointment_collection,
    get_doctor_collection,
    get_user_collection,
    get_conversation_collection
)
from app.utils.date_validation import validate_future_date
from app.services.auth_service import auth_service
from app.schemas.surgery_care import (
    SurgeryCareCreate,
    SurgeryCareResponse,
    SurgeryCondition,
    SurgeryConditionCreate,
    SurgeryConditionUpdate,
    PatientSubmitConditionRequest,
    DoctorReadinessDecisionRequest,
    PostSurgeryRecoveryUpdateRequest,
    PostSurgeryUpdateRecord,
    SurgeryCareStatsResponse,
    ConditionStatus,
    ReadinessStatus,
    SurgeryPhase,
    PatientConditionSubmission,
    FileMetadata
)

logger = logging.getLogger("healthsync.surgery_care")

DEFAULT_PRE_SURGERY_CONDITIONS = [
    {
        "title": "Required Blood & Pathology Tests Completed",
        "description": "CBC, Coagulation Profile (PT/INR), Serum Electrolytes, and Blood Group Cross-matching.",
        "is_required": True
    },
    {
        "title": "Pre-Operative Imaging & Diagnostics Reviewed",
        "description": "Relevant X-Rays, ECG/Echocardiogram, and surgical site CT/Ultrasound imaging reports.",
        "is_required": True
    },
    {
        "title": "Fasting (NPO) Protocol Confirmed",
        "description": "Confirmed 8 hours of solid food fasting and 2 hours of clear liquids restriction prior to surgery time.",
        "is_required": True
    },
    {
        "title": "Anesthesia & Specialist Medical Clearance",
        "description": "Pre-anesthesia checkup (PAC) clearance and cardiology/pulmonology approvals if indicated.",
        "is_required": True
    },
    {
        "title": "Medication Reconciliation & Instructions Followed",
        "description": "Temporary discontinuation of blood thinners / NSAIDs and management of diabetic medications as instructed.",
        "is_required": True
    },
    {
        "title": "Informed Consent & Pre-Op Briefing Completed",
        "description": "Patient has reviewed risks, procedure details, and signed informed surgical consent document.",
        "is_required": True
    }
]

def format_surgery_care_doc(doc: Dict[str, Any], unread_count: int = 0) -> SurgeryCareResponse:
    """Formats a MongoDB document into a typed SurgeryCareResponse."""
    conditions = []
    for c in doc.get("conditions", []):
        sub_data = c.get("patientSubmission")
        sub_obj = None
        if sub_data:
            files = [
                FileMetadata(**f) if isinstance(f, dict) else f
                for f in sub_data.get("files", [])
            ]
            sub_obj = PatientConditionSubmission(
                note=sub_data.get("note"),
                submittedAt=sub_data.get("submittedAt"),
                files=files
            )
        conditions.append(SurgeryCondition(
            conditionId=c.get("conditionId", str(uuid.uuid4())),
            title=c.get("title", ""),
            description=c.get("description"),
            status=ConditionStatus(c.get("status", ConditionStatus.PENDING)),
            is_required=c.get("is_required", True),
            patientSubmission=sub_obj,
            doctorNote=c.get("doctorNote"),
            confirmedAt=c.get("confirmedAt"),
            confirmedBy=c.get("confirmedBy")
        ))

    recovery_updates = []
    for u in doc.get("recoveryUpdates", []):
        files = [
            FileMetadata(**f) if isinstance(f, dict) else f
            for f in u.get("files", [])
        ]
        created_at = u.get("createdAt")
        if isinstance(created_at, str):
            try:
                created_at = datetime.fromisoformat(created_at)
            except Exception:
                created_at = datetime.now(timezone.utc)
        elif not isinstance(created_at, datetime):
            created_at = datetime.now(timezone.utc)

        recovery_updates.append(PostSurgeryUpdateRecord(
            updateId=u.get("updateId", str(uuid.uuid4())),
            feeling=u.get("feeling", ""),
            problems=u.get("problems"),
            painScore=u.get("painScore"),
            temperature=u.get("temperature"),
            files=files,
            doctorFeedback=u.get("doctorFeedback"),
            createdAt=created_at
        ))

    created_at = doc.get("createdAt")
    if isinstance(created_at, str):
        try:
            created_at = datetime.fromisoformat(created_at)
        except Exception:
            created_at = datetime.now(timezone.utc)
    elif not isinstance(created_at, datetime):
        created_at = datetime.now(timezone.utc)

    updated_at = doc.get("updatedAt")
    if isinstance(updated_at, str):
        try:
            updated_at = datetime.fromisoformat(updated_at)
        except Exception:
            updated_at = datetime.now(timezone.utc)
    elif not isinstance(updated_at, datetime):
        updated_at = datetime.now(timezone.utc)

    ready_at = doc.get("readyAt")
    if isinstance(ready_at, str):
        try:
            ready_at = datetime.fromisoformat(ready_at)
        except Exception:
            ready_at = None

    surgery_completed_at = doc.get("surgeryCompletedAt")
    if isinstance(surgery_completed_at, str):
        try:
            surgery_completed_at = datetime.fromisoformat(surgery_completed_at)
        except Exception:
            surgery_completed_at = None

    return SurgeryCareResponse(
        id=str(doc["_id"]),
        patientId=str(doc.get("patientId")),
        doctorId=str(doc.get("doctorId")),
        appointmentId=str(doc.get("appointmentId")),
        patientName=doc.get("patientName", "Patient"),
        patientEmail=doc.get("patientEmail", ""),
        patientPhone=doc.get("patientPhone"),
        doctorName=doc.get("doctorName", "Doctor"),
        doctorSpecialization=doc.get("doctorSpecialization", "Surgeon"),
        doctorHospital=doc.get("doctorHospital", "Hospital"),
        surgeryName=doc.get("surgeryName", ""),
        surgeryDate=doc.get("surgeryDate", ""),
        phase=SurgeryPhase(doc.get("phase", SurgeryPhase.PRE_SURGERY)),
        readinessStatus=ReadinessStatus.PENDING_REVIEW if doc.get("readinessStatus") in ("PENDING", None) else ReadinessStatus(doc.get("readinessStatus")),
        conditions=conditions,
        doctorInstructions=doc.get("doctorInstructions"),
        readyByDoctorId=doc.get("readyByDoctorId"),
        readyAt=ready_at,
        readinessDoctorNote=doc.get("readinessDoctorNote"),
        surgeryCompletedAt=surgery_completed_at,
        recoveryUpdates=recovery_updates,
        unreadMessagesCount=unread_count,
        createdAt=created_at,
        updatedAt=updated_at
    )


class SurgeryCareService:
    def __init__(self):
        self.care_col_getter = get_surgery_care_collection
        self.app_col_getter = get_appointment_collection
        self.doc_col_getter = get_doctor_collection
        self.user_col_getter = get_user_collection
        self.conv_col_getter = get_conversation_collection

    @property
    def care_col(self):
        return self.care_col_getter()

    @property
    def app_col(self):
        return self.app_col_getter()

    @property
    def doc_col(self):
        return self.doc_col_getter()

    @property
    def user_col(self):
        return self.user_col_getter()

    @property
    def conv_col(self):
        return self.conv_col_getter()

    async def create_surgery_care_plan(self, doctor_id: str, payload: SurgeryCareCreate) -> SurgeryCareResponse:
        """
        Creates a comprehensive Pre-Surgery Verification Care Record.
        Must be linked to an accepted consultation appointment owned by the authenticated doctor.
        """
        # 1. Verify Doctor
        doctor = await self.doc_col.find_one({"_id": doctor_id})
        if not doctor:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Doctor profile not found."
            )

        # Validate scheduled surgery date
        validate_future_date(payload.surgeryDate, label="surgery")

        # 2. Verify Appointment
        app_doc = await self.app_col.find_one({"_id": payload.appointmentId})
        if not app_doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Referenced consultation appointment was not found."
            )

        # Return existing plan if already provisioned for this appointment
        existing_plan = await self.care_col.find_one({"appointmentId": payload.appointmentId})
        if existing_plan:
            return format_surgery_care_doc(existing_plan)

        if str(app_doc.get("doctorId")) != str(doctor_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You can only initiate surgery care for appointments scheduled with yourself."
            )

        patient_id = str(app_doc.get("patientId"))
        patient = await auth_service.find_user_by_id(self.user_col, patient_id)
        patient_name = app_doc.get("patientName") or (patient.get("name") if patient else "Patient")
        patient_email = app_doc.get("patientEmail") or (patient.get("email") if patient else "")
        patient_phone = app_doc.get("patientPhone") or (patient.get("phone") if patient else None)

        # 3. Setup conditions (use doctor provided conditions or sensible surgical template)
        conditions_data = []
        if payload.conditions and len(payload.conditions) > 0:
            for item in payload.conditions:
                conditions_data.append({
                    "conditionId": f"cond-{uuid.uuid4().hex[:10]}",
                    "title": item.title.strip(),
                    "description": item.description.strip() if item.description else None,
                    "status": ConditionStatus.PENDING.value,
                    "is_required": item.is_required,
                    "patientSubmission": None,
                    "doctorNote": None,
                    "confirmedAt": None,
                    "confirmedBy": None
                })
        else:
            for template in DEFAULT_PRE_SURGERY_CONDITIONS:
                conditions_data.append({
                    "conditionId": f"cond-{uuid.uuid4().hex[:10]}",
                    "title": template["title"],
                    "description": template["description"],
                    "status": ConditionStatus.PENDING.value,
                    "is_required": template["is_required"],
                    "patientSubmission": None,
                    "doctorNote": None,
                    "confirmedAt": None,
                    "confirmedBy": None
                })

        now = datetime.now(timezone.utc)
        care_id = f"care-{uuid.uuid4().hex[:12]}"

        care_doc = {
            "_id": care_id,
            "patientId": patient_id,
            "doctorId": str(doctor_id),
            "appointmentId": payload.appointmentId,
            "patientName": patient_name,
            "patientEmail": patient_email,
            "patientPhone": patient_phone,
            "doctorName": doctor.get("name", "Doctor"),
            "doctorSpecialization": doctor.get("specialization", "Surgeon"),
            "doctorHospital": doctor.get("hospital", "HealthSync Center"),
            "surgeryName": payload.surgeryName.strip(),
            "surgeryDate": payload.surgeryDate,
            "phase": SurgeryPhase.PRE_SURGERY.value,
            "readinessStatus": ReadinessStatus.PENDING_REVIEW.value,
            "conditions": conditions_data,
            "doctorInstructions": payload.doctorInstructions.strip() if payload.doctorInstructions else None,
            "readyByDoctorId": None,
            "readyAt": None,
            "readinessDoctorNote": None,
            "surgeryCompletedAt": None,
            "recoveryUpdates": [],
            "createdAt": now,
            "updatedAt": now
        }

        await self.care_col.insert_one(care_doc)

        # Ensure linked private conversation exists
        await self._ensure_conversation_exists(care_id, patient_id, str(doctor_id), care_doc)

        logger.info(f"✅ Created Surgery Care plan '{care_id}' for patient '{patient_name}' by Dr. '{doctor.get('name')}'.")
        return format_surgery_care_doc(care_doc)

    async def _ensure_conversation_exists(self, care_id: str, patient_id: str, doctor_id: str, care_doc: Dict[str, Any]):
        """Creates or links the 1-on-1 private conversation between patient and assigned doctor."""
        conv = await self.conv_col.find_one({"surgeryCareId": care_id})
        if not conv:
            now = datetime.now(timezone.utc)
            conv_doc = {
                "_id": f"conv-{uuid.uuid4().hex[:12]}",
                "patientId": patient_id,
                "doctorId": doctor_id,
                "surgeryCareId": care_id,
                "surgeryName": care_doc.get("surgeryName", "Surgery Care"),
                "patientName": care_doc.get("patientName", "Patient"),
                "patientEmail": care_doc.get("patientEmail", ""),
                "doctorName": care_doc.get("doctorName", "Doctor"),
                "doctorSpecialization": care_doc.get("doctorSpecialization", ""),
                "doctorHospital": care_doc.get("doctorHospital", ""),
                "lastMessage": None,
                "createdAt": now,
                "updatedAt": now
            }
            await self.conv_col.insert_one(conv_doc)

    async def get_surgery_care_by_id(self, user_id: str, role: str, care_id: str) -> SurgeryCareResponse:
        """
        Retrieves a Surgery Care record with strict patient/doctor ownership verification.
        """
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Surgery care record not found."
            )

        if role == "patient" and str(doc.get("patientId")) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to view another patient's surgical care record."
            )

        if role == "doctor" and str(doc.get("doctorId")) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to view another physician's surgical care record."
            )

        # Count unread messages
        unread = await self._get_unread_message_count(care_id, user_id, role)
        return format_surgery_care_doc(doc, unread_count=unread)

    async def list_patient_surgery_care(self, patient_id: str) -> List[SurgeryCareResponse]:
        """Lists all surgical care plans for the authenticated patient, auto-syncing any booked surgery appointments."""
        try:
            surg_appts = await self.app_col.find({
                "$or": [{"patientId": str(patient_id)}, {"patient_id": str(patient_id)}],
                "status": {"$in": ["PENDING", "ACCEPTED", "CONFIRMED", "Pending", "Accepted", "pending", "accepted"]}
            }).to_list(100)
            for appt in surg_appts:
                reason_str = str(appt.get("reason", "")).lower()
                if "surgery" in reason_str or "procedure" in reason_str or "[surgery" in reason_str:
                    appt_id = str(appt["_id"])
                    existing = await self.care_col.find_one({"appointmentId": appt_id})
                    if not existing:
                        surgery_name = "Scheduled Surgical Procedure"
                        raw_reason = appt.get("reason", "")
                        if "[SURGERY:" in raw_reason:
                            parts = raw_reason.split("[SURGERY:", 1)[1].split("]", 1)
                            if parts[0].strip():
                                surgery_name = parts[0].strip()
                        elif "surgery" in raw_reason.lower():
                            surgery_name = raw_reason.split("\n")[0][:60].strip()
                        doc_id = str(appt.get("doctorId") or appt.get("doctor_id", ""))
                        if doc_id:
                            await self.create_surgery_care_plan(
                                doctor_id=doc_id,
                                payload=SurgeryCareCreate(
                                    appointmentId=appt_id,
                                    surgeryName=surgery_name,
                                    surgeryDate=appt.get("appointmentDate") or appt.get("date") or datetime.now().strftime("%Y-%m-%d"),
                                    doctorInstructions="Pre-surgery verification checklist activated upon appointment booking. Please complete required diagnostic tests and reports."
                                )
                            )
        except Exception as e:
            logger.warning(f"Auto-sync surgery care for patient {patient_id}: {e}")

        cursor = self.care_col.find({"patientId": str(patient_id)}).sort("createdAt", -1)
        docs = await cursor.to_list()
        results = []
        for d in docs:
            unread = await self._get_unread_message_count(str(d["_id"]), patient_id, "patient")
            results.append(format_surgery_care_doc(d, unread_count=unread))
        return results

    async def list_doctor_surgery_care(self, doctor_id: str, phase: Optional[str] = None) -> List[SurgeryCareResponse]:
        """Lists all surgical care plans for the authenticated doctor, optionally filtered by phase."""
        try:
            surg_appts = await self.app_col.find({
                "$or": [{"doctorId": str(doctor_id)}, {"doctor_id": str(doctor_id)}],
                "status": {"$in": ["PENDING", "ACCEPTED", "CONFIRMED", "Pending", "Accepted", "pending", "accepted"]}
            }).to_list(100)
            for appt in surg_appts:
                reason_str = str(appt.get("reason", "")).lower()
                if "surgery" in reason_str or "procedure" in reason_str or "[surgery" in reason_str:
                    appt_id = str(appt["_id"])
                    existing = await self.care_col.find_one({"appointmentId": appt_id})
                    if not existing:
                        surgery_name = "Scheduled Surgical Procedure"
                        raw_reason = appt.get("reason", "")
                        if "[SURGERY:" in raw_reason:
                            parts = raw_reason.split("[SURGERY:", 1)[1].split("]", 1)
                            if parts[0].strip():
                                surgery_name = parts[0].strip()
                        elif "surgery" in raw_reason.lower():
                            surgery_name = raw_reason.split("\n")[0][:60].strip()
                        await self.create_surgery_care_plan(
                            doctor_id=str(doctor_id),
                            payload=SurgeryCareCreate(
                                appointmentId=appt_id,
                                surgeryName=surgery_name,
                                surgeryDate=appt.get("appointmentDate") or appt.get("date") or datetime.now().strftime("%Y-%m-%d"),
                                doctorInstructions="Pre-surgery verification checklist activated upon appointment booking. Please complete required diagnostic tests and reports."
                            )
                        )
        except Exception as e:
            logger.warning(f"Auto-sync surgery care for doctor {doctor_id}: {e}")

        filter_q: Dict[str, Any] = {"doctorId": str(doctor_id)}
        if phase:
            filter_q["phase"] = phase

        cursor = self.care_col.find(filter_q).sort("createdAt", -1)
        docs = await cursor.to_list()
        results = []
        for d in docs:
            unread = await self._get_unread_message_count(str(d["_id"]), doctor_id, "doctor")
            results.append(format_surgery_care_doc(d, unread_count=unread))
        return results

    async def doctor_add_condition(self, doctor_id: str, care_id: str, condition_in: SurgeryConditionCreate) -> SurgeryCareResponse:
        """Allows the doctor to dynamically add a custom pre-surgery condition for this procedure."""
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        if str(doc.get("doctorId")) != str(doctor_id):
            raise HTTPException(status_code=403, detail="Only the assigned physician can add surgical conditions.")

        new_cond = {
            "conditionId": f"cond-{uuid.uuid4().hex[:10]}",
            "title": condition_in.title.strip(),
            "description": condition_in.description.strip() if condition_in.description else None,
            "status": ConditionStatus.PENDING.value,
            "is_required": condition_in.is_required,
            "patientSubmission": None,
            "doctorNote": None,
            "confirmedAt": None,
            "confirmedBy": None
        }

        conditions = doc.get("conditions", [])
        conditions.append(new_cond)
        now = datetime.now(timezone.utc)

        await self.care_col.update_one(
            {"_id": care_id},
            {"$set": {"conditions": conditions, "updatedAt": now}}
        )
        doc["conditions"] = conditions
        doc["updatedAt"] = now
        return format_surgery_care_doc(doc)

    async def doctor_update_condition(
        self,
        doctor_id: str,
        care_id: str,
        condition_id: str,
        updates: SurgeryConditionUpdate
    ) -> SurgeryCareResponse:
        """
        Allows the doctor to review, annotate, or individually confirm a pre-surgery condition.
        Strict doctor-only capability.
        """
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        if str(doc.get("doctorId")) != str(doctor_id):
            raise HTTPException(status_code=403, detail="Only the assigned physician can update surgical conditions.")

        conditions = doc.get("conditions", [])
        matched = False
        now = datetime.now(timezone.utc)

        for c in conditions:
            if c.get("conditionId") == condition_id:
                matched = True
                if updates.title is not None:
                    c["title"] = updates.title.strip()
                if updates.description is not None:
                    c["description"] = updates.description.strip()
                if updates.is_required is not None:
                    c["is_required"] = updates.is_required
                if updates.doctorNote is not None:
                    c["doctorNote"] = updates.doctorNote.strip()
                if updates.status is not None:
                    c["status"] = updates.status.value
                    if updates.status == ConditionStatus.CONFIRMED:
                        c["confirmedAt"] = now
                        c["confirmedBy"] = str(doctor_id)
                break

        if not matched:
            raise HTTPException(status_code=404, detail=f"Condition '{condition_id}' not found in this care plan.")

        # Recalculate auto-readiness indicator (Workflow guidance only)
        # Note: Final ready decision is still explicitly made by doctor
        all_required_confirmed = all(
            c.get("status") in [ConditionStatus.CONFIRMED.value, ConditionStatus.NOT_APPLICABLE.value]
            for c in conditions if c.get("is_required", True)
        )
        any_needs_attention = any(
            c.get("status") == ConditionStatus.NEEDS_ATTENTION.value
            for c in conditions
        )

        update_fields: Dict[str, Any] = {
            "conditions": conditions,
            "updatedAt": now
        }

        if any_needs_attention and doc.get("readinessStatus") == ReadinessStatus.READY_FOR_SURGERY.value:
            update_fields["readinessStatus"] = ReadinessStatus.NEEDS_ATTENTION.value

        await self.care_col.update_one({"_id": care_id}, {"$set": update_fields})
        doc.update(update_fields)

        # Milestone 10: Notify patient
        try:
            from app.services.notification_service import notification_service
            p_id = str(doc.get("patientId", ""))
            doc_name = doc.get("doctorName", "Doctor")
            if p_id:
                if updates.status == ConditionStatus.CONFIRMED:
                    await notification_service.create_notification(
                        recipient_id=p_id,
                        recipient_role="patient",
                        type="PRE_SURGERY_REVIEW_COMPLETED",
                        title="Pre-Surgery Condition Confirmed",
                        message=f"Dr. {doc_name} reviewed and confirmed your pre-surgery check.",
                        related_id=care_id,
                        link="/surgery-care"
                    )
                elif updates.status == ConditionStatus.NEEDS_ATTENTION:
                    await notification_service.create_notification(
                        recipient_id=p_id,
                        recipient_role="patient",
                        type="PRE_SURGERY_NEEDS_ATTENTION",
                        title="Pre-Surgery Condition Needs Attention",
                        message=f"Dr. {doc_name} marked a pre-surgery condition as requiring attention.",
                        related_id=care_id,
                        link="/surgery-care"
                    )
        except Exception as e:
            logger.warning(f"Notice notifying patient of condition update: {e}")

        return format_surgery_care_doc(doc)

    async def doctor_remove_condition(self, doctor_id: str, care_id: str, condition_id: str) -> SurgeryCareResponse:
        """Removes a pre-surgery condition if unnecessary for this specific surgery."""
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        if str(doc.get("doctorId")) != str(doctor_id):
            raise HTTPException(status_code=403, detail="Only the assigned physician can remove surgical conditions.")

        conditions = [c for c in doc.get("conditions", []) if c.get("conditionId") != condition_id]
        now = datetime.now(timezone.utc)

        await self.care_col.update_one(
            {"_id": care_id},
            {"$set": {"conditions": conditions, "updatedAt": now}}
        )
        doc["conditions"] = conditions
        doc["updatedAt"] = now
        return format_surgery_care_doc(doc)

    async def patient_submit_condition(
        self,
        patient_id: str,
        care_id: str,
        condition_id: str,
        payload: PatientSubmitConditionRequest
    ) -> SurgeryCareResponse:
        """
        Allows the patient to upload reports, tests, and confirmation notes for a condition.
        Updates status to SUBMITTED. Patient CANNOT mark condition as CONFIRMED.
        """
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        if str(doc.get("patientId")) != str(patient_id):
            raise HTTPException(status_code=403, detail="You are not authorized to submit information for this surgery.")

        conditions = doc.get("conditions", [])
        matched = False
        now = datetime.now(timezone.utc)

        for c in conditions:
            if c.get("conditionId") == condition_id:
                matched = True
                files_data = [f.model_dump() for f in payload.files]
                c["patientSubmission"] = {
                    "note": payload.note.strip() if payload.note else None,
                    "submittedAt": now,
                    "files": files_data
                }
                c["status"] = ConditionStatus.SUBMITTED.value
                break

        if not matched:
            raise HTTPException(status_code=404, detail="Condition not found.")

        await self.care_col.update_one(
            {"_id": care_id},
            {"$set": {"conditions": conditions, "updatedAt": now}}
        )
        doc["conditions"] = conditions
        doc["updatedAt"] = now

        # Milestone 10: Notify doctor of patient submission
        try:
            from app.services.notification_service import notification_service
            d_id = str(doc.get("doctorId", ""))
            p_name = doc.get("patientName", "Patient")
            if d_id:
                await notification_service.create_notification(
                    recipient_id=d_id,
                    recipient_role="doctor",
                    type="PATIENT_SUBMITTED_PRE_SURGERY",
                    title="Pre-Surgery Checklist Submission",
                    message=f"{p_name} submitted diagnostic info/reports for pre-surgery review.",
                    related_id=care_id,
                    link="/surgery-care"
                )
        except Exception as e:
            logger.warning(f"Notice notifying doctor of condition submission: {e}")

        return format_surgery_care_doc(doc)

    async def doctor_decide_readiness(
        self,
        doctor_id: str,
        care_id: str,
        payload: DoctorReadinessDecisionRequest
    ) -> SurgeryCareResponse:
        """
        Explicit physician action confirming patient readiness for surgery.
        Workflow confirmation by authenticated attending surgeon, NOT automated AI decision.
        """
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        if str(doc.get("doctorId")) != str(doctor_id):
            raise HTTPException(status_code=403, detail="Only the assigned physician can confirm surgical readiness.")

        now = datetime.now(timezone.utc)
        update_fields: Dict[str, Any] = {
            "readinessStatus": payload.decision.value,
            "readinessDoctorNote": payload.doctorNote.strip(),
            "updatedAt": now
        }

        if payload.decision == ReadinessStatus.READY_FOR_SURGERY:
            update_fields["readyByDoctorId"] = str(doctor_id)
            update_fields["readyAt"] = now
            logger.info(f"🩺 [Surgical Readiness] Dr. '{doctor_id}' marked care plan '{care_id}' as READY FOR SURGERY.")
        else:
            update_fields["readyByDoctorId"] = None
            update_fields["readyAt"] = None
            logger.info(f"⚠️ [Surgical Readiness] Dr. '{doctor_id}' marked care plan '{care_id}' as {payload.decision.value}.")

        await self.care_col.update_one({"_id": care_id}, {"$set": update_fields})
        doc.update(update_fields)

        # Milestone 10: Notify patient of readiness decision
        try:
            from app.services.notification_service import notification_service
            p_id = str(doc.get("patientId", ""))
            doc_name = doc.get("doctorName", "Doctor")
            surg_name = doc.get("surgeryName", "your surgery")
            if p_id:
                if payload.decision == ReadinessStatus.READY_FOR_SURGERY:
                    await notification_service.create_notification(
                        recipient_id=p_id,
                        recipient_role="patient",
                        type="SURGERY_MARKED_READY",
                        title="Cleared for Surgery",
                        message=f"Dr. {doc_name} cleared you as READY FOR SURGERY for {surg_name}.",
                        related_id=care_id,
                        link="/surgery-care"
                    )
                else:
                    await notification_service.create_notification(
                        recipient_id=p_id,
                        recipient_role="patient",
                        type="PRE_SURGERY_NEEDS_ATTENTION",
                        title="Surgery Review Update",
                        message=f"Dr. {doc_name} noted additional review is needed before surgery for {surg_name}.",
                        related_id=care_id,
                        link="/surgery-care"
                    )
        except Exception as e:
            logger.warning(f"Notice notifying patient of readiness: {e}")

        return format_surgery_care_doc(doc)

    async def doctor_transition_phase(
        self,
        doctor_id: str,
        care_id: str,
        target_phase: SurgeryPhase,
        note: Optional[str] = None
    ) -> SurgeryCareResponse:
        """
        Transitions the care plan from PRE_SURGERY to POST_SURGERY upon surgical completion.
        """
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        if str(doc.get("doctorId")) != str(doctor_id):
            raise HTTPException(status_code=403, detail="Only the assigned physician can transition care phases.")

        now = datetime.now(timezone.utc)
        update_fields: Dict[str, Any] = {
            "phase": target_phase.value,
            "updatedAt": now
        }

        if target_phase in [SurgeryPhase.SURGERY_COMPLETED, SurgeryPhase.POST_SURGERY]:
            update_fields["phase"] = SurgeryPhase.POST_SURGERY.value
            update_fields["surgeryCompletedAt"] = now

        await self.care_col.update_one({"_id": care_id}, {"$set": update_fields})
        doc.update(update_fields)

        # Notify chat conversation of phase transition
        await self._post_system_chat_message(
            care_id,
            f"🏥 **Surgery Completed & Post-Operative Care Phase Activated**\n"
            f"The surgical procedure has concluded. Welcome to your post-operative recovery monitoring workspace. "
            f"Please log your daily recovery updates, wound photos/videos, or symptoms here for your attending physician's review."
        )

        # Milestone 10: Notify patient of post-op phase activation
        try:
            from app.services.notification_service import notification_service
            p_id = str(doc.get("patientId", ""))
            surg_name = doc.get("surgeryName", "Surgery")
            if p_id:
                await notification_service.create_notification(
                    recipient_id=p_id,
                    recipient_role="patient",
                    type="SURGERY_STATUS_CHANGED",
                    title="Post-Surgery Monitoring Activated",
                    message=f"Your care for {surg_name} has moved to Post-Operative Monitoring. You can now log recovery updates and photos.",
                    related_id=care_id,
                    link="/surgery-care"
                )
        except Exception as e:
            logger.warning(f"Notice notifying patient of phase transition: {e}")

        return format_surgery_care_doc(doc)

    async def patient_add_recovery_update(
        self,
        patient_id: str,
        care_id: str,
        payload: PostSurgeryRecoveryUpdateRequest
    ) -> SurgeryCareResponse:
        """
        Records a post-surgery recovery check-in with symptoms, pain score, and optional photos/videos.
        """
        doc = await self.care_col.find_one({"_id": care_id})
        if not doc:
            raise HTTPException(status_code=404, detail="Surgery care record not found.")

        if str(doc.get("patientId")) != str(patient_id):
            raise HTTPException(status_code=403, detail="You can only add recovery updates to your own care plan.")

        if doc.get("phase") != SurgeryPhase.POST_SURGERY.value:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Post-surgery recovery updates can only be submitted once the post-operative phase is active."
            )

        now = datetime.now(timezone.utc)
        update_id = f"upd-{uuid.uuid4().hex[:10]}"
        files_data = [f.model_dump() for f in payload.files]

        update_entry = {
            "updateId": update_id,
            "feeling": payload.feeling.strip(),
            "problems": payload.problems.strip() if payload.problems else None,
            "painScore": payload.painScore,
            "temperature": payload.temperature,
            "files": files_data,
            "doctorFeedback": None,
            "createdAt": now
        }

        updates = doc.get("recoveryUpdates", [])
        updates.append(update_entry)

        await self.care_col.update_one(
            {"_id": care_id},
            {"$set": {"recoveryUpdates": updates, "updatedAt": now}}
        )
        doc["recoveryUpdates"] = updates
        doc["updatedAt"] = now

        # Add an alert message in the private conversation for the doctor to review
        pain_str = f"Pain Score: {payload.painScore}/10. " if payload.painScore is not None else ""
        temp_str = f"Temp: {payload.temperature}°F. " if payload.temperature is not None else ""
        files_str = f"Attached {len(payload.files)} media file(s)." if payload.files else ""
        summary_msg = (
            f"📋 **Patient Recovery Check-In**\n"
            f"- Status: \"{payload.feeling.strip()}\"\n"
            f"- Problems/Symptoms: {payload.problems.strip() if payload.problems else 'None reported'}\n"
            f"- {pain_str}{temp_str}{files_str}"
        )
        await self._post_system_chat_message(care_id, summary_msg, sender_role="patient", sender_id=patient_id)

        # Milestone 10: Notify doctor of recovery update / photos
        try:
            from app.services.notification_service import notification_service
            d_id = str(doc.get("doctorId", ""))
            p_name = doc.get("patientName", "Patient")
            if d_id:
                if payload.files and len(payload.files) > 0:
                    await notification_service.create_notification(
                        recipient_id=d_id,
                        recipient_role="doctor",
                        type="PATIENT_UPLOADED_PHOTO",
                        title="Post-Surgery Wound Media Uploaded",
                        message=f"{p_name} uploaded post-operative wound photos/videos for clinical review.",
                        related_id=care_id,
                        link="/surgery-care"
                    )
                await notification_service.create_notification(
                    recipient_id=d_id,
                    recipient_role="doctor",
                    type="PATIENT_SENT_RECOVERY_UPDATE",
                    title="Patient Recovery Update",
                    message=f"{p_name} submitted a daily post-surgery recovery check-in.",
                    related_id=care_id,
                    link="/surgery-care"
                )
        except Exception as e:
            logger.warning(f"Notice notifying doctor of recovery update: {e}")

        return format_surgery_care_doc(doc)

    async def get_doctor_surgery_stats(self, doctor_id: str) -> SurgeryCareStatsResponse:
        """Calculates live KPI metrics for the Doctor Portal dashboard."""
        all_cases = await self.care_col.find({"doctorId": str(doctor_id)}).to_list()
        
        pre_surgery_reviews = sum(
            1 for c in all_cases 
            if c.get("phase") == SurgeryPhase.PRE_SURGERY.value 
            and c.get("readinessStatus") != ReadinessStatus.READY_FOR_SURGERY.value
        )
        post_surgery_patients = sum(
            1 for c in all_cases 
            if c.get("phase") == SurgeryPhase.POST_SURGERY.value
        )
        
        # Calculate unread messages across all active patient conversations
        convs = await self.conv_col.find({"doctorId": str(doctor_id)}).to_list()
        from app.database import get_message_collection
        msg_col = get_message_collection()
        unread_count = 0
        for conv in convs:
            conv_id = str(conv["_id"])
            unread = await msg_col.count_documents({
                "conversationId": conv_id,
                "senderRole": "patient",
                "readAt": None
            })
            unread_count += unread

        return SurgeryCareStatsResponse(
            pre_surgery_reviews=pre_surgery_reviews,
            post_surgery_patients=post_surgery_patients,
            unread_messages=unread_count,
            total_surgery_cases=len(all_cases)
        )

    async def _get_unread_message_count(self, care_id: str, user_id: str, role: str) -> int:
        """Helper to count unread messages for a specific care plan."""
        conv = await self.conv_col.find_one({"surgeryCareId": care_id})
        if not conv:
            return 0
        from app.database import get_message_collection
        msg_col = get_message_collection()
        other_role = "doctor" if role == "patient" else "patient"
        return await msg_col.count_documents({
            "conversationId": str(conv["_id"]),
            "senderRole": other_role,
            "readAt": None
        })

    async def _post_system_chat_message(self, care_id: str, message_text: str, sender_role: str = "doctor", sender_id: Optional[str] = None):
        """Helper to record milestone updates into the private 1-on-1 chat history."""
        conv = await self.conv_col.find_one({"surgeryCareId": care_id})
        if not conv:
            return
        from app.database import get_message_collection
        msg_col = get_message_collection()
        now = datetime.now(timezone.utc)
        msg_id = f"msg-{uuid.uuid4().hex[:12]}"
        msg_doc = {
            "_id": msg_id,
            "conversationId": str(conv["_id"]),
            "senderId": sender_id or str(conv.get("doctorId")),
            "senderRole": sender_role,
            "senderName": conv.get("doctorName") if sender_role == "doctor" else conv.get("patientName"),
            "message": message_text,
            "attachments": [],
            "createdAt": now,
            "readAt": None
        }
        await msg_col.insert_one(msg_doc)
        await self.conv_col.update_one(
            {"_id": conv["_id"]},
            {
                "$set": {
                    "lastMessage": {
                        "message": message_text[:100],
                        "senderRole": sender_role,
                        "createdAt": now
                    },
                    "updatedAt": now
                }
            }
        )

surgery_care_service = SurgeryCareService()
