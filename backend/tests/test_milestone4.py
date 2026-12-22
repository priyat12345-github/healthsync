import pytest
from httpx import AsyncClient, ASGITransport
from unittest.mock import patch
from app.main import app
from app.database import db_manager
from app.services.ai_service import AIServiceError

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_milestone4_complete_suite():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Create User A and User B for isolation testing
        user_a = {
            "name": "David Miller",
            "email": "david.m@example.com",
            "password": "Password123!",
            "age": 28,
            "gender": "Male",
            "phone": "+1-555-4455"
        }
        user_b = {
            "name": "Emily Clark",
            "email": "emily.c@example.com",
            "password": "Password789!",
            "age": 34,
            "gender": "Female",
            "phone": "+1-555-6677"
        }

        res_a = await client.post("/auth/signup", json=user_a)
        assert res_a.status_code == 201
        token_a = res_a.json()["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        res_b = await client.post("/auth/signup", json=user_b)
        assert res_b.status_code == 201
        token_b = res_b.json()["access_token"]
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # -------------------------------------------------------------
        # TEST 1 & TEST 12: LOGGED OUT / INVALID JWT (401 Unauthorized)
        # -------------------------------------------------------------
        unauth_post = await client.post("/symptoms/analyze", json={
            "symptoms": "Headache and fatigue",
            "duration": "2 days"
        })
        assert unauth_post.status_code == 401

        unauth_history = await client.get("/symptoms/history")
        assert unauth_history.status_code == 401

        invalid_headers = {"Authorization": "Bearer invalid.jwt.token"}
        invalid_res = await client.get("/symptoms/history", headers=invalid_headers)
        assert invalid_res.status_code == 401

        # -------------------------------------------------------------
        # TEST 3: SUBMIT EMPTY SYMPTOMS (422 Unprocessable Entity)
        # -------------------------------------------------------------
        empty_symptoms_res = await client.post(
            "/symptoms/analyze",
            json={"symptoms": "", "duration": "2 days"},
            headers=headers_a
        )
        assert empty_symptoms_res.status_code == 422

        missing_duration_res = await client.post(
            "/symptoms/analyze",
            json={"symptoms": "Headache", "duration": ""},
            headers=headers_a
        )
        assert missing_duration_res.status_code == 422

        # -------------------------------------------------------------
        # TEST 4: SUBMIT VALID SYMPTOMS (AI Analysis returned)
        # -------------------------------------------------------------
        mock_analysis_1 = {
            "possible_conditions": [
                {
                    "name": "Tension-type headache",
                    "reason": "Commonly manifests as mild-to-moderate generalized head pressure and fatigue."
                },
                {
                    "name": "Dehydration headache",
                    "reason": "Insufficient fluid intake can cause headaches accompanied by tiredness."
                }
            ],
            "severity": "Low",
            "guidance": [
                "Drink 16 to 24 ounces of water or electrolyte fluids.",
                "Rest in a quiet, dimly lit room.",
                "Ensure consistent sleep and avoid prolonged screen time."
            ],
            "warning_signs": [
                "Sudden explosive thunderclap headache",
                "Stiff neck with elevated fever",
                "Visual disturbances or focal weakness"
            ],
            "medical_attention": "Consider consulting a healthcare provider if headaches become frequent or severe."
        }

        with patch("app.services.ai_service.ai_service.analyze_symptoms_structured", return_value=mock_analysis_1):
            valid_payload = {
                "age": 28,
                "gender": "Male",
                "symptoms": "Headache, fatigue and mild neck tension",
                "duration": "2 days",
                "additional_info": "Noticeable after working on computer screens."
            }
            res_analysis = await client.post("/symptoms/analyze", json=valid_payload, headers=headers_a)
            assert res_analysis.status_code == 200
            data_1 = res_analysis.json()

            assert data_1["id"] is not None
            record_1_id = data_1["id"]
            assert data_1["user_id"] is not None
            assert data_1["symptoms"] == valid_payload["symptoms"]
            assert data_1["duration"] == "2 days"
            assert data_1["analysis"]["severity"] == "Low"
            assert len(data_1["analysis"]["possible_conditions"]) == 2
            assert data_1["analysis"]["possible_conditions"][0]["name"] == "Tension-type headache"
            assert len(data_1["analysis"]["guidance"]) == 3
            assert len(data_1["analysis"]["warning_signs"]) == 3
            assert "educational purposes only" in data_1["disclaimer"].lower()

        # -------------------------------------------------------------
        # TEST 5 & TEST 6: AI SERVICE UNAVAILABLE / MALFORMED (Friendly 503 error)
        # -------------------------------------------------------------
        with patch("app.services.ai_service.ai_service.analyze_symptoms_structured", side_effect=AIServiceError("Unable to analyze symptoms right now. Please try again.")):
            fail_res = await client.post(
                "/symptoms/analyze",
                json={"symptoms": "Stomach cramp", "duration": "1 day"},
                headers=headers_a
            )
            assert fail_res.status_code == 503
            assert "Unable to analyze symptoms right now" in fail_res.json()["detail"]

        # -------------------------------------------------------------
        # TEST 7 & TEST 8: VIEW PREVIOUS ANALYSES (GET /symptoms/history)
        # -------------------------------------------------------------
        # Create a second analysis for User A
        mock_analysis_2 = {
            "possible_conditions": [
                {
                    "name": "Mild Upper Respiratory Infection",
                    "reason": "Fever and sore throat correlate with viral infections."
                }
            ],
            "severity": "Moderate",
            "guidance": ["Stay hydrated", "Get adequate rest"],
            "warning_signs": ["Fever lasting over 72 hours", "Difficulty breathing"],
            "medical_attention": "Consult a doctor if fever exceeds 102 F or persists beyond 3 days."
        }

        with patch("app.services.ai_service.ai_service.analyze_symptoms_structured", return_value=mock_analysis_2):
            res_analysis_2 = await client.post(
                "/symptoms/analyze",
                json={"symptoms": "Fever and sore throat", "duration": "3 days"},
                headers=headers_a
            )
            assert res_analysis_2.status_code == 200
            record_2_id = res_analysis_2.json()["id"]

        history_res_a = await client.get("/symptoms/history", headers=headers_a)
        assert history_res_a.status_code == 200
        records_a = history_res_a.json()
        assert len(records_a) == 2
        history_ids = [r["id"] for r in records_a]
        assert record_1_id in history_ids
        assert record_2_id in history_ids

        # -------------------------------------------------------------
        # SINGLE RECORD RETRIEVAL (GET /symptoms/{record_id})
        # -------------------------------------------------------------
        single_res = await client.get(f"/symptoms/{record_1_id}", headers=headers_a)
        assert single_res.status_code == 200
        assert single_res.json()["id"] == record_1_id
        assert single_res.json()["symptoms"] == "Headache, fatigue and mild neck tension"

        # -------------------------------------------------------------
        # TEST 9: USER ISOLATION (User B tries to access User A's record) -> 403 Forbidden
        # -------------------------------------------------------------
        history_b = await client.get("/symptoms/history", headers=headers_b)
        assert history_b.status_code == 200
        assert len(history_b.json()) == 0  # User B has no records

        forbidden_view = await client.get(f"/symptoms/{record_1_id}", headers=headers_b)
        assert forbidden_view.status_code == 403

        # -------------------------------------------------------------
        # TEST 10: USER B TRIES TO DELETE USER A'S RECORD -> 403 Forbidden
        # -------------------------------------------------------------
        forbidden_del = await client.delete(f"/symptoms/{record_1_id}", headers=headers_b)
        assert forbidden_del.status_code == 403

        # -------------------------------------------------------------
        # TEST 11: USER A DELETES OWN RECORD -> 200 OK & REMOVED
        # -------------------------------------------------------------
        delete_res = await client.delete(f"/symptoms/{record_2_id}", headers=headers_a)
        assert delete_res.status_code == 200

        # Verify record 2 is 404 now
        get_deleted = await client.get(f"/symptoms/{record_2_id}", headers=headers_a)
        assert get_deleted.status_code == 404

        # Verify history for User A only has record 1 now
        history_after_del = await client.get("/symptoms/history", headers=headers_a)
        remaining_ids = [r["id"] for r in history_after_del.json()]
        assert record_2_id not in remaining_ids
        assert record_1_id in remaining_ids

        # -------------------------------------------------------------
        # TEST 15: REGRESSION CHECK - CHAT & AUTH STILL WORK 100%
        # -------------------------------------------------------------
        # Check auth
        me_res = await client.get("/auth/me", headers=headers_a)
        assert me_res.status_code == 200
        assert me_res.json()["name"] == "David Miller"

        # Check chat
        mock_chat = {
            "response": "Drinking plenty of fluids helps.",
            "is_emergency": False,
            "provider": "gemini"
        }
        with patch("app.services.ai_service.ai_service.generate_response", return_value=mock_chat):
            chat_res = await client.post("/chat", json={"message": "How much water to drink?"}, headers=headers_a)
            assert chat_res.status_code == 200
            assert "session_id" in chat_res.json()
