import logging
import uuid
from datetime import datetime, timezone, date as date_cls
from typing import List, Optional, Dict, Any
from fastapi import HTTPException, status

logger = logging.getLogger("healthsync.appointments")
from app.database import get_appointment_collection, get_user_collection, get_doctor_collection
from app.services.doctor_service import doctor_service
from app.services.hospital_service import hospital_service
from app.services.auth_service import auth_service
from app.utils.date_validation import validate_future_date
from app.schemas.appointment import (
    AppointmentCreate,
    AppointmentUpdate,
    AppointmentResponse,
    AppointmentRejectRequest,
    AppointmentStatsResponse
)

class AppointmentService:
    def _doc_to_response(self, d: Dict[str, Any], doc_obj: Any = None, hosp_obj: Any = None) -> AppointmentResponse:
        appt_id = str(d.get("_id"))
        p_id = str(d.get("patientId") or d.get("patient_id", ""))
        d_id = str(d.get("doctorId") or d.get("doctor_id", ""))
        h_id = str(d.get("hospitalId") or d.get("hospital_id", "")) if (d.get("hospitalId") or d.get("hospital_id")) else None

        appt_date = str(d.get("appointmentDate") or d.get("date", ""))
        appt_time = str(d.get("appointmentTime") or d.get("time", ""))
        status_val = str(d.get("status", "PENDING")).upper()
        if status_val == "CONFIRMED":
            status_val = "ACCEPTED"

        created_at = d.get("createdAt") or d.get("created_at") or datetime.now(timezone.utc)
        updated_at = d.get("updatedAt") or d.get("updated_at")

        doc_resp = d.get("doctorResponse") or d.get("doctor_response")

        return AppointmentResponse(
            id=appt_id,
            patient_id=p_id,
            patientId=p_id,
            patient_name=d.get("patientName") or d.get("patient_name"),
            patientName=d.get("patientName") or d.get("patient_name"),
            patient_email=d.get("patientEmail") or d.get("patient_email"),
            patientEmail=d.get("patientEmail") or d.get("patient_email"),
            patient_phone=d.get("patientPhone") or d.get("patient_phone"),
            patientPhone=d.get("patientPhone") or d.get("patient_phone"),
            doctor_id=d_id,
            doctorId=d_id,
            doctor_name=d.get("doctorName") or d.get("doctor_name") or (doc_obj.name if doc_obj else None),
            doctorName=d.get("doctorName") or d.get("doctor_name") or (doc_obj.name if doc_obj else None),
            doctor_specialization=d.get("doctorSpecialization") or d.get("doctor_specialization") or (doc_obj.specialization if doc_obj else None),
            doctorSpecialization=d.get("doctorSpecialization") or d.get("doctor_specialization") or (doc_obj.specialization if doc_obj else None),
            hospital=d.get("hospital") or d.get("hospital_name") or (doc_obj.hospital if doc_obj else None),
            hospital_name=d.get("hospital") or d.get("hospital_name") or (doc_obj.hospital if doc_obj else None),
            hospital_id=h_id,
            hospitalId=h_id,
            date=appt_date,
            appointmentDate=appt_date,
            time=appt_time,
            appointmentTime=appt_time,
            reason=d.get("reason", ""),
            status=status_val,
            doctor_response=doc_resp,
            doctorResponse=doc_resp,
            created_at=created_at,
            createdAt=created_at,
            updated_at=updated_at,
            updatedAt=updated_at,
            doctor=doc_obj,
            hospital_obj=hosp_obj
        )

    async def create_appointment(self, user_id: str, booking: AppointmentCreate) -> AppointmentResponse:
        col = get_appointment_collection()
        user_col = get_user_collection()
        doc_col = get_doctor_collection()

        # 1. Fetch authenticated patient details (supports both string _id and ObjectId)
        patient = await auth_service.find_user_by_id(user_col, user_id)
        patient_name = (patient.get("name") or patient.get("full_name") or "Patient") if patient else "Patient"
        patient_email = patient.get("email", "") if patient else ""
        patient_phone = patient.get("phone", "") if patient else ""

        # 2. Verify Doctor exists, is active, and is a doctor
        doctor = await doc_col.find_one({"_id": booking.doctor_id})
        if not doctor:
            # Fallback check doctor_service
            try:
                doctor_obj = await doctor_service.get_doctor_by_id(booking.doctor_id)
                if doctor_obj:
                    doctor = {
                        "_id": doctor_obj.id,
                        "name": doctor_obj.name,
                        "specialization": doctor_obj.specialization,
                        "hospital": doctor_obj.hospital,
                        "status": "active",
                        "role": "doctor"
                    }
            except Exception:
                doctor = None

        if not doctor:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Doctor not found."
            )

        if doctor.get("status") and doctor.get("status") != "active":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="This doctor is currently unavailable for appointments."
            )

        # 3. Strictly validate Date (format, real calendar date, not past, within 1 year, and time slot if today)
        validate_future_date(booking.date, label="appointment", time_str=booking.time)

        # 4. Check double booking conflict on already booked or pending requests
        conflict = await col.find_one({
            "$or": [{"doctor_id": booking.doctor_id}, {"doctorId": booking.doctor_id}],
            "$and": [
                {"$or": [{"date": booking.date}, {"appointmentDate": booking.date}]},
                {"$or": [{"time": booking.time}, {"appointmentTime": booking.time}]},
                {"$or": [
                    {"status": {"$in": ["ACCEPTED", "Confirmed", "accepted", "confirmed"]}},
                    {"patient_id": user_id, "status": {"$in": ["PENDING", "Pending", "pending"]}}
                ]}
            ]
        })

        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This time slot is already booked or requested. Please select an alternative time."
            )

        # 5. Insert new appointment with initial status PENDING
        now = datetime.now(timezone.utc)
        appt_id = str(uuid.uuid4())
        doctor_name = doctor.get("name", "Doctor")
        specialty = doctor.get("specialization", "General Medicine")
        hospital_name = doctor.get("hospital") or doctor.get("hospital_name") or "HealthSync Partner Clinic"
        hospital_id = booking.hospital_id or doctor.get("hospital_id")

        record = {
            "_id": appt_id,
            "patientId": user_id,
            "patient_id": user_id,
            "patientName": patient_name,
            "patient_name": patient_name,
            "patientEmail": patient_email,
            "patient_email": patient_email,
            "patientPhone": patient_phone,
            "patient_phone": patient_phone,
            "doctorId": booking.doctor_id,
            "doctor_id": booking.doctor_id,
            "doctorName": doctor_name,
            "doctor_name": doctor_name,
            "doctorSpecialization": specialty,
            "doctor_specialization": specialty,
            "hospital": hospital_name,
            "hospital_name": hospital_name,
            "hospitalId": hospital_id,
            "hospital_id": hospital_id,
            "appointmentDate": booking.date,
            "date": booking.date,
            "appointmentTime": booking.time,
            "time": booking.time,
            "reason": booking.reason.strip(),
            "status": "PENDING",
            "doctorResponse": None,
            "doctor_response": None,
            "createdAt": now,
            "created_at": now,
            "updatedAt": now,
            "updated_at": now
        }

        await col.insert_one(record)

        # Auto-provision surgery care plan immediately upon booking if it is a surgical procedure
        reason_str = str(booking.reason).lower()
        if "surgery" in reason_str or "procedure" in reason_str or "[surgery" in reason_str:
            try:
                from app.services.surgery_care_service import surgery_care_service
                from app.schemas.surgery_care import SurgeryCareCreate
                surgery_name = "Scheduled Surgical Procedure"
                raw_reason = booking.reason
                if "[SURGERY:" in raw_reason:
                    parts = raw_reason.split("[SURGERY:", 1)[1].split("]", 1)
                    if parts[0].strip():
                        surgery_name = parts[0].strip()
                elif "surgery" in raw_reason.lower():
                    surgery_name = raw_reason.split("\n")[0][:60].strip()

                await surgery_care_service.create_surgery_care_plan(
                    doctor_id=booking.doctor_id,
                    payload=SurgeryCareCreate(
                        appointmentId=appt_id,
                        surgeryName=surgery_name,
                        surgeryDate=booking.date or datetime.now().strftime("%Y-%m-%d"),
                        doctorInstructions="Pre-surgery verification checklist activated upon appointment booking. Please complete required diagnostic tests and reports."
                    )
                )
                logger.info(f"Auto-provisioned surgery care plan upon booking for appointment {appt_id}: {surgery_name}")
            except Exception as e:
                logger.warning(f"Notice auto-creating surgery care plan on booking: {e}")

        # Milestone 10: Create notifications for doctor and patient
        try:
            from app.services.notification_service import notification_service
            await notification_service.create_notification(
                recipient_id=booking.doctor_id,
                recipient_role="doctor",
                type="NEW_APPOINTMENT_REQUEST",
                title="New Appointment Request",
                message=f"New consultation request from {patient_name} for {booking.date} at {booking.time}.",
                related_id=appt_id,
                link="/doctor/appointments"
            )
            await notification_service.create_notification(
                recipient_id=user_id,
                recipient_role="patient",
                type="APPOINTMENT_REQUEST",
                title="Appointment Request Sent",
                message=f"Your consultation request with Dr. {doctor_name} has been submitted and is awaiting confirmation.",
                related_id=appt_id,
                link="/appointments"
            )
        except Exception as e:
            logger.warning(f"Notice creating appointment notifications: {e}")

        return self._doc_to_response(record)

    async def get_patient_appointments(self, user_id: str) -> List[AppointmentResponse]:
        col = get_appointment_collection()
        cursor = col.find({"$or": [{"patient_id": user_id}, {"patientId": user_id}]}).sort("createdAt", -1)
        docs = await cursor.to_list(200)

        results = []
        for d in docs:
            results.append(self._doc_to_response(d))
        return results

    async def cancel_patient_appointment(self, user_id: str, appt_id: str) -> AppointmentResponse:
        col = get_appointment_collection()
        appt = await col.find_one({
            "_id": appt_id,
            "$or": [{"patient_id": user_id}, {"patientId": user_id}]
        })

        if not appt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Appointment not found."
            )

        curr_status = str(appt.get("status", "")).upper()
        if curr_status in ["CANCELLED", "COMPLETED", "REJECTED"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Cannot cancel an appointment that is already {curr_status}."
            )

        now = datetime.now(timezone.utc)
        await col.update_one(
            {"_id": appt_id},
            {"$set": {
                "status": "CANCELLED",
                "updatedAt": now,
                "updated_at": now
            }}
        )

        # Milestone 10: Notify doctor of cancellation
        try:
            from app.services.notification_service import notification_service
            d_id = str(appt.get("doctorId") or appt.get("doctor_id", ""))
            p_name = appt.get("patientName") or appt.get("patient_name") or "Patient"
            a_date = appt.get("appointmentDate") or appt.get("date") or "scheduled date"
            if d_id:
                await notification_service.create_notification(
                    recipient_id=d_id,
                    recipient_role="doctor",
                    type="PATIENT_CANCELLED_APPOINTMENT",
                    title="Appointment Cancelled",
                    message=f"{p_name} has cancelled their appointment scheduled for {a_date}.",
                    related_id=appt_id,
                    link="/doctor/appointments"
                )
        except Exception as e:
            logger.warning(f"Notice notifying doctor of cancellation: {e}")

        updated = await col.find_one({"_id": appt_id})
        return self._doc_to_response(updated)

    async def get_doctor_appointments(self, doctor_id: str, status_filter: Optional[str] = None) -> List[AppointmentResponse]:
        col = get_appointment_collection()
        query: Dict[str, Any] = {"$or": [{"doctor_id": doctor_id}, {"doctorId": doctor_id}]}

        if status_filter:
            status_upper = status_filter.upper()
            if status_upper == "ACCEPTED":
                query["status"] = {"$in": ["ACCEPTED", "Confirmed", "accepted", "confirmed"]}
            elif status_upper == "PENDING":
                query["status"] = {"$in": ["PENDING", "Pending", "pending"]}
            else:
                query["status"] = {"$in": [status_upper, status_filter.capitalize(), status_filter.lower()]}

        cursor = col.find(query).sort("createdAt", -1)
        docs = await cursor.to_list(300)

        results = []
        for d in docs:
            results.append(self._doc_to_response(d))
        return results

    async def doctor_accept_appointment(self, doctor_id: str, appt_id: str) -> AppointmentResponse:
        col = get_appointment_collection()
        appt = await col.find_one({"_id": appt_id})

        if not appt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Appointment not found."
            )

        # Verify appointment belongs to this doctor
        doc_ref = str(appt.get("doctorId") or appt.get("doctor_id", ""))
        if doc_ref != doctor_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to accept this appointment."
            )

        # Verify status is PENDING
        curr_status = str(appt.get("status", "")).upper()
        if curr_status != "PENDING":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Only pending appointments can be accepted. Current status: {curr_status}."
            )

        # Check for double booking conflict: does this doctor already have an ACCEPTED appointment on same date & time?
        appt_date = appt.get("appointmentDate") or appt.get("date")
        appt_time = appt.get("appointmentTime") or appt.get("time")

        conflict = await col.find_one({
            "_id": {"$ne": appt_id},
            "$or": [{"doctor_id": doctor_id}, {"doctorId": doctor_id}],
            "$and": [
                {"$or": [{"date": appt_date}, {"appointmentDate": appt_date}]},
                {"$or": [{"time": appt_time}, {"appointmentTime": appt_time}]},
                {"status": {"$in": ["ACCEPTED", "Confirmed", "accepted", "confirmed"]}}
            ]
        })

        if conflict:
            raise HTTPException(
                status_code=status.HTTP_409_CONFLICT,
                detail="This time slot is no longer available. Doctor already has an accepted appointment at this time."
            )

        now = datetime.now(timezone.utc)
        await col.update_one(
            {"_id": appt_id},
            {"$set": {
                "status": "ACCEPTED",
                "updatedAt": now,
                "updated_at": now
            }}
        )

        # If this is a surgical procedure appointment, automatically initialize the Surgery Care plan
        reason_str = str(appt.get("reason", "")).lower()
        if "surgery" in reason_str or "procedure" in reason_str or "[surgery" in reason_str:
            try:
                from app.services.surgery_care_service import surgery_care_service
                from app.schemas.surgery_care import SurgeryCareCreate
                existing_plan = await surgery_care_service.care_col.find_one({"appointmentId": appt_id})
                if not existing_plan:
                    surgery_name = "Scheduled Surgical Procedure"
                    raw_reason = appt.get("reason", "")
                    if "[SURGERY:" in raw_reason:
                        parts = raw_reason.split("[SURGERY:", 1)[1].split("]", 1)
                        if parts[0].strip():
                            surgery_name = parts[0].strip()
                    elif "surgery" in raw_reason.lower():
                        # Extract first line
                        surgery_name = raw_reason.split("\n")[0][:60].strip()

                    await surgery_care_service.create_surgery_care_plan(
                        doctor_id=doctor_id,
                        payload=SurgeryCareCreate(
                            appointmentId=appt_id,
                            surgeryName=surgery_name,
                            surgeryDate=appt_date or datetime.now().strftime("%Y-%m-%d"),
                            doctorInstructions="Initial pre-surgery clinical verification protocol activated upon doctor acceptance."
                        )
                    )
                    logger.info(f"Auto-provisioned surgery care plan for appointment {appt_id}: {surgery_name}")
            except Exception as e:
                logger.warning(f"Notice auto-creating surgery care plan on accept: {e}")

        # Milestone 10: Notify patient of appointment acceptance
        try:
            from app.services.notification_service import notification_service
            p_id = str(appt.get("patientId") or appt.get("patient_id", ""))
            doc_name = appt.get("doctorName") or appt.get("doctor_name") or "Doctor"
            a_date = appt.get("appointmentDate") or appt.get("date") or ""
            a_time = appt.get("appointmentTime") or appt.get("time") or ""
            if p_id:
                await notification_service.create_notification(
                    recipient_id=p_id,
                    recipient_role="patient",
                    type="APPOINTMENT_ACCEPTED",
                    title="Appointment Accepted & Confirmed",
                    message=f"Dr. {doc_name} accepted your appointment request for {a_date} at {a_time}.",
                    related_id=appt_id,
                    link="/appointments"
                )
        except Exception as e:
            logger.warning(f"Notice notifying patient of acceptance: {e}")

        updated = await col.find_one({"_id": appt_id})
        return self._doc_to_response(updated)

    async def doctor_reject_appointment(self, doctor_id: str, appt_id: str, reason: Optional[str] = None) -> AppointmentResponse:
        col = get_appointment_collection()
        appt = await col.find_one({"_id": appt_id})

        if not appt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Appointment not found."
            )

        doc_ref = str(appt.get("doctorId") or appt.get("doctor_id", ""))
        if doc_ref != doctor_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to reject this appointment."
            )

        curr_status = str(appt.get("status", "")).upper()
        if curr_status != "PENDING":
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail=f"Only pending appointments can be rejected. Current status: {curr_status}."
            )

        rejection_note = (reason or "Unavailable at the requested time.").strip()
        now = datetime.now(timezone.utc)

        await col.update_one(
            {"_id": appt_id},
            {"$set": {
                "status": "REJECTED",
                "doctorResponse": rejection_note,
                "doctor_response": rejection_note,
                "updatedAt": now,
                "updated_at": now
            }}
        )

        # Milestone 10: Notify patient of appointment rejection
        try:
            from app.services.notification_service import notification_service
            p_id = str(appt.get("patientId") or appt.get("patient_id", ""))
            doc_name = appt.get("doctorName") or appt.get("doctor_name") or "Doctor"
            if p_id:
                await notification_service.create_notification(
                    recipient_id=p_id,
                    recipient_role="patient",
                    type="APPOINTMENT_REJECTED",
                    title="Appointment Update",
                    message=f"Dr. {doc_name} was unable to accept your request. Note: {rejection_note}",
                    related_id=appt_id,
                    link="/appointments"
                )
        except Exception as e:
            logger.warning(f"Notice notifying patient of rejection: {e}")

        updated = await col.find_one({"_id": appt_id})
        return self._doc_to_response(updated)

    async def doctor_complete_appointment(self, doctor_id: str, appt_id: str) -> AppointmentResponse:
        col = get_appointment_collection()
        appt = await col.find_one({"_id": appt_id})

        if not appt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Appointment not found."
            )

        doc_ref = str(appt.get("doctorId") or appt.get("doctor_id", ""))
        if doc_ref != doctor_id:
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="You are not authorized to complete this appointment."
            )

        curr_status = str(appt.get("status", "")).upper()
        if curr_status not in ["ACCEPTED", "CONFIRMED"]:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Only accepted appointments can be marked completed."
            )

        now = datetime.now(timezone.utc)
        await col.update_one(
            {"_id": appt_id},
            {"$set": {
                "status": "COMPLETED",
                "updatedAt": now,
                "updated_at": now
            }}
        )

        updated = await col.find_one({"_id": appt_id})
        return self._doc_to_response(updated)

    async def get_doctor_appointment_stats(self, doctor_id: str) -> AppointmentStatsResponse:
        col = get_appointment_collection()
        docs = await col.find({"$or": [{"doctor_id": doctor_id}, {"doctorId": doctor_id}]}).to_list(1000)

        pending = 0
        upcoming = 0
        completed = 0
        rejected = 0
        cancelled = 0

        for d in docs:
            st = str(d.get("status", "")).upper()
            if st in ["PENDING", "PENDING"]:
                pending += 1
            elif st in ["ACCEPTED", "CONFIRMED"]:
                upcoming += 1
            elif st == "COMPLETED":
                completed += 1
            elif st == "REJECTED":
                rejected += 1
            elif st == "CANCELLED":
                cancelled += 1

        return AppointmentStatsResponse(
            pending_requests=pending,
            upcoming_appointments=upcoming,
            completed_appointments=completed,
            rejected_appointments=rejected,
            cancelled_appointments=cancelled,
            total_appointments=len(docs)
        )

    # Legacy / compatibility methods
    async def update_appointment(self, user_id: str, appt_id: str, update_in: AppointmentUpdate) -> AppointmentResponse:
        col = get_appointment_collection()
        appt = await col.find_one({
            "_id": appt_id,
            "$or": [{"patient_id": user_id}, {"patientId": user_id}]
        })
        if not appt:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Appointment not found."
            )

        set_fields: Dict[str, Any] = {}
        if update_in.status:
            set_fields["status"] = update_in.status.upper()
        if update_in.date:
            new_time = update_in.time or appt.get("appointmentTime") or appt.get("time")
            validate_future_date(update_in.date, label="appointment", time_str=new_time)
            set_fields["date"] = update_in.date
            set_fields["appointmentDate"] = update_in.date
        if update_in.time:
            set_fields["time"] = update_in.time
            set_fields["appointmentTime"] = update_in.time
        if update_in.reason:
            set_fields["reason"] = update_in.reason
        if update_in.doctorResponse:
            set_fields["doctorResponse"] = update_in.doctorResponse
            set_fields["doctor_response"] = update_in.doctorResponse

        now = datetime.now(timezone.utc)
        set_fields["updatedAt"] = now
        set_fields["updated_at"] = now

        await col.update_one({"_id": appt_id}, {"$set": set_fields})
        updated = await col.find_one({"_id": appt_id})
        return self._doc_to_response(updated)

    async def cancel_appointment(self, user_id: str, appt_id: str) -> Dict[str, str]:
        await self.cancel_patient_appointment(user_id, appt_id)
        return {"message": "Appointment cancelled successfully."}

appointment_service = AppointmentService()
