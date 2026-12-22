import pytest
from datetime import datetime, timezone, timedelta
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.database import db_manager, get_doctor_collection, get_invitation_collection

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_milestone7_doctor_portal_and_onboarding():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # TEST 1 & 2: Create a doctor invitation
        invite_payload = {
            "email": "dr.kavita.sharma@hospital.org",
            "name": "Dr. Kavita Sharma, MD",
            "specialization": "Pediatrician",
            "hospital": "Childrens Specialty Clinic",
            "location": "Bengaluru",
            "qualification": "MBBS, MD (Pediatrics)",
            "experience": 9,
            "license_number": "KMC-987654",
            "expires_in_hours": 48
        }
        res_invite = await ac.post("/doctor/invite", json=invite_payload)
        assert res_invite.status_code == 201
        invite_data = res_invite.json()
        assert invite_data["doctor_email"] == "dr.kavita.sharma@hospital.org"
        assert invite_data["status"] == "pending"
        token = invite_data["invitation_token"]
        assert token and len(token) > 20
        assert "accept-invite?token=" in invite_data["invitation_url"]

        # TEST 3: Doctor opens invitation link / validates token
        res_val = await ac.get(f"/doctor/invite/{token}")
        assert res_val.status_code == 200
        val_data = res_val.json()
        assert val_data["doctor_email"] == "dr.kavita.sharma@hospital.org"
        assert val_data["doctor_name"] == "Dr. Kavita Sharma, MD"
        assert val_data["status"] == "pending"

        # TEST 5 (Negative): Password mismatch and too short
        res_mismatch = await ac.post(f"/doctor/invite/{token}/accept", json={
            "password": "PasswordOne123!",
            "confirm_password": "PasswordTwo123!"
        })
        assert res_mismatch.status_code in [400, 422]

        res_short = await ac.post(f"/doctor/invite/{token}/accept", json={
            "password": "short",
            "confirm_password": "short"
        })
        assert res_short.status_code in [400, 422]

        # TEST 4, 5, 6: Valid invitation is accepted and doctor account activated
        accept_payload = {
            "password": "DoctorSecure2026!",
            "confirm_password": "DoctorSecure2026!",
            "phone": "+91 98450 77777",
            "about": "Compassionate pediatrician committed to pediatric wellness and infant care.",
            "consultation_fee": 650.0,
            "available_days": ["Monday", "Wednesday", "Friday"],
            "available_time": "10:00 AM - 02:00 PM"
        }
        res_accept = await ac.post(f"/doctor/invite/{token}/accept", json=accept_payload)
        assert res_accept.status_code == 200
        accept_data = res_accept.json()
        assert "access_token" in accept_data
        doctor_profile = accept_data["doctor"]
        assert doctor_profile["email"] == "dr.kavita.sharma@hospital.org"
        assert doctor_profile["role"] == "doctor"
        assert doctor_profile["status"] == "active"
        assert doctor_profile["invitation_status"] == "accepted"

        # TEST 12: Already-used invitation cannot be reused
        res_reuse = await ac.post(f"/doctor/invite/{token}/accept", json=accept_payload)
        assert res_reuse.status_code == 400
        assert "already been accepted" in res_reuse.json()["detail"].lower()

        res_val_reused = await ac.get(f"/doctor/invite/{token}")
        assert res_val_reused.status_code == 400

        # TEST 7: Doctor logs into Doctor Portal
        login_payload = {
            "email": "dr.kavita.sharma@hospital.org",
            "password": "DoctorSecure2026!"
        }
        res_login = await ac.post("/doctor/login", json=login_payload)
        assert res_login.status_code == 200
        login_data = res_login.json()
        doc_token = login_data["access_token"]
        assert doc_token is not None
        assert login_data["doctor"]["role"] == "doctor"

        # TEST 8: Doctor sees Doctor Dashboard / Profile
        headers = {"Authorization": f"Bearer {doc_token}"}
        res_me = await ac.get("/doctor/me", headers=headers)
        assert res_me.status_code == 200
        me_data = res_me.json()
        assert me_data["name"] == "Dr. Kavita Sharma, MD"
        assert me_data["specialization"] == "Pediatrician"

        # TEST 9: Doctor can update profile
        update_payload = {
            "about": "Updated: Senior pediatrician with 10+ years pediatric ICU experience.",
            "consultation_fee": 700.0,
            "phone": "+91 98450 88888"
        }
        res_update = await ac.put("/doctor/profile", json=update_payload, headers=headers)
        assert res_update.status_code == 200
        updated_data = res_update.json()
        assert updated_data["consultation_fee"] == 700.0
        assert updated_data["phone"] == "+91 98450 88888"
        assert "Updated:" in updated_data["about"]

        # TEST 10: Patient credentials cannot log into Doctor Portal
        # Let's create a real patient in users collection
        patient_payload = {
            "name": "Regular Patient",
            "email": "regular.patient@healthsync.io",
            "password": "PatientSecret123!",
            "age": 30,
            "gender": "Male"
        }
        await ac.post("/auth/signup", json=patient_payload)

        # Attempt patient login to /doctor/login
        res_patient_doc_login = await ac.post("/doctor/login", json={
            "email": "regular.patient@healthsync.io",
            "password": "PatientSecret123!"
        })
        assert res_patient_doc_login.status_code == 403
        assert "patient" in res_patient_doc_login.json()["detail"].lower()

        # Patient JWT token cannot access /doctor/me
        res_pat_token = await ac.post("/auth/login", json={
            "email": "regular.patient@healthsync.io",
            "password": "PatientSecret123!"
        })
        pat_jwt = res_pat_token.json()["access_token"]
        res_pat_unauth = await ac.get("/doctor/me", headers={"Authorization": f"Bearer {pat_jwt}"})
        assert res_pat_unauth.status_code == 403

        # TEST 11: Expired invitation cannot be accepted
        expired_invite_payload = {
            "email": "dr.expired@hospital.org",
            "name": "Dr. Expired Doctor",
            "specialization": "Cardiologist",
            "expires_in_hours": 1
        }
        res_exp_create = await ac.post("/doctor/invite", json=expired_invite_payload)
        exp_token = res_exp_create.json()["invitation_token"]

        # Manually alter expires_at in database to the past
        invites_col = get_invitation_collection()
        await invites_col.update_one(
            {"invitation_token": exp_token},
            {"$set": {"expires_at": datetime.now(timezone.utc) - timedelta(hours=10)}}
        )

        res_exp_accept = await ac.post(f"/doctor/invite/{exp_token}/accept", json={
            "password": "Password123!",
            "confirm_password": "Password123!"
        })
        assert res_exp_accept.status_code == 400
        assert "expired" in res_exp_accept.json()["detail"].lower()

        # TEST 13: Unauthenticated user cannot access Doctor Dashboard
        res_no_auth = await ac.get("/doctor/me")
        assert res_no_auth.status_code == 401

        res_bad_token = await ac.get("/doctor/me", headers={"Authorization": "Bearer invalid.token.xyz"})
        assert res_bad_token.status_code == 401

        # TEST 14: Doctor profile appears correctly in the patient-side doctor discovery system
        res_discovery = await ac.get("/doctors?search=Kavita")
        assert res_discovery.status_code == 200
        docs_found = res_discovery.json()
        assert len(docs_found) >= 1
        assert any(d["name"] == "Dr. Kavita Sharma, MD" for d in docs_found)
