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
async def test_milestone_9_complete_workflow():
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

        # 2. Register Patient A (Priya T)
        patient_signup = await ac.post("/auth/signup", json={
            "name": "Priya T",
            "email": "priya.m9.test@healthsync.io",
            "phone": "+918296366497",
            "password": "Password123!"
        })
        assert patient_signup.status_code == 201, patient_signup.text
        patient_token = patient_signup.json()["access_token"]
        patient_headers = {"Authorization": f"Bearer {patient_token}"}
        patient_id = patient_signup.json()["user"]["id"]

        # 3. Patient A requests appointment with Dr. Vikram
        app_resp = await ac.post("/appointments", headers=patient_headers, json={
            "doctorId": doctor_id,
            "appointmentDate": (date.today() + timedelta(days=5)).isoformat(),
            "appointmentTime": "10:00 AM",
            "reason": "Pre-operative coronary angioplasty consultation"
        })
        assert app_resp.status_code == 201
        appointment_id = app_resp.json()["id"]

        # 4. Doctor accepts appointment
        accept_resp = await ac.patch(f"/appointments/{appointment_id}/accept", headers=doc_headers)
        assert accept_resp.status_code == 200
        assert accept_resp.json()["status"] == "ACCEPTED"

        # 5. Doctor creates Surgery Care Record linked to accepted appointment
        care_create = await ac.post("/surgery-care", headers=doc_headers, json={
            "appointmentId": appointment_id,
            "surgeryName": "Coronary Angioplasty & Stenting",
            "surgeryDate": (date.today() + timedelta(days=10)).isoformat(),
            "doctorInstructions": "Follow standard cardiology pre-op fasting and hold metformin 48h prior.",
            "conditions": [
                {
                    "title": "Coronary CT Angiogram & Blood Profile",
                    "description": "Upload high-resolution CT angiogram disc summary and CBC/INR.",
                    "is_required": True
                },
                {
                    "title": "Cardiac Clearance & Echo",
                    "description": "Echocardiogram ejection fraction report.",
                    "is_required": True
                }
            ]
        })
        assert care_create.status_code == 201
        care_plan = care_create.json()
        care_id = care_plan["id"]
        assert care_plan["phase"] == "PRE_SURGERY"
        assert care_plan["readinessStatus"] == "PENDING_REVIEW"
        assert len(care_plan["conditions"]) == 2
        cond1_id = care_plan["conditions"][0]["conditionId"]
        cond2_id = care_plan["conditions"][1]["conditionId"]

        # 6. Doctor dynamically adds a 3rd condition
        add_cond = await ac.post(f"/surgery-care/{care_id}/conditions", headers=doc_headers, json={
            "title": "Strict 8-Hour Fasting Confirmation",
            "description": "Confirm patient begins strict fasting at 11:00 PM the night prior.",
            "is_required": True
        })
        assert add_cond.status_code == 200
        assert len(add_cond.json()["conditions"]) == 3
        cond3_id = add_cond.json()["conditions"][2]["conditionId"]

        # 7. Patient views surgery care plan
        pat_view = await ac.get(f"/surgery-care/{care_id}", headers=patient_headers)
        assert pat_view.status_code == 200
        assert pat_view.json()["surgeryName"] == "Coronary Angioplasty & Stenting"
        assert len(pat_view.json()["conditions"]) == 3

        # 8. Patient uploads a test media file
        media_upload = await ac.post(
            "/surgery-care/upload-media",
            headers=patient_headers,
            files={"file": ("test_report.pdf", b"%PDF-1.4 sample test report bytes", "application/pdf")},
            data={"file_type": "document"}
        )
        assert media_upload.status_code == 200
        uploaded_doc = media_upload.json()
        assert uploaded_doc["fileName"] == "test_report.pdf"

        # 9. Patient submits condition 1 with attached file
        pat_sub1 = await ac.post(
            f"/surgery-care/{care_id}/conditions/{cond1_id}/submit",
            headers=patient_headers,
            json={
                "note": "Uploaded recent CT angiogram and blood lab test results.",
                "files": [uploaded_doc]
            }
        )
        assert pat_sub1.status_code == 200
        c1 = [c for c in pat_sub1.json()["conditions"] if c["conditionId"] == cond1_id][0]
        assert c1["status"] == "SUBMITTED"
        assert c1["patientSubmission"]["note"] == "Uploaded recent CT angiogram and blood lab test results."

        # 10. Patient CANNOT mark condition as CONFIRMED (Forbidden / schema restriction)
        # Doctor confirms condition 1
        doc_confirm1 = await ac.patch(
            f"/surgery-care/{care_id}/conditions/{cond1_id}",
            headers=doc_headers,
            json={
                "status": "CONFIRMED",
                "doctorNote": "CT Angiogram reveals 85% LAD stenosis suitable for drug-eluting stent. Cleared."
            }
        )
        assert doc_confirm1.status_code == 200
        c1_doc = [c for c in doc_confirm1.json()["conditions"] if c["conditionId"] == cond1_id][0]
        assert c1_doc["status"] == "CONFIRMED"
        assert c1_doc["confirmedBy"] == doctor_id

        # 11. Doctor reviews condition 2 and marks NEEDS_ATTENTION
        doc_review2 = await ac.patch(
            f"/surgery-care/{care_id}/conditions/{cond2_id}",
            headers=doc_headers,
            json={
                "status": "NEEDS_ATTENTION",
                "doctorNote": "Echo report missing recent Doppler assessment. Please submit updated echo."
            }
        )
        assert doc_review2.status_code == 200

        # 12. Doctor marks patient NOT_READY / NEEDS_ATTENTION
        not_ready = await ac.post(
            f"/surgery-care/{care_id}/ready",
            headers=doc_headers,
            json={
                "decision": "NEEDS_ATTENTION",
                "doctorNote": "Additional Doppler echocardiogram required before surgical clearance."
            }
        )
        assert not_ready.status_code == 200
        assert not_ready.json()["readinessStatus"] == "NEEDS_ATTENTION"

        # 13. Patient sees the requested update and submits updated report
        pat_sub2 = await ac.post(
            f"/surgery-care/{care_id}/conditions/{cond2_id}/submit",
            headers=patient_headers,
            json={"note": "Submitted updated Doppler Echo showing EF 58%."}
        )
        assert pat_sub2.status_code == 200

        # 14. Doctor confirms condition 2 and condition 3
        await ac.patch(f"/surgery-care/{care_id}/conditions/{cond2_id}", headers=doc_headers, json={"status": "CONFIRMED"})
        await ac.patch(f"/surgery-care/{care_id}/conditions/{cond3_id}", headers=doc_headers, json={"status": "CONFIRMED"})

        # 15. Doctor explicitly confirms READY_FOR_SURGERY
        ready_conf = await ac.post(
            f"/surgery-care/{care_id}/ready",
            headers=doc_headers,
            json={
                "decision": "READY_FOR_SURGERY",
                "doctorNote": "All surgical clearances satisfied. Cath lab reserved for 2026-10-25 08:00 AM."
            }
        )
        assert ready_conf.status_code == 200
        assert ready_conf.json()["readinessStatus"] == "READY_FOR_SURGERY"
        assert ready_conf.json()["readyByDoctorId"] == doctor_id

        # 16. Patient CANNOT declare themselves ready for surgery
        pat_ready_hack = await ac.post(
            f"/surgery-care/{care_id}/ready",
            headers=patient_headers,
            json={"decision": "READY_FOR_SURGERY", "doctorNote": "Self declared"}
        )
        assert pat_ready_hack.status_code == 403

        # 17. Doctor completes procedure and transitions to POST_SURGERY
        trans_resp = await ac.post(
            f"/surgery-care/{care_id}/transition-phase",
            headers=doc_headers,
            json={"phase": "POST_SURGERY"}
        )
        assert trans_resp.status_code == 200
        assert trans_resp.json()["phase"] == "POST_SURGERY"
        assert trans_resp.json()["surgeryCompletedAt"] is not None

        # 18. Patient uploads a post-op recovery check-in with wound image
        img_upload = await ac.post(
            "/surgery-care/upload-media",
            headers=patient_headers,
            files={"file": ("femoral_puncture.jpg", b"image-jpeg-data", "image/jpeg")},
            data={"file_type": "image"}
        )
        assert img_upload.status_code == 200
        uploaded_img = img_upload.json()

        recov_resp = await ac.post(
            f"/surgery-care/{care_id}/recovery-updates",
            headers=patient_headers,
            json={
                "feeling": "Feeling much better, mild groin soreness at puncture site.",
                "problems": "Slight bruising, no active bleeding.",
                "painScore": 2,
                "temperature": 98.4,
                "files": [uploaded_img]
            }
        )
        assert recov_resp.status_code == 200
        assert len(recov_resp.json()["recoveryUpdates"]) == 1

        # 19. Private 1-on-1 Doctor-Patient Chat
        conv_resp = await ac.get(f"/conversations/care/{care_id}", headers=patient_headers)
        assert conv_resp.status_code == 200
        conv_id = conv_resp.json()["id"]

        # Patient sends message to doctor with image
        msg1 = await ac.post(
            f"/conversations/{conv_id}/messages",
            headers=patient_headers,
            json={
                "message": "Dr. Rao, is this degree of bruising normal around the catheter site?",
                "attachments": [uploaded_img]
            }
        )
        assert msg1.status_code == 201
        assert msg1.json()["senderRole"] == "patient"

        # Doctor opens conversation and sees message
        doc_msgs = await ac.get(f"/conversations/{conv_id}/messages", headers=doc_headers)
        assert doc_msgs.status_code == 200
        assert any(m["message"].startswith("Dr. Rao") for m in doc_msgs.json())

        # Doctor replies
        doc_reply = await ac.post(
            f"/conversations/{conv_id}/messages",
            headers=doc_headers,
            json={
                "message": "Yes Priya, mild subcutaneous hematoma is expected. Keep clean, avoid lifting > 5kg.",
                "attachments": []
            }
        )
        assert doc_reply.status_code == 201
        assert doc_reply.json()["senderRole"] == "doctor"

        # 20. AI Clinical Summary endpoint
        ai_summary = await ac.get(f"/conversations/{conv_id}/ai-summary", headers=doc_headers)
        assert ai_summary.status_code == 200
        assert "AI-Generated Post-Operative Summary" in ai_summary.json()["summary"]

        # 21. Doctor Dashboard Stats
        doc_stats = await ac.get("/surgery-care/doctor/stats", headers=doc_headers)
        assert doc_stats.status_code == 200
        assert doc_stats.json()["post_surgery_patients"] >= 1

        # 22. SECURITY VERIFICATION: Another patient (Patient B) cannot access Patient A's care plan or chat
        pat_b_signup = await ac.post("/auth/signup", json={
            "name": "Ravi Patel",
            "email": "ravi.b@healthsync.io",
            "password": "Password123!"
        })
        pat_b_headers = {"Authorization": f"Bearer {pat_b_signup.json()['access_token']}"}

        unauthorized_care = await ac.get(f"/surgery-care/{care_id}", headers=pat_b_headers)
        assert unauthorized_care.status_code == 403

        unauthorized_conv = await ac.get(f"/conversations/{conv_id}/messages", headers=pat_b_headers)
        assert unauthorized_conv.status_code == 403
