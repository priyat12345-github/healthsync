import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.database import db_manager

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    # Reset mock database documents if in mock mode
    if db_manager.is_mock and hasattr(db_manager.db, "collections"):
        db_manager.db.collections.clear()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_health_endpoint():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        response = await client.get("/")
        assert response.status_code == 200
        data = response.json()
        assert "HealthSync" in data["app"]
        assert "medical_disclaimer" in data

@pytest.mark.anyio
async def test_signup_success():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        payload = {
            "name": "Jane Doe",
            "email": "janedoe@example.com",
            "password": "SecurePassword123",
            "age": 28,
            "gender": "Female",
            "phone": "+1-555-0199"
        }
        response = await client.post("/auth/signup", json=payload)
        assert response.status_code == 201
        data = response.json()
        assert "access_token" in data
        assert data["token_type"] == "bearer"
        assert data["user"]["email"] == "janedoe@example.com"
        assert data["user"]["name"] == "Jane Doe"
        assert "password_hash" not in data["user"]

@pytest.mark.anyio
async def test_signup_duplicate_email():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        payload = {
            "name": "Jane Doe",
            "email": "janedoe@example.com",
            "password": "SecurePassword123"
        }
        # First signup
        res1 = await client.post("/auth/signup", json=payload)
        assert res1.status_code == 201

        # Duplicate signup
        res2 = await client.post("/auth/signup", json=payload)
        assert res2.status_code == 400
        assert "already exists" in res2.json()["detail"]

@pytest.mark.anyio
async def test_login_success_and_me_profile():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # Signup
        await client.post("/auth/signup", json={
            "name": "John Smith",
            "email": "johnsmith@example.com",
            "password": "Password456!",
            "age": 42
        })

        # Login
        login_res = await client.post("/auth/login", json={
            "email": "johnsmith@example.com",
            "password": "Password456!"
        })
        assert login_res.status_code == 200
        token = login_res.json()["access_token"]
        assert token

        # Fetch Profile using Token
        me_res = await client.get("/auth/me", headers={"Authorization": f"Bearer {token}"})
        assert me_res.status_code == 200
        profile = me_res.json()
        assert profile["email"] == "johnsmith@example.com"
        assert profile["name"] == "John Smith"
        assert profile["age"] == 42

@pytest.mark.anyio
async def test_login_invalid_password():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        await client.post("/auth/signup", json={
            "name": "Alice",
            "email": "alice@example.com",
            "password": "CorrectPassword"
        })

        # Wrong password
        res = await client.post("/auth/login", json={
            "email": "alice@example.com",
            "password": "WrongPassword"
        })
        assert res.status_code == 401
        assert "Invalid email or password" in res.json()["detail"]
