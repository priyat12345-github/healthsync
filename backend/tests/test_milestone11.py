import pytest
from httpx import AsyncClient, ASGITransport
from datetime import datetime, timezone, date, timedelta

from app.main import app
from app.database import db_manager

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_milestone11_complete_platform_lifecycle_and_security():
    """
    Milestone 11 Final Comprehensive Audit & End-to-End Validation:
    Covers Authentication, RBAC, IDOR, Medical Data Privacy, File Security,
    Appointments, Surgery Care, Private Chat, Notifications, and Analytics.
    """
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # ====================================================================
        # 1. SECURITY & RBAC ENFORCEMENT
        # ====================================================================
        
        # 1a. Unauthenticated requests to protected endpoints MUST fail (401)
        unauth_appts = await ac.get("/appointments")
        assert unauth_appts.status_code == 401, "Expected 401 for missing token on /appointments"

        unauth_reports = await ac.get("/reports/history")
        assert unauth_reports.status_code == 401, "Expected 401 for missing token on /reports/history"

        unauth_doc = await ac.get("/doctor/profile")
        assert unauth_doc.status_code == 401, "Expected 401 for missing token on /doctor/profile"

        # 1b. Patient Signup & Authentication
        p_res = await ac.post("/auth/signup", json={
            "name": "Ananya Sharma",
            "email": "ananya.sharma.m11@healthsync.io",
            "phone": "+919876543210",
            "password": "SecurePassword2026!"
        })
        assert p_res.status_code == 201, p_res.text
        patient_data = p_res.json()
        patient_token = patient_data["access_token"]
        patient_headers = {"Authorization": f"Bearer {patient_token}"}
        patient_id = patient_data["user"]["id"]

        # 1c. Doctor Login
        doc_login = await ac.post("/doctor/login", json={
            "email": "dr.vikram@healthsync.io",
            "password": "DoctorSync2026!"
        })
        assert doc_login.status_code == 200, doc_login.text
        doctor_token = doc_login.json()["access_token"]
        doctor_headers = {"Authorization": f"Bearer {doctor_token}"}
        doctor_id = doc_login.json()["doctor"]["id"]

        # 1d. Strict Role Separation: Patient CANNOT access doctor endpoints (403)
        doc_endpoint_by_pat = await ac.get("/doctor/profile", headers=patient_headers)
        assert doc_endpoint_by_pat.status_code == 403, "Patient token accessing doctor endpoint must be 403"

        doc_analytics_by_pat = await ac.get("/analytics/doctor", headers=patient_headers)
        assert doc_analytics_by_pat.status_code == 403, "Patient token accessing doctor analytics must be 403"

        # 1e. Strict Role Separation: Doctor CANNOT access patient portal /me (403)
        pat_endpoint_by_doc = await ac.get("/auth/me", headers=doctor_headers)
        assert pat_endpoint_by_doc.status_code == 403, "Doctor token accessing patient /auth/me must be 403"

        # ====================================================================
        # 2. AI HEALTHCARE ASSISTANT & SAFETY
        # ====================================================================
        chat_res = await ac.post("/chat", headers=patient_headers, json={
            "message": "What is the recovery timeline after laparoscopic gallbladder surgery?"
        })
        assert chat_res.status_code == 200
        chat_body = chat_res.json()
        assert "response" in chat_body

        # Emergency keywords trigger safety triage
        emerg_res = await ac.post("/chat", headers=patient_headers, json={
            "message": "I am experiencing sudden crushing chest pain and shortness of breath."
        })
        assert emerg_res.status_code == 200
        assert emerg_res.json().get("is_emergency") is True or "emergency" in emerg_res.json().get("response", "").lower()

        # ====================================================================
        # 3. MEDICAL REPORT & OCR SIMULATION
        # ====================================================================
        # Unsupported file rejection test
        bad_file = await ac.post(
            "/reports/upload",
            headers=patient_headers,
            files={"file": ("malicious.exe", b"binary_data_here", "application/x-msdownload")}
        )
        assert bad_file.status_code == 400

        # Valid mock report upload
        import os
        sample_path = "public/sample_medical_report.pdf"
        if os.path.exists(sample_path):
            with open(sample_path, "rb") as f:
                pdf_bytes = f.read()
        else:
            pdf_bytes = b"Hemoglobin: 14.5 g/dL (Normal: 13.5-17.5)\nWBC: 6500 /mcL\nPlatelets: 250000"

        rep_res = await ac.post(
            "/reports/upload",
            headers=patient_headers,
            files={"file": ("sample_medical_report.pdf", pdf_bytes, "application/pdf")}
        )
        assert rep_res.status_code == 200
        report_id = rep_res.json()["id"]

        # Verify report ownership isolation
        p2_res = await ac.post("/auth/signup", json={
            "name": "Unauthorized Patient",
            "email": "unauth.p2.m11@healthsync.io",
            "phone": "+919876543219",
            "password": "SecurePassword2026!"
        })
        p2_headers = {"Authorization": f"Bearer {p2_res.json()['access_token']}"}

        tamper_report = await ac.get(f"/reports/{report_id}", headers=p2_headers)
        assert tamper_report.status_code in [403, 404], "Patient 2 must NOT access Patient 1's report"

        # ====================================================================
        # 4. APPOINTMENT BOOKING & VERIFICATION
        # ====================================================================
        appt_create = await ac.post("/appointments", headers=patient_headers, json={
            "doctorId": doctor_id,
            "appointmentDate": (date.today() + timedelta(days=5)).isoformat(),
            "appointmentTime": "02:30 PM",
            "reason": "Laparoscopic Cholecystectomy surgical evaluation"
        })
        assert appt_create.status_code == 201
        appointment_id = appt_create.json()["id"]
        assert appt_create.json()["status"] == "PENDING"

        # Doctor accepts appointment
        accept_res = await ac.patch(f"/appointments/{appointment_id}/accept", headers=doctor_headers)
        assert accept_res.status_code == 200
        assert accept_res.json()["status"] == "ACCEPTED"

        # Double-booking conflict check: Another patient cannot book the exact same slot
        conflict_res = await ac.post("/appointments", headers=p2_headers, json={
            "doctorId": doctor_id,
            "appointmentDate": (date.today() + timedelta(days=5)).isoformat(),
            "appointmentTime": "02:30 PM",
            "reason": "Conflicting consultation slot"
        })
        # Doctor cannot accept a second appointment in same slot
        if conflict_res.status_code == 201:
            conflict_id = conflict_res.json()["id"]
            doc_conflict_accept = await ac.patch(f"/appointments/{conflict_id}/accept", headers=doctor_headers)
            assert doc_conflict_accept.status_code == 409, "Double booking same slot must return 409 Conflict"

        # ====================================================================
        # 5. SURGERY CARE & POST-OP WORKFLOW
        # ====================================================================
        care_res = await ac.post("/surgery-care", headers=doctor_headers, json={
            "appointmentId": appointment_id,
            "surgeryName": "Laparoscopic Cholecystectomy",
            "surgeryDate": (date.today() + timedelta(days=10)).isoformat(),
            "doctorInstructions": "Follow 8-hour fasting protocol and pause NSAIDs 48h prior.",
            "conditions": [
                {
                    "title": "Liver Function Panel & Coagulation Profile",
                    "description": "Upload comprehensive LFT & INR test results.",
                    "is_required": True
                }
            ]
        })
        assert care_res.status_code == 201
        care_id = care_res.json()["id"]
        cond_id = care_res.json()["conditions"][0]["conditionId"]

        # Patient submits pre-op condition documentation
        pat_submit = await ac.post(
            f"/surgery-care/{care_id}/conditions/{cond_id}/submit",
            headers=patient_headers,
            json={
                "note": "Uploaded normal LFT and INR 1.0 lab report.",
                "attachments": ["https://healthsync.io/lft_report.pdf"]
            }
        )
        assert pat_submit.status_code == 200

        # Doctor confirms condition
        doc_confirm = await ac.patch(
            f"/surgery-care/{care_id}/conditions/{cond_id}",
            headers=doctor_headers,
            json={
                "status": "CONFIRMED",
                "doctorNote": "LFT values within normal limits. Cleared."
            }
        )
        assert doc_confirm.status_code == 200

        # Doctor approves surgical readiness
        ready_res = await ac.post(
            f"/surgery-care/{care_id}/ready",
            headers=doctor_headers,
            json={
                "decision": "READY_FOR_SURGERY",
                "doctorNote": "All surgical preconditions met."
            }
        )
        assert ready_res.status_code == 200
        assert ready_res.json()["readinessStatus"] in ["READY", "READY_FOR_SURGERY"]

        # Doctor transitions to post-surgery phase
        trans_res = await ac.post(
            f"/surgery-care/{care_id}/transition-phase",
            headers=doctor_headers,
            json={
                "phase": "POST_SURGERY",
                "note": "Procedure successfully completed. Entering recovery monitoring."
            }
        )
        assert trans_res.status_code == 200
        assert trans_res.json()["phase"] == "POST_SURGERY"

        # ====================================================================
        # 6. FILE & MEDIA SECURITY
        # ====================================================================
        # Media upload rejection of executable/dangerous files
        bad_media = await ac.post(
            "/surgery-care/upload-media",
            headers=patient_headers,
            files={"file": ("exploit.sh", b"#!/bin/bash echo hacked", "application/x-sh")},
            data={"file_type": "document"}
        )
        assert bad_media.status_code == 400

        # Valid photo upload
        good_media = await ac.post(
            "/surgery-care/upload-media",
            headers=patient_headers,
            files={"file": ("wound_incision_day1.jpg", b"\xff\xd8\xff\xe0mock_jpeg_bytes", "image/jpeg")},
            data={"file_type": "image"}
        )
        assert good_media.status_code == 200
        media_meta = good_media.json()
        file_id = media_meta["fileId"]

        # Media retrieval without auth MUST be rejected (401)
        unauth_media = await ac.get(f"/surgery-care/media/{file_id}")
        assert unauth_media.status_code == 401

        # Media retrieval WITH auth token MUST succeed (200)
        auth_media = await ac.get(f"/surgery-care/media/{file_id}", headers=patient_headers)
        assert auth_media.status_code == 200

        # Patient submits recovery check-in
        rec_res = await ac.post(
            f"/surgery-care/{care_id}/recovery-updates",
            headers=patient_headers,
            json={
                "feeling": "Recovering well, incision clean and dry",
                "problems": "Mild soreness around wound",
                "painScore": 3,
                "temperature": 98.4,
                "files": [media_meta]
            }
        )
        assert rec_res.status_code == 200

        # ====================================================================
        # 7. PRIVATE DOCTOR-PATIENT CHAT
        # ====================================================================
        conv_res = await ac.get(f"/conversations/care/{care_id}", headers=doctor_headers)
        assert conv_res.status_code == 200
        conv_id = conv_res.json()["id"]

        # Doctor sends private message
        doc_msg = await ac.post(f"/conversations/{conv_id}/messages", headers=doctor_headers, json={
            "message": "Keep the dressing dry for 48 hours. Take paracetamol if soreness persists."
        })
        assert doc_msg.status_code == 201

        # Patient receives and reads message
        pat_msgs = await ac.get(f"/conversations/{conv_id}/messages", headers=patient_headers)
        assert pat_msgs.status_code == 200
        assert len(pat_msgs.json()) >= 1

        # Third-party patient P2 cannot access this conversation (403)
        p2_tamper_chat = await ac.get(f"/conversations/{conv_id}/messages", headers=p2_headers)
        assert p2_tamper_chat.status_code in [403, 404]

        # ====================================================================
        # 8. NOTIFICATIONS & ANALYTICS
        # ====================================================================
        # Notifications delivered
        p_notifs = await ac.get("/notifications", headers=patient_headers)
        assert p_notifs.status_code == 200
        assert len(p_notifs.json()["notifications"]) >= 1

        # Mark all read
        p_read_all = await ac.patch("/notifications/read-all", headers=patient_headers)
        assert p_read_all.status_code == 200
        unread_cnt = await ac.get("/notifications/unread-count", headers=patient_headers)
        assert unread_cnt.json()["unreadCount"] == 0

        # Patient Analytics
        p_analytics = await ac.get("/analytics/patient", headers=patient_headers)
        assert p_analytics.status_code == 200
        pa = p_analytics.json()
        assert pa["totalAppointments"] >= 1
        assert pa["activeSurgeryCareRecords"] >= 1
        assert pa["preSurgeryReady"] is True

        # Doctor Analytics
        d_analytics = await ac.get("/analytics/doctor", headers=doctor_headers)
        assert d_analytics.status_code == 200
        da = d_analytics.json()
        assert da["totalPatients"] >= 1
        assert da["totalAppointments"] >= 1
        assert da["responseRatePercentage"] > 0
