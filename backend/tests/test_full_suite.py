import pytest
from datetime import date, timedelta
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.database import db_manager

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_complete_platform_flow():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Signup & Login
        signup_res = await client.post("/auth/signup", json={
            "name": "Sarah Connor",
            "email": "sarah.connor@example.com",
            "password": "Password123!",
            "age": 34,
            "gender": "Female"
        })
        assert signup_res.status_code == 201
        token = signup_res.json()["access_token"]
        headers = {"Authorization": f"Bearer {token}"}

        # 2. AI Chatbot
        from unittest.mock import patch
        mock_ai_data = {
            "response": "A headache and mild fever can often indicate a common viral infection. Ensure adequate hydration.",
            "is_emergency": False,
            "provider": "gemini"
        }
        with patch("app.services.ai_service.ai_service.generate_response", return_value=mock_ai_data):
            chat_res = await client.post("/chat", json={
                "message": "I have had a headache and mild fever for 2 days. What should I do?"
            }, headers=headers)
            assert chat_res.status_code == 200
            chat_data = chat_res.json()
            assert "session_id" in chat_data
            assert "ai_message" in chat_data
            assert len(chat_data["ai_message"]["text"]) > 20

        # 3. Symptom Analysis
        mock_sym_analysis = {
            "possible_conditions": [
                {"name": "Acute Viral Pharyngitis", "reason": "Fever, dry cough, and sore throat"}
            ],
            "severity": "Moderate",
            "guidance": ["Stay hydrated", "Rest"],
            "warning_signs": ["Fever over 103F"],
            "medical_attention": "Consult a doctor if symptoms persist."
        }
        with patch("app.services.ai_service.ai_service.analyze_symptoms_structured", return_value=mock_sym_analysis):
            symptom_res = await client.post("/symptoms/analyze", json={
                "symptoms": "Fever, dry cough, sore throat",
                "duration": "3 days",
                "age": 34,
                "gender": "Female"
            }, headers=headers)
            assert symptom_res.status_code == 200
            sym_data = symptom_res.json()
            assert sym_data["severity"] in ["Low", "Moderate", "High"]
            assert len(sym_data["possible_causes"]) > 0
            assert sym_data["doctor_consultation_advised"] is True

        # 4. Doctors & Hospitals
        docs_res = await client.get("/doctors")
        assert docs_res.status_code == 200
        doctors = docs_res.json()
        assert len(doctors) > 0
        first_doc = doctors[0]

        hosps_res = await client.get("/hospitals")
        assert hosps_res.status_code == 200
        hospitals = hosps_res.json()
        assert len(hospitals) > 0
        first_hosp = hospitals[0]

        # 5. Appointment Booking & Conflict Prevention
        appt_payload = {
            "doctor_id": first_doc["id"],
            "hospital_id": first_hosp["id"],
            "date": (date.today() + timedelta(days=5)).isoformat(),
            "time": "10:00 AM",
            "reason": "Routine clinical checkup"
        }
        book_res = await client.post("/appointments", json=appt_payload, headers=headers)
        assert book_res.status_code == 201
        appt_data = book_res.json()
        assert appt_data["status"] in ["Confirmed", "PENDING", "Pending"]

        # Try to double book same doctor & slot -> Expect 409 Conflict
        conflict_res = await client.post("/appointments", json=appt_payload, headers=headers)
        assert conflict_res.status_code == 409
        assert "already booked" in conflict_res.json()["detail"].lower()

        # 6. Medical Report Upload & OCR
        report_content = (
            b"LABORATORY TEST REPORT\n"
            b"Patient: Sarah Connor\n"
            b"Hemoglobin: 11.2 g/dL (Reference: 12.0 - 16.5)\n"
            b"Fasting Blood Glucose: 115 mg/dL (Reference: 70 - 99)\n"
        )
        files = {"file": ("blood_work.txt", report_content, "text/plain")}
        report_res = await client.post("/reports/upload", files=files, headers=headers)
        assert report_res.status_code == 200
        rep_data = report_res.json()
        assert len(rep_data["findings"]) >= 1
        assert rep_data["abnormal_count"] >= 1
        assert "educational purposes" in rep_data["disclaimer"].lower()

        # 7. Surgery Care & Post-Surgery Monitoring
        surgery_res = await client.post("/surgery", json={
            "surgery_type": "Knee Arthroscopy",
            "surgery_date": (date.today() + timedelta(days=10)).isoformat(),
            "doctor_name": first_doc["name"],
            "hospital_name": first_hosp["name"],
            "doctor_instructions": "Fast after midnight before surgery. Keep knee elevated."
        }, headers=headers)
        assert surgery_res.status_code == 201
        surg_data = surgery_res.json()
        surg_id = surg_data["id"]

        # Log daily vitals
        log_res = await client.post(f"/surgery/{surg_id}/health-log", json={
            "pain_level": 4,
            "temperature": 98.6,
            "symptoms": ["Mild swelling"],
            "medication_taken": True,
            "recovery_notes": "Able to walk with crutches comfortably."
        }, headers=headers)
        assert log_res.status_code == 201

        # 8. Dashboard Overview
        dash_res = await client.get("/dashboard", headers=headers)
        assert dash_res.status_code == 200
        dash_data = dash_res.json()
        assert dash_data["stats"]["total_appointments"] >= 1
        assert dash_data["stats"]["medical_reports_count"] >= 1
        assert dash_data["active_surgery"] is not None
