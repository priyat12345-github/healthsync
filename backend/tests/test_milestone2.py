import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.database import db_manager, get_user_collection
from app.utils.security import create_access_token
from datetime import timedelta

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_milestone2_complete_flow():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # TEST 1 & TEST 9: Create User A and User B to verify user isolation and login
        user_a_data = {
            "name": "Alice Johnson",
            "email": "alice.j@example.com",
            "password": "Password123!",
            "age": 29,
            "gender": "Female",
            "phone": "+1-555-0101"
        }
        user_b_data = {
            "name": "Bob Vance",
            "email": "bob.v@example.com",
            "password": "Password456!",
            "age": 45,
            "gender": "Male",
            "phone": "+1-555-0202"
        }

        # Signup User A
        res_a = await client.post("/auth/signup", json=user_a_data)
        assert res_a.status_code == 201
        token_a = res_a.json()["access_token"]
        headers_a = {"Authorization": f"Bearer {token_a}"}

        # Signup User B
        res_b = await client.post("/auth/signup", json=user_b_data)
        assert res_b.status_code == 201
        token_b = res_b.json()["access_token"]
        headers_b = {"Authorization": f"Bearer {token_b}"}

        # TEST 1: Login User A with credentials
        login_res = await client.post("/auth/login", json={
            "email": user_a_data["email"],
            "password": user_a_data["password"]
        })
        assert login_res.status_code == 200
        assert "access_token" in login_res.json()
        assert login_res.json()["user"]["name"] == "Alice Johnson"

        # TEST 2 & TEST 4: GET /auth/me returns User A's data (used by Dashboard and Profile)
        me_res_a = await client.get("/auth/me", headers=headers_a)
        assert me_res_a.status_code == 200
        profile_a = me_res_a.json()
        assert profile_a["name"] == "Alice Johnson"
        assert profile_a["email"] == "alice.j@example.com"
        assert profile_a["age"] == 29
        assert profile_a["gender"] == "Female"
        assert profile_a["phone"] == "+1-555-0101"
        assert "password" not in profile_a
        assert "password_hash" not in profile_a

        # TEST 3: Protected route fails when unauthenticated (No token provided)
        unauth_res = await client.get("/auth/me")
        assert unauth_res.status_code == 401
        assert "missing or invalid" in unauth_res.json()["detail"].lower()

        # TEST 5 & TEST 6: EDIT PROFILE (PUT /auth/profile) and Database verification
        update_payload = {
            "name": "Alice M. Johnson",
            "age": 30,
            "gender": "Female",
            "phone": "+1-555-9999"
        }
        update_res = await client.put("/auth/profile", json=update_payload, headers=headers_a)
        assert update_res.status_code == 200
        updated_profile = update_res.json()
        assert updated_profile["name"] == "Alice M. Johnson"
        assert updated_profile["age"] == 30
        assert updated_profile["phone"] == "+1-555-9999"

        # Verify change persists in database
        users_col = get_user_collection()
        user_in_db = await users_col.find_one({"email": "alice.j@example.com"})
        assert user_in_db is not None
        assert user_in_db["name"] == "Alice M. Johnson"
        assert user_in_db["age"] == 30
        assert user_in_db["phone"] == "+1-555-9999"

        # Subsequent GET /auth/me reflects the updated data
        refreshed_me = await client.get("/auth/me", headers=headers_a)
        assert refreshed_me.status_code == 200
        assert refreshed_me.json()["name"] == "Alice M. Johnson"
        assert refreshed_me.json()["age"] == 30

        # Profile validation: Age must be between 1 and 120
        invalid_age_res = await client.put("/auth/profile", json={"age": 150}, headers=headers_a)
        assert invalid_age_res.status_code == 422  # Pydantic validation error

        # Profile validation: Name length min 2
        invalid_name_res = await client.put("/auth/profile", json={"name": "A"}, headers=headers_a)
        assert invalid_name_res.status_code == 422

        # TEST 8: Expired / Invalid token returns 401
        expired_token = create_access_token(
            {"sub": profile_a["id"], "email": profile_a["email"]},
            expires_delta=timedelta(seconds=-10)
        )
        expired_res = await client.get("/auth/me", headers={"Authorization": f"Bearer {expired_token}"})
        assert expired_res.status_code == 401

        # Tampered / Invalid token returns 401
        tampered_res = await client.get("/auth/me", headers={"Authorization": "Bearer invalid.fake.token"})
        assert tampered_res.status_code == 401

        # TEST 9: USER ISOLATION
        # User B accessing /auth/me sees only User B's profile
        me_res_b = await client.get("/auth/me", headers=headers_b)
        assert me_res_b.status_code == 200
        profile_b = me_res_b.json()
        assert profile_b["name"] == "Bob Vance"
        assert profile_b["email"] == "bob.v@example.com"
        assert profile_b["id"] != profile_a["id"]

        # User A's update did NOT touch User B
        assert profile_b["name"] == "Bob Vance"
        assert profile_b["age"] == 45
