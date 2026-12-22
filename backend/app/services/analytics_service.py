import logging
from typing import Dict, Any, List
from app.database import (
    get_appointment_collection,
    get_report_collection,
    get_surgery_care_collection,
    get_conversation_collection,
    get_notification_collection
)
from app.schemas.analytics import (
    PatientAnalyticsResponse,
    DoctorAnalyticsResponse,
    AppointmentStatusBreakdown
)

logger = logging.getLogger("healthsync.analytics")

class AnalyticsService:
    def __init__(self):
        self.app_col = get_appointment_collection
        self.rep_col = get_report_collection
        self.surg_col = get_surgery_care_collection
        self.conv_col = get_conversation_collection
        self.notif_col = get_notification_collection

    async def get_patient_analytics(self, patient_id: str) -> PatientAnalyticsResponse:
        """
        Calculates live dynamic health activity analytics for the authenticated patient from MongoDB.
        No hardcoded or fabricated health scores.
        """
        pid = str(patient_id).strip()
        app_col = self.app_col()
        rep_col = self.rep_col()
        surg_col = self.surg_col()
        notif_col = self.notif_col()

        # 1. Appointments counts
        appts_cursor = app_col.find({"$or": [{"patientId": pid}, {"patient_id": pid}]})
        appts = await appts_cursor.to_list(500)

        total_appts = len(appts)
        pending_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "PENDING")
        accepted_appts = sum(1 for a in appts if str(a.get("status", "")).upper() in ["ACCEPTED", "CONFIRMED"])
        completed_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "COMPLETED")
        cancelled_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "CANCELLED")
        rejected_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "REJECTED")

        # 2. Medical reports
        rep_cursor = rep_col.find({"$or": [{"patientId": pid}, {"patient_id": pid}, {"userId": pid}, {"user_id": pid}]})
        reports = await rep_cursor.to_list(200)
        reports_uploaded = len(reports)
        reports_analyzed = sum(1 for r in reports if r.get("status") in ["analyzed", "completed"] or bool(r.get("analysis")) or bool(r.get("extracted_text")))

        # 3. Surgery Care
        surg_cursor = surg_col.find({"patientId": pid})
        plans = await surg_cursor.to_list(100)
        active_plans = len(plans)

        total_conds = 0
        confirmed_conds = 0
        total_recovery_updates = 0
        has_ready = any(p.get("readinessStatus") in ["READY", "READY_FOR_SURGERY"] for p in plans)

        for p in plans:
            conds = p.get("conditions", [])
            total_conds += len(conds)
            confirmed_conds += sum(1 for c in conds if c.get("status") in ["CONFIRMED", "NOT_APPLICABLE"])
            total_recovery_updates += len(p.get("recoveryUpdates", []))

        pre_surg_completion = round((confirmed_conds / total_conds * 100), 1) if total_conds > 0 else 0.0

        # 4. Unread messages (from doctor to patient)
        conv_cursor = self.conv_col().find({"patientId": pid})
        convs = await conv_cursor.to_list(50)
        unread_msgs = 0
        for c in convs:
            for m in c.get("messages", []):
                if m.get("senderRole") == "doctor" and not m.get("isRead", False):
                    unread_msgs += 1

        # 5. Unread notifications
        unread_notifs = await notif_col.count_documents({
            "$or": [{"recipientId": pid}, {"recipient_id": pid}],
            "isRead": False
        })

        status_breakdown = {
            "pending": pending_appts,
            "accepted": accepted_appts,
            "completed": completed_appts,
            "cancelled": cancelled_appts,
            "rejected": rejected_appts
        }

        return PatientAnalyticsResponse(
            total_appointments=total_appts,
            totalAppointments=total_appts,
            pending_appointments=pending_appts,
            accepted_appointments=accepted_appts,
            completed_appointments=completed_appts,
            cancelled_appointments=cancelled_appts,
            rejected_appointments=rejected_appts,
            reports_uploaded=reports_uploaded,
            reports_analyzed=reports_analyzed,
            totalMedicalReports=reports_analyzed or reports_uploaded,
            active_surgery_plans=active_plans,
            activeSurgeryCareRecords=active_plans,
            pre_surgery_tasks_completion=pre_surg_completion,
            preSurgeryReady=has_ready,
            post_surgery_updates_count=total_recovery_updates,
            unread_doctor_messages=unread_msgs,
            unreadMessages=unread_msgs,
            unread_notifications=unread_notifs,
            unreadNotifications=unread_notifs,
            appointments_by_status=AppointmentStatusBreakdown(
                pending=pending_appts,
                accepted=accepted_appts,
                completed=completed_appts,
                cancelled=cancelled_appts,
                rejected=rejected_appts,
                total=total_appts
            ),
            appointmentsByStatus=status_breakdown
        )

    async def get_doctor_analytics(self, doctor_id: str) -> DoctorAnalyticsResponse:
        """
        Calculates live dynamic clinical activity analytics for the authenticated doctor from MongoDB.
        """
        did = str(doctor_id).strip()
        app_col = self.app_col()
        surg_col = self.surg_col()
        notif_col = self.notif_col()

        # 1. Appointments counts
        appts_cursor = app_col.find({"$or": [{"doctorId": did}, {"doctor_id": did}]})
        appts = await appts_cursor.to_list(500)

        total_appts = len(appts)
        pending_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "PENDING")
        accepted_appts = sum(1 for a in appts if str(a.get("status", "")).upper() in ["ACCEPTED", "CONFIRMED"])
        completed_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "COMPLETED")
        rejected_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "REJECTED")
        cancelled_appts = sum(1 for a in appts if str(a.get("status", "")).upper() == "CANCELLED")

        # 2. Surgery care plans
        surg_cursor = surg_col.find({"doctorId": did})
        plans = await surg_cursor.to_list(200)
        active_plans = len(plans)
        pre_surg_patients = sum(1 for p in plans if p.get("phase") == "PRE_SURGERY")
        post_surg_patients = sum(1 for p in plans if p.get("phase") == "POST_SURGERY")
        needs_attention = sum(1 for p in plans if p.get("readinessStatus") == "NEEDS_ATTENTION")

        # 3. Total unique patients
        patient_ids = set()
        for a in appts:
            p_id = a.get("patientId") or a.get("patient_id")
            if p_id:
                patient_ids.add(str(p_id))
        for p in plans:
            p_id = p.get("patientId")
            if p_id:
                patient_ids.add(str(p_id))
        total_unique_patients = len(patient_ids)

        # 4. Unread messages (from patient to doctor)
        conv_cursor = self.conv_col().find({"doctorId": did})
        convs = await conv_cursor.to_list(50)
        unread_msgs = 0
        for c in convs:
            for m in c.get("messages", []):
                if m.get("senderRole") == "patient" and not m.get("isRead", False):
                    unread_msgs += 1

        # 5. Notifications
        unread_notifs = await notif_col.count_documents({
            "$or": [{"recipientId": did}, {"recipient_id": did}],
            "isRead": False
        })
        total_notifs = await notif_col.count_documents({
            "$or": [{"recipientId": did}, {"recipient_id": did}]
        })

        # Response rate calculation
        if total_appts > 0:
            resp_rate = round(((accepted_appts + rejected_appts) / total_appts) * 100, 1)
        else:
            resp_rate = 100.0

        status_breakdown = {
            "pending": pending_appts,
            "accepted": accepted_appts,
            "completed": completed_appts,
            "cancelled": cancelled_appts,
            "rejected": rejected_appts
        }

        return DoctorAnalyticsResponse(
            total_patients=total_unique_patients,
            totalPatients=total_unique_patients,
            pending_appointment_requests=pending_appts,
            accepted_appointments=accepted_appts,
            completed_appointments=completed_appts,
            rejected_appointments=rejected_appts,
            total_appointments=total_appts,
            totalAppointments=total_appts,
            active_surgery_plans=active_plans,
            activeSurgeryCareRecords=active_plans,
            pre_surgery_patients=pre_surg_patients,
            post_surgery_patients=post_surg_patients,
            patients_needing_attention=needs_attention,
            unread_patient_messages=unread_msgs,
            unreadMessages=unread_msgs,
            unread_notifications=unread_notifs,
            unreadNotifications=unread_notifs,
            totalNotifications=total_notifs,
            responseRatePercentage=resp_rate,
            appointments_by_status=AppointmentStatusBreakdown(
                pending=pending_appts,
                accepted=accepted_appts,
                completed=completed_appts,
                cancelled=cancelled_appts,
                rejected=rejected_appts,
                total=total_appts
            ),
            appointmentsByStatus=status_breakdown
        )

analytics_service = AnalyticsService()
