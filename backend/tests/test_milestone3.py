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
async def test_milestone3_complete_suite():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Create User A and User B
        user_a = {
            "name": "Sarah Connor",
            "email": "sarah.c@example.com",
            "password": "Password123!",
            "age": 32,
            "gender": "Female",
            "phone": "+1-555-1122"
        }
        user_b = {
            "name": "John Connor",
            "email": "john.c@example.com",
            "password": "Password456!",
            "age": 18,
            "gender": "Male",
            "phone": "+1-555-3344"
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
        # TEST 1 & TEST 7: AUTHENTICATION CHECK / LOGOUT (401 when no token)
        # -------------------------------------------------------------
        unauth_post = await client.post("/chat", json={"message": "What is a fever?"})
        assert unauth_post.status_code == 401

        unauth_history = await client.get("/chat/history")
        assert unauth_history.status_code == 401

        # -------------------------------------------------------------
        # TEST 10: EMPTY MESSAGE VALIDATION (422)
        # -------------------------------------------------------------
        empty_res1 = await client.post("/chat", json={"message": ""}, headers=headers_a)
        assert empty_res1.status_code == 422

        empty_res2 = await client.post("/chat", json={"message": "    "}, headers=headers_a)
        assert empty_res2.status_code == 422

        # -------------------------------------------------------------
        # TEST 2: BASIC QUESTION (User A asks "What is a fever?")
        # -------------------------------------------------------------
        mock_response_1 = {
            "response": "A fever is a temporary increase in body temperature, often due to an illness.",
            "is_emergency": False,
            "provider": "gemini"
        }

        with patch("app.services.ai_service.ai_service.generate_response", return_value=mock_response_1) as mock_ai:
            chat_res_1 = await client.post(
                "/chat",
                json={"message": "What is a fever?"},
                headers=headers_a
            )
            assert chat_res_1.status_code == 200
            data_1 = chat_res_1.json()
            assert "A fever is a temporary increase" in data_1["response"]
            assert data_1["session_id"] is not None
            session_1_id = data_1["session_id"]
            assert data_1["user_message"]["message"] == "What is a fever?"
            assert data_1["ai_message"]["role"] == "assistant"

        # -------------------------------------------------------------
        # TEST 3: FOLLOW-UP QUESTION WITH CONTEXT
        # -------------------------------------------------------------
        mock_response_2 = {
            "response": "Common causes of fever include viral infections like the cold or flu, and bacterial infections.",
            "is_emergency": False,
            "provider": "gemini"
        }

        with patch("app.services.ai_service.ai_service.generate_response", return_value=mock_response_2) as mock_ai:
            chat_res_2 = await client.post(
                "/chat",
                json={"message": "What are common causes?", "session_id": session_1_id},
                headers=headers_a
            )
            assert chat_res_2.status_code == 200
            data_2 = chat_res_2.json()
            assert data_2["session_id"] == session_1_id
            # Verify AI was invoked with history context
            mock_ai.assert_called_once()
            args, kwargs = mock_ai.call_args
            history_arg = args[1]
            assert len(history_arg) >= 2
            assert history_arg[0]["content"] == "What is a fever?"

        # -------------------------------------------------------------
        # TEST 4: CHAT HISTORY (GET /chat/history)
        # -------------------------------------------------------------
        history_res_a = await client.get("/chat/history", headers=headers_a)
        assert history_res_a.status_code == 200
        sessions_a = history_res_a.json()
        assert len(sessions_a) >= 1
        assert any(s["id"] == session_1_id for s in sessions_a)

        # -------------------------------------------------------------
        # TEST 5: NEW CHAT (Second independent session for User A)
        # -------------------------------------------------------------
        mock_response_3 = {
            "response": "Drinking plenty of fluids helps prevent dehydration.",
            "is_emergency": False,
            "provider": "gemini"
        }

        with patch("app.services.ai_service.ai_service.generate_response", return_value=mock_response_3):
            chat_res_3 = await client.post(
                "/chat",
                json={"message": "How to stay hydrated?"},
                headers=headers_a
            )
            assert chat_res_3.status_code == 200
            session_2_id = chat_res_3.json()["session_id"]
            assert session_2_id != session_1_id

        # Verify history now contains both sessions
        updated_history_a = await client.get("/chat/history", headers=headers_a)
        session_ids_a = [s["id"] for s in updated_history_a.json()]
        assert session_1_id in session_ids_a
        assert session_2_id in session_ids_a

        # -------------------------------------------------------------
        # TEST 6: CHAT SIDEBAR (GET /chat/{session_id})
        # -------------------------------------------------------------
        sess_messages = await client.get(f"/chat/{session_1_id}", headers=headers_a)
        assert sess_messages.status_code == 200
        msgs = sess_messages.json()
        assert len(msgs) == 4  # 2 user messages, 2 AI messages
        assert msgs[0]["role"] == "user"
        assert msgs[0]["message"] == "What is a fever?"
        assert msgs[1]["role"] == "assistant"

        # -------------------------------------------------------------
        # TEST 8: USER ISOLATION
        # -------------------------------------------------------------
        # User B should have empty chat history initially
        history_b = await client.get("/chat/history", headers=headers_b)
        assert history_b.status_code == 200
        assert len(history_b.json()) == 0

        # User B attempting to view User A's session messages -> 403 Forbidden
        forbidden_view = await client.get(f"/chat/{session_1_id}", headers=headers_b)
        assert forbidden_view.status_code == 403

        # User B attempting to post message into User A's session -> 403 Forbidden
        forbidden_post = await client.post(
            "/chat",
            json={"message": "Hacking session", "session_id": session_1_id},
            headers=headers_b
        )
        assert forbidden_post.status_code == 403

        # User B attempting to delete User A's session -> 403 Forbidden
        forbidden_del = await client.delete(f"/chat/{session_1_id}", headers=headers_b)
        assert forbidden_del.status_code == 403

        # -------------------------------------------------------------
        # TEST 9: DELETE CHAT (User A deletes their conversation)
        # -------------------------------------------------------------
        delete_res = await client.delete(f"/chat/{session_2_id}", headers=headers_a)
        assert delete_res.status_code == 200

        # Session 2 should now return 404
        get_deleted = await client.get(f"/chat/{session_2_id}", headers=headers_a)
        assert get_deleted.status_code == 404

        # Session 2 no longer in User A's history
        history_after_del = await client.get("/chat/history", headers=headers_a)
        remaining_ids = [s["id"] for s in history_after_del.json()]
        assert session_2_id not in remaining_ids
        assert session_1_id in remaining_ids

        # -------------------------------------------------------------
        # TEST 11: AI FAILURE HANDLING (Friendly 503, no fake responses)
        # -------------------------------------------------------------
        with patch("app.services.ai_service.ai_service.generate_response", side_effect=AIServiceError("HealthSync AI is currently unavailable. Please try again in a few moments.")):
            ai_fail_res = await client.post(
                "/chat",
                json={"message": "Tell me about headache"},
                headers=headers_a
            )
            assert ai_fail_res.status_code == 503
            detail = ai_fail_res.json()["detail"]
            assert "HealthSync AI is currently unavailable" in detail

        # -------------------------------------------------------------
        # TEST 12: INVALID TOKEN (401 Unauthorized)
        # -------------------------------------------------------------
        invalid_headers = {"Authorization": "Bearer invalid.jwt.token.here"}
        invalid_res = await client.get("/chat/history", headers=invalid_headers)
        assert invalid_res.status_code == 401

        # -------------------------------------------------------------
        # BONUS: EMERGENCY SCREENING GUARDRAIL TEST
        # -------------------------------------------------------------
        # Real emergency keywords trigger emergency alert without needing external LLM
        emerg_res = await client.post(
            "/chat",
            json={"message": "I have severe crushing chest pain and difficulty breathing"},
            headers=headers_a
        )
        assert emerg_res.status_code == 200
        emerg_data = emerg_res.json()
        assert emerg_data["is_emergency"] is True
        assert "URGENT MEDICAL WARNING" in emerg_data["response"]
