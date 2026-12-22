import pytest
from httpx import AsyncClient, ASGITransport
from app.main import app
from app.database import db_manager

@pytest.fixture(autouse=True)
async def setup_db():
    await db_manager.connect()
    yield
    await db_manager.close()

@pytest.mark.anyio
async def test_doctor_discovery():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Fetch all doctors
        res = await ac.get("/doctors")
        assert res.status_code == 200
        doctors = res.json()
        assert len(doctors) >= 10
        assert any(d["location"] == "Bengaluru" for d in doctors)
        assert any(d["location"] == "Shivamogga" for d in doctors)
        assert any(d["location"] == "Mysuru" for d in doctors)

        # 2. Filter by specialization
        res_cardio = await ac.get("/doctors?specialization=Cardiologist")
        assert res_cardio.status_code == 200
        cardio_docs = res_cardio.json()
        assert len(cardio_docs) >= 3
        for d in cardio_docs:
            assert "Cardiologist" in d["specialization"]

        # 3. Filter by location
        res_shivamogga = await ac.get("/doctors?location=Shivamogga")
        assert res_shivamogga.status_code == 200
        smg_docs = res_shivamogga.json()
        assert len(smg_docs) >= 5
        for d in smg_docs:
            assert "Shivamogga" in d["location"]

        # 4. Geolocation distance calculation
        # Bengaluru coordinates: lat=12.9716, lng=77.5946
        res_geo = await ac.get("/doctors?lat=12.9716&lng=77.5946")
        assert res_geo.status_code == 200
        geo_docs = res_geo.json()
        assert len(geo_docs) > 0
        assert geo_docs[0]["distance_km"] is not None
        # Closest doctor should have small distance (< 25 km)
        assert geo_docs[0]["distance_km"] < 25.0

        # 5. Helper endpoints
        res_specs = await ac.get("/doctors/specializations")
        assert res_specs.status_code == 200
        specs = res_specs.json()
        assert "Cardiologist" in specs
        assert "Dermatologist" in specs
        assert "General Physician" in specs

        res_locs = await ac.get("/doctors/locations")
        assert res_locs.status_code == 200
        locs = res_locs.json()
        assert "Bengaluru" in locs
        assert "Shivamogga" in locs
        assert "Mysuru" in locs

        # 6. Get doctor by ID
        doc_id = doctors[0]["id"]
        res_single = await ac.get(f"/doctors/{doc_id}")
        assert res_single.status_code == 200
        assert res_single.json()["id"] == doc_id

@pytest.mark.anyio
async def test_hospital_discovery():
    transport = ASGITransport(app=app)
    async with AsyncClient(transport=transport, base_url="http://test") as ac:
        # 1. Fetch all hospitals
        res = await ac.get("/hospitals")
        assert res.status_code == 200
        hospitals = res.json()
        assert len(hospitals) >= 8
        assert any(h["location"] == "Bengaluru" for h in hospitals)
        assert any(h["location"] == "Shivamogga" for h in hospitals)
        assert any(h["location"] == "Mysuru" for h in hospitals)

        # 2. Filter by location
        res_mysuru = await ac.get("/hospitals?location=Mysuru")
        assert res_mysuru.status_code == 200
        mys_hosp = res_mysuru.json()
        assert len(mys_hosp) >= 3
        for h in mys_hosp:
            assert "Mysuru" in h["location"]

        # 3. Filter by specialty
        res_spec = await ac.get("/hospitals?specialty=Cardiology")
        assert res_spec.status_code == 200
        cardio_hosp = res_spec.json()
        assert len(cardio_hosp) >= 3

        # 4. Geolocation distance
        res_geo = await ac.get("/hospitals?lat=13.9299&lng=75.5681")  # Shivamogga coordinates
        assert res_geo.status_code == 200
        geo_hosp = res_geo.json()
        assert len(geo_hosp) > 0
        assert geo_hosp[0]["distance_km"] is not None
        assert geo_hosp[0]["distance_km"] < 10.0  # Near Shivamogga center

        # 5. Helper endpoints
        res_specs = await ac.get("/hospitals/specialties")
        assert res_specs.status_code == 200
        assert "Cardiology" in res_specs.json()

        res_locs = await ac.get("/hospitals/locations")
        assert res_locs.status_code == 200
        assert "Bengaluru" in res_locs.json()

        # 6. Single hospital
        hosp_id = hospitals[0]["id"]
        res_single = await ac.get(f"/hospitals/{hosp_id}")
        assert res_single.status_code == 200
        assert res_single.json()["id"] == hosp_id
