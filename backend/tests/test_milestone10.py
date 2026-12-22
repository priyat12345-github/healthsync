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
async def test_milestone_10_notifications_and_analytics():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Login Dr. Vikram Rao
        doc_login = await ac.post("/doctor/login", json={
            "email": "dr.vikram@healthsync.io",
            "password": "DoctorSync2026!"
        })
        assert doc_login.status_code == 200, doc_login.text
        doc_token = doc_login.json()["access_token"]
        doc_headers = {"Authorization": f"Bearer {doc_token}"}
        doctor_id = doc_login.json()["doctor"]["id"]

        # 2. Register Patient M10 (Priya M10)
        patient_signup = await ac.post("/auth/signup", json={
            "name": "Priya M10",
            "email": "priya.m10.test@healthsync.io",
            "phone": "+918296366498",
            "password": "Password123!"
        })
        assert patient_signup.status_code == 201, patient_signup.text
        patient_token = patient_signup.json()["access_token"]
        patient_headers = {"Authorization": f"Bearer {patient_token}"}
        patient_id = patient_signup.json()["user"]["id"]

        # 3. Patient books appointment -> Doctor gets notification
        app_resp = await ac.post("/appointments", headers=patient_headers, json={
            "doctorId": doctor_id,
            "appointmentDate": (date.today() + timedelta(days=5)).isoformat(),
            "appointmentTime": "11:00 AM",
            "reason": "Knee Arthroscopy Evaluation"
        })
        assert app_resp.status_code == 201
        appointment_id = app_resp.json()["id"]

        # Check Doctor notifications
        doc_notifs = await ac.get("/notifications", headers=doc_headers)
        assert doc_notifs.status_code == 200
        doc_list = doc_notifs.json()["notifications"]
        assert len(doc_list) >= 1
        assert any("appointment" in n["type"].lower() or "Appointment" in n["title"] for n in doc_list)

        # 4. Doctor accepts appointment -> Patient gets notification
        accept_resp = await ac.patch(f"/appointments/{appointment_id}/accept", headers=doc_headers)
        assert accept_resp.status_code == 200

        # Check Patient notifications
        patient_notifs = await ac.get("/notifications", headers=patient_headers)
        assert patient_notifs.status_code == 200
        patient_list = patient_notifs.json()["notifications"]
        assert len(patient_list) >= 1
        assert any("accepted" in n["title"].lower() or "confirmed" in n["message"].lower() for n in patient_list)

        # 5. Doctor creates Surgery Care Record linked to accepted appointment
        care_create = await ac.post("/surgery-care", headers=doc_headers, json={
            "appointmentId": appointment_id,
            "surgeryName": "Left Knee Arthroscopy",
            "surgeryDate": (date.today() + timedelta(days=10)).isoformat(),
            "doctorInstructions": "Avoid solid food 8 hours prior to procedure.",
            "conditions": [
                {
                    "title": "Knee MRI Report",
                    "description": "Upload scan images or radiologist summary",
                    "is_required": True
                }
            ]
        })
        assert care_create.status_code == 201
        care_id = care_create.json()["id"]
        cond_id = care_create.json()["conditions"][0]["conditionId"]

        # Patient submits condition info
        sub_resp = await ac.post(f"/surgery-care/{care_id}/conditions/{cond_id}/submit", headers=patient_headers, json={
            "note": "MRI report uploaded showing minor meniscus tear",
            "attachments": ["https://healthsync.io/mri_knee.pdf"]
        })
        assert sub_resp.status_code == 200

        # Doctor confirms condition -> Patient gets notification
        confirm_resp = await ac.patch(f"/surgery-care/{care_id}/conditions/{cond_id}", headers=doc_headers, json={
            "status": "CONFIRMED",
            "doctorNote": "MRI reviewed, tear is suitable for arthroscopic repair."
        })
        assert confirm_resp.status_code == 200

        # Doctor marks patient READY
        ready_resp = await ac.post(f"/surgery-care/{care_id}/ready", headers=doc_headers, json={
            "decision": "READY_FOR_SURGERY",
            "doctorNote": "Cleared for surgery on 2026-10-28"
        })
        assert ready_resp.status_code == 200

        # 6. Test Doctor & Patient Chat notifications
        conv_resp = await ac.get(f"/conversations/care/{care_id}", headers=doc_headers)
        assert conv_resp.status_code == 200
        conv_id = conv_resp.json()["id"]

        # Doctor sends chat message -> Patient receives notification without PHI leakage
        msg_resp = await ac.post(f"/conversations/{conv_id}/messages", headers=doc_headers, json={
            "message": "Please do not take blood thinners 3 days before surgery."
        })
        assert msg_resp.status_code == 201

        p_notifs_after_chat = await ac.get("/notifications", headers=patient_headers)
        assert p_notifs_after_chat.status_code == 200
        latest_notif = p_notifs_after_chat.json()["notifications"][0]
        # Verify message text itself is NOT in the notification preview for HIPAA compliance
        assert "blood thinners" not in latest_notif["message"].lower()

        # 7. Unread counts and Mark as Read endpoints
        unread_resp = await ac.get("/notifications/unread-count", headers=patient_headers)
        assert unread_resp.status_code == 200
        count_before = unread_resp.json()["unreadCount"]
        assert count_before >= 1

        # Mark single notification as read
        notif_to_read = latest_notif["id"]
        patch_read = await ac.patch(f"/notifications/{notif_to_read}/read", headers=patient_headers)
        assert patch_read.status_code == 200
        assert patch_read.json()["isRead"] is True

        unread_resp_after_one = await ac.get("/notifications/unread-count", headers=patient_headers)
        assert unread_resp_after_one.json()["unreadCount"] == count_before - 1

        # Mark all as read
        read_all = await ac.patch("/notifications/read-all", headers=patient_headers)
        assert read_all.status_code == 200
        unread_resp_zero = await ac.get("/notifications/unread-count", headers=patient_headers)
        assert unread_resp_zero.json()["unreadCount"] == 0

        # 8. Security Isolation Test: Another patient cannot access or modify notifications
        patient_b = await ac.post("/auth/signup", json={
            "name": "Patient Bob",
            "email": "bob.security.m10@healthsync.io",
            "phone": "+919999988888",
            "password": "Password123!"
        })
        bob_token = patient_b.json()["access_token"]
        bob_headers = {"Authorization": f"Bearer {bob_token}"}

        # Bob should have 0 notifications
        bob_notifs = await ac.get("/notifications", headers=bob_headers)
        assert bob_notifs.status_code == 200
        assert len(bob_notifs.json()["notifications"]) == 0

        # Bob cannot mark Priya's notification as read
        bob_tamper = await ac.patch(f"/notifications/{notif_to_read}/read", headers=bob_headers)
        assert bob_tamper.status_code in [403, 404]

        # 9. Test Analytics Endpoints
        # Patient Analytics
        p_analytics = await ac.get("/analytics/patient", headers=patient_headers)
        assert p_analytics.status_code == 200
        pa_data = p_analytics.json()
        assert pa_data["totalAppointments"] >= 1
        assert pa_data["appointmentsByStatus"]["accepted"] >= 1
        assert pa_data["activeSurgeryCareRecords"] >= 1
        assert pa_data["preSurgeryReady"] is True

        # Doctor Analytics
        d_analytics = await ac.get("/analytics/doctor", headers=doc_headers)
        assert d_analytics.status_code == 200
        da_data = d_analytics.json()
        assert da_data["totalPatients"] >= 1
        assert da_data["totalAppointments"] >= 1
        assert da_data["activeSurgeryCareRecords"] >= 1
        assert da_data["responseRatePercentage"] > 0

        # Role protection: Patient cannot access Doctor Analytics
        forbidden_analytics = await ac.get("/analytics/doctor", headers=patient_headers)
        assert forbidden_analytics.status_code == 403
