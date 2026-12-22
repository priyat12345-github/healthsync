from typing import Dict, Any
from app.services.appointment_service import appointment_service
from app.services.report_service import report_service
from app.services.surgery_service import surgery_service
from app.services.symptom_service import symptom_service
from app.services.chat_service import chat_service
from app.schemas.dashboard import DashboardResponse, DashboardStats

class DashboardService:
    async def get_patient_dashboard(self, user_id: str) -> DashboardResponse:
        # Load appointments
        appointments = await appointment_service.get_patient_appointments(user_id)
        upcoming_appts = [a for a in appointments if a.status in ["Confirmed", "Pending"]]

        # Load reports
        reports = await report_service.get_patient_reports(user_id)

        # Load surgeries & health logs
        surgeries = await surgery_service.get_patient_surgeries(user_id)
        active_surgery = surgeries[0] if surgeries else None

        health_logs = await surgery_service.get_health_logs(
            user_id,
            active_surgery.id if active_surgery else None
        )

        # Load symptoms
        symptoms = await symptom_service.get_patient_symptom_history(user_id)

        stats = DashboardStats(
            total_appointments=len(appointments),
            upcoming_appointments_count=len(upcoming_appts),
            medical_reports_count=len(reports),
            surgery_records_count=len(surgeries),
            recent_symptoms_count=len(symptoms)
        )

        return DashboardResponse(
            stats=stats,
            upcoming_appointments=upcoming_appts[:3],
            recent_reports=reports[:3],
            active_surgery=active_surgery,
            recent_health_logs=health_logs[-7:],
            recent_symptoms=symptoms[:3],
            recent_chat_messages=[]
        )

dashboard_service = DashboardService()
