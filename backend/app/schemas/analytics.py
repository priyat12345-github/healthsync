from datetime import datetime
from typing import Dict, Any, List, Optional
from pydantic import BaseModel, ConfigDict

class AppointmentStatusBreakdown(BaseModel):
    pending: int = 0
    accepted: int = 0
    completed: int = 0
    cancelled: int = 0
    rejected: int = 0
    total: int = 0

    model_config = ConfigDict(populate_by_name=True)

class PatientAnalyticsResponse(BaseModel):
    total_appointments: int = 0
    totalAppointments: int = 0
    pending_appointments: int = 0
    accepted_appointments: int = 0
    completed_appointments: int = 0
    cancelled_appointments: int = 0
    rejected_appointments: int = 0
    reports_uploaded: int = 0
    reports_analyzed: int = 0
    totalMedicalReports: int = 0
    active_surgery_plans: int = 0
    activeSurgeryCareRecords: int = 0
    pre_surgery_tasks_completion: float = 0.0
    preSurgeryReady: bool = False
    post_surgery_updates_count: int = 0
    unread_doctor_messages: int = 0
    unreadMessages: int = 0
    unread_notifications: int = 0
    unreadNotifications: int = 0
    appointments_by_status: AppointmentStatusBreakdown
    appointmentsByStatus: Optional[Dict[str, int]] = None

    model_config = ConfigDict(populate_by_name=True)

class DoctorAnalyticsResponse(BaseModel):
    total_patients: int = 0
    totalPatients: int = 0
    pending_appointment_requests: int = 0
    accepted_appointments: int = 0
    completed_appointments: int = 0
    rejected_appointments: int = 0
    total_appointments: int = 0
    totalAppointments: int = 0
    active_surgery_plans: int = 0
    activeSurgeryCareRecords: int = 0
    pre_surgery_patients: int = 0
    post_surgery_patients: int = 0
    patients_needing_attention: int = 0
    unread_patient_messages: int = 0
    unreadMessages: int = 0
    unread_notifications: int = 0
    unreadNotifications: int = 0
    totalNotifications: int = 0
    responseRatePercentage: float = 100.0
    appointments_by_status: AppointmentStatusBreakdown
    appointmentsByStatus: Optional[Dict[str, int]] = None

    model_config = ConfigDict(populate_by_name=True)
