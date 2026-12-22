import pytest
from httpx import AsyncClient, ASGITransport
from datetime import date, timedelta
from app.main import app

from app.database import db_manager

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_milestone8_appointment_workflow():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as client:
        # 1. Setup Patient A
        patient_a_signup = await client.post("/auth/signup", json={
            "email": "m8_patient_a@healthsync.io",
            "password": "Password123!",
            "name": "Patient Alpha",
            "age": 32,
            "gender": "Female",
            "phone": "+91 91234 56780"
        })
        assert patient_a_signup.status_code == 201
        token_patient_a = patient_a_signup.json()["access_token"]
        headers_patient_a = {"Authorization": f"Bearer {token_patient_a}"}

        # Setup Patient B
        patient_b_signup = await client.post("/auth/signup", json={
            "email": "m8_patient_b@healthsync.io",
            "password": "Password123!",
            "name": "Patient Beta",
            "age": 45,
            "gender": "Male",
            "phone": "+91 91234 56781"
        })
        assert patient_b_signup.status_code == 201
        token_patient_b = patient_b_signup.json()["access_token"]
        headers_patient_b = {"Authorization": f"Bearer {token_patient_b}"}

        # 2. Login Doctor 1 (Dr. Vikram Rao)
        doc1_login = await client.post("/doctor/login", json={
            "email": "dr.vikram@healthsync.io",
            "password": "DoctorSync2026!"
        })
        assert doc1_login.status_code == 200
        token_doc1 = doc1_login.json()["access_token"]
        doc1_id = doc1_login.json()["doctor"]["id"]
        headers_doc1 = {"Authorization": f"Bearer {token_doc1}"}

        # Onboard Doctor 2 for cross-doctor authorization testing
        invite_res = await client.post("/doctor/invite", json={
            "email": "dr.kavita.m8@healthsync.io",
            "name": "Dr. Kavita Nair",
            "specialization": "Neurologist",
            "hospital": "Manipal Hospital",
            "location": "Bengaluru"
        })
        assert invite_res.status_code == 201
        invite_token = invite_res.json()["invitation_token"]

        accept_res = await client.post(f"/doctor/invite/{invite_token}/accept", json={
            "password": "DoctorSync2026!",
            "confirm_password": "DoctorSync2026!",
            "phone": "+91 99887 76655"
        })
        assert accept_res.status_code == 200
        token_doc2 = accept_res.json()["access_token"]
        doc2_id = accept_res.json()["doctor"]["id"]
        headers_doc2 = {"Authorization": f"Bearer {token_doc2}"}

        # 3. Patient A requests an appointment with Doctor 1
        future_date = (date.today() + timedelta(days=7)).isoformat()
        future_date_2 = (date.today() + timedelta(days=8)).isoformat()
        future_date_3 = (date.today() + timedelta(days=9)).isoformat()

        req_payload = {
            "doctorId": doc1_id,
            "appointmentDate": future_date,
            "appointmentTime": "10:30 AM",
            "reason": "Severe hypertension and palpitations"
        }
        res_create = await client.post("/appointments", json=req_payload, headers=headers_patient_a)
        assert res_create.status_code == 201
        appt1 = res_create.json()
        appt1_id = appt1["id"]
        assert appt1["status"] == "PENDING"
        assert appt1["doctor_id"] == doc1_id
        assert appt1["patient_name"] == "Patient Alpha"

        # 4. Validation: Invalid/Past Date Rejected
        past_res = await client.post("/appointments", json={
            "doctorId": doc1_id,
            "appointmentDate": "2020-01-01",
            "appointmentTime": "11:00 AM",
            "reason": "Test past date"
        }, headers=headers_patient_a)
        assert past_res.status_code == 400

        # 5. Validation: Non-existent doctor
        fake_doc_res = await client.post("/appointments", json={
            "doctorId": "non_existent_doctor_id_9999",
            "appointmentDate": future_date,
            "appointmentTime": "11:00 AM",
            "reason": "Test fake doctor"
        }, headers=headers_patient_a)
        assert fake_doc_res.status_code == 404

        # 6. Patient A lists appointments -> Sees appt1
        pat_list = await client.get("/appointments", headers=headers_patient_a)
        assert pat_list.status_code == 200
        pat_appts = pat_list.json()
        assert any(a["id"] == appt1_id and a["status"] == "PENDING" for a in pat_appts)

        # 7. Patient B cannot see Patient A's appointments
        pat_b_list = await client.get("/appointments", headers=headers_patient_b)
        assert pat_b_list.status_code == 200
        assert not any(a["id"] == appt1_id for a in pat_b_list.json())

        # 8. Doctor 1 checks appointments and stats
        doc1_appts = await client.get("/doctor/appointments", headers=headers_doc1)
        assert doc1_appts.status_code == 200
        assert any(a["id"] == appt1_id and a["status"] == "PENDING" for a in doc1_appts.json())

        doc1_stats = await client.get("/doctor/appointments/stats", headers=headers_doc1)
        assert doc1_stats.status_code == 200
        assert doc1_stats.json()["pending_requests"] >= 1

        # 9. Authorization: Doctor 2 CANNOT accept Doctor 1's appointment
        doc2_steal = await client.patch(f"/appointments/{appt1_id}/accept", headers=headers_doc2)
        assert doc2_steal.status_code == 403

        # 10. Patient CANNOT accept appointment
        pat_accept = await client.patch(f"/appointments/{appt1_id}/accept", headers=headers_patient_a)
        assert pat_accept.status_code in [401, 403]

        # 11. Doctor 1 ACCEPTS the appointment
        doc1_accept = await client.patch(f"/appointments/{appt1_id}/accept", headers=headers_doc1)
        assert doc1_accept.status_code == 200
        assert doc1_accept.json()["status"] == "ACCEPTED"

        # 12. Patient A now sees status = ACCEPTED
        pat_list_after_accept = await client.get("/appointments", headers=headers_patient_a)
        assert any(a["id"] == appt1_id and a["status"] == "ACCEPTED" for a in pat_list_after_accept.json())

        # 13. Double Booking Conflict: Patient B tries to book SAME doctor, date, and time
        double_book_res = await client.post("/appointments", json={
            "doctorId": doc1_id,
            "appointmentDate": future_date,
            "appointmentTime": "10:30 AM",
            "reason": "Patient B wanting same slot"
        }, headers=headers_patient_b)
        assert double_book_res.status_code == 409

        # 14. Cancellation flow: Patient A creates another request, then cancels it
        res_create_2 = await client.post("/appointments", json={
            "doctorId": doc1_id,
            "appointmentDate": future_date_2,
            "appointmentTime": "02:00 PM",
            "reason": "Follow-up check"
        }, headers=headers_patient_a)
        assert res_create_2.status_code == 201
        appt2_id = res_create_2.json()["id"]

        # Patient B CANNOT cancel Patient A's appointment
        pat_b_cancel = await client.patch(f"/appointments/{appt2_id}/cancel", headers=headers_patient_b)
        assert pat_b_cancel.status_code == 404

        # Patient A cancels appointment 2
        pat_a_cancel = await client.patch(f"/appointments/{appt2_id}/cancel", headers=headers_patient_a)
        assert pat_a_cancel.status_code == 200
        assert pat_a_cancel.json()["status"] == "CANCELLED"

        # 15. Rejection flow: Patient A creates request 3, Doctor 1 rejects with clinical reason
        res_create_3 = await client.post("/appointments", json={
            "doctorId": doc1_id,
            "appointmentDate": future_date_3,
            "appointmentTime": "04:30 PM",
            "reason": "Evening consultation request"
        }, headers=headers_patient_a)
        assert res_create_3.status_code == 201
        appt3_id = res_create_3.json()["id"]

        doc1_reject = await client.patch(f"/appointments/{appt3_id}/reject", json={
            "doctorResponse": "Attending emergency surgical duty at requested hour."
        }, headers=headers_doc1)
        assert doc1_reject.status_code == 200
        assert doc1_reject.json()["status"] == "REJECTED"
        assert "surgical duty" in doc1_reject.json()["doctor_response"]

        # Patient sees REJECTED and the doctor reason
        pat_list_after_reject = await client.get("/appointments", headers=headers_patient_a)
        appt3_check = next(a for a in pat_list_after_reject.json() if a["id"] == appt3_id)
        assert appt3_check["status"] == "REJECTED"
        assert "surgical duty" in (appt3_check.get("doctor_response") or appt3_check.get("doctorResponse"))

        # 16. Doctor completes appointment 1
        doc1_complete = await client.patch(f"/appointments/{appt1_id}/complete", headers=headers_doc1)
        assert doc1_complete.status_code == 200
        assert doc1_complete.json()["status"] == "COMPLETED"
