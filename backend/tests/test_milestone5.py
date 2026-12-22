import pytest
import io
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
async def test_milestone5_complete_suite():
    async with AsyncClient(transport=ASGITransport(app=app), base_url="http://test") as client:
        # 1. Setup Patient A and Patient B
        user_a = {
            "name": "Alex Hunter",
            "email": "alex.hunter@example.com",
            "password": "Password123!",
            "age": 30,
            "gender": "Male"
        }
        user_b = {
            "name": "Sarah Connor",
            "email": "sarah.connor@example.com",
            "password": "Password789!",
            "age": 29,
            "gender": "Female"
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
        # TEST: UNAUTHENTICATED / INVALID JWT (401 Unauthorized)
        # -------------------------------------------------------------
        unauth_upload = await client.post("/reports/upload")
        assert unauth_upload.status_code == 401

        unauth_history = await client.get("/reports/history")
        assert unauth_history.status_code == 401

        bad_jwt = await client.get("/reports/history", headers={"Authorization": "Bearer bad.jwt.token"})
        assert bad_jwt.status_code == 401

        # -------------------------------------------------------------
        # TEST: INVALID FILE EXTENSION (400 Bad Request)
        # -------------------------------------------------------------
        invalid_file = ("report.docx", b"Document content here", "application/vnd.openxmlformats-officedocument")
        res_invalid = await client.post("/reports/upload", files={"file": invalid_file}, headers=headers_a)
        assert res_invalid.status_code == 400
        assert "Please upload a PDF, JPG, JPEG, or PNG" in res_invalid.json()["detail"]

        # -------------------------------------------------------------
        # TEST: EMPTY FILE (400 Bad Request)
        # -------------------------------------------------------------
        empty_file = ("empty_report.pdf", b"", "application/pdf")
        res_empty = await client.post("/reports/upload", files={"file": empty_file}, headers=headers_a)
        assert res_empty.status_code == 400
        assert "Uploaded file is empty" in res_empty.json()["detail"]

        # -------------------------------------------------------------
        # TEST: FILE TOO LARGE (> 10MB) (400 Bad Request)
        # -------------------------------------------------------------
        huge_bytes = b"0" * (11 * 1024 * 1024)
        huge_file = ("large_report.pdf", huge_bytes, "application/pdf")
        res_large = await client.post("/reports/upload", files={"file": huge_file}, headers=headers_a)
        assert res_large.status_code == 400
        assert "exceeds the 10 MB limit" in res_large.json()["detail"]

        # -------------------------------------------------------------
        # TEST: VALID PDF UPLOAD & PARSING (200 OK)
        # -------------------------------------------------------------
        # Load sample report generated in workspace
        with open("public/sample_medical_report.pdf", "rb") as f:
            pdf_bytes = f.read()

        valid_pdf = ("sample_medical_report.pdf", pdf_bytes, "application/pdf")
        upload_res = await client.post("/reports/upload", files={"file": valid_pdf}, headers=headers_a)
        assert upload_res.status_code == 200
        data = upload_res.json()

        assert data["id"] is not None
        report_id = data["id"]
        assert data["user_id"] is not None
        assert data["filename"] == "sample_medical_report.pdf"
        assert len(data["ocr_text"]) > 100
        assert len(data["results"]) >= 5
        assert data["abnormal_count"] > 0
        assert len(data["ai_explanation"]) > 50
        assert "educational purposes only" in data["disclaimer"].lower()

        # Verify parsed tests contain Hemoglobin, Platelets, etc.
        test_names = [r["test_name"] for r in data["results"]]
        assert "Hemoglobin" in test_names

        # -------------------------------------------------------------
        # TEST: NO REFERENCE RANGE REPORT (CASE B: GENERAL MEDICAL KNOWLEDGE)
        # -------------------------------------------------------------
        with open("public/HealthSync_OCR_Test_No_Reference_Range.pdf", "rb") as f:
            no_range_bytes = f.read()

        no_range_upload = await client.post(
            "/reports/upload",
            files={"file": ("HealthSync_OCR_Test_No_Reference_Range.pdf", no_range_bytes, "application/pdf")},
            headers=headers_a
        )
        assert no_range_upload.status_code == 200
        no_range_data = no_range_upload.json()
        assert len(no_range_data["results"]) == 6

        # Check results map
        res_by_name = {r["test_name"]: r for r in no_range_data["results"]}
        assert "Hemoglobin" in res_by_name
        assert res_by_name["Hemoglobin"]["status"] == "Low"
        assert res_by_name["Hemoglobin"]["reference_range_source"] == "medical_knowledge"
        assert res_by_name["Hemoglobin"]["severity"] == "Moderate"

        assert "Thyroid Stimulating Hormone (TSH)" in res_by_name
        assert res_by_name["Thyroid Stimulating Hormone (TSH)"]["status"] == "High"
        assert res_by_name["Thyroid Stimulating Hormone (TSH)"]["reference_range_source"] == "medical_knowledge"
        assert res_by_name["Thyroid Stimulating Hormone (TSH)"]["severity"] == "Moderate"

        assert "Free T4" in res_by_name
        assert res_by_name["Free T4"]["status"] == "Low"
        assert res_by_name["Free T4"]["reference_range_source"] == "medical_knowledge"

        assert "MCV" in res_by_name
        assert res_by_name["MCV"]["status"] == "Normal"
        assert res_by_name["MCV"]["severity"] == "Low"

        # Check directional causes and cross-test pattern in analysis
        analysis_data = no_range_data["analysis"]
        assert any("underactive thyroid pattern" in f.lower() for f in analysis_data["important_findings"])
        assert any("normocytic pattern" in f.lower() for f in analysis_data["important_findings"])

        # Check Overall Report Assessment
        assert no_range_data.get("overall_assessment") is not None
        oa = no_range_data["overall_assessment"]
        assert oa["overall_severity"] == "Moderate Concern"
        assert "3 of 6 parameters" in oa["overall_findings"]
        assert "low Hemoglobin" in oa["overall_findings"]
        assert "elevated TSH" in oa["overall_findings"]
        assert "low Free T4" in oa["overall_findings"]

        # Possible Conditions / Patterns
        assert len(oa["possible_patterns"]) == 2
        p_names = [p["pattern_name"] for p in oa["possible_patterns"]]
        assert any("hypothyroidism" in n.lower() or "underactive" in n.lower() for n in p_names)
        assert any("anemia" in n.lower() for n in p_names)

        # Safety & Educational Explanations
        assert "Overall" in oa["overall_explanation"]
        assert "educational purposes only" in oa["medical_disclaimer"].lower()
        assert "not provided by the laboratory" in oa["reference_range_note"].lower()

        # Clean up this second test report
        await client.delete(f"/reports/{no_range_data['id']}", headers=headers_a)

        # -------------------------------------------------------------
        # TEST: AI FAILURE HANDLING (503 Service Unavailable)
        # -------------------------------------------------------------
        with patch("app.services.ai_service.ai_service.explain_medical_report", side_effect=AIServiceError("Unable to generate the explanation right now. Please try again.")):
            fail_upload = await client.post("/reports/upload", files={"file": ("report2.pdf", pdf_bytes, "application/pdf")}, headers=headers_a)
            assert fail_upload.status_code == 503
            assert "Unable to generate the explanation right now" in fail_upload.json()["detail"]

        # -------------------------------------------------------------
        # TEST: REPORT HISTORY (GET /reports/history)
        # -------------------------------------------------------------
        hist_res_a = await client.get("/reports/history", headers=headers_a)
        assert hist_res_a.status_code == 200
        reports_a = hist_res_a.json()
        assert len(reports_a) >= 1
        assert any(r["id"] == report_id for r in reports_a)

        # -------------------------------------------------------------
        # TEST: SINGLE REPORT RETRIEVAL (GET /reports/{report_id})
        # -------------------------------------------------------------
        single_res = await client.get(f"/reports/{report_id}", headers=headers_a)
        assert single_res.status_code == 200
        assert single_res.json()["id"] == report_id
        assert single_res.json()["filename"] == "sample_medical_report.pdf"

        # -------------------------------------------------------------
        # TEST: MULTI-TENANT ISOLATION (Patient B cannot access Patient A's report) -> 403
        # -------------------------------------------------------------
        hist_b = await client.get("/reports/history", headers=headers_b)
        assert hist_b.status_code == 200
        assert len(hist_b.json()) == 0  # Patient B has 0 reports

        forbidden_get = await client.get(f"/reports/{report_id}", headers=headers_b)
        assert forbidden_get.status_code == 403
        assert "Forbidden" in forbidden_get.json()["detail"]

        forbidden_del = await client.delete(f"/reports/{report_id}", headers=headers_b)
        assert forbidden_del.status_code == 403
        assert "Forbidden" in forbidden_del.json()["detail"]

        # -------------------------------------------------------------
        # TEST: DELETE OWN REPORT (DELETE /reports/{report_id}) -> 200 OK
        # -------------------------------------------------------------
        del_res = await client.delete(f"/reports/{report_id}", headers=headers_a)
        assert del_res.status_code == 200
        assert "deleted successfully" in del_res.json()["message"]

        # Check subsequent GET is 404
        get_deleted = await client.get(f"/reports/{report_id}", headers=headers_a)
        assert get_deleted.status_code == 404

        # -------------------------------------------------------------
        # TEST: REGRESSION CHECK - AUTH, CHAT & SYMPTOM STILL WORK 100%
        # -------------------------------------------------------------
        # 1. Profile
        me_res = await client.get("/auth/me", headers=headers_a)
        assert me_res.status_code == 200
        assert me_res.json()["name"] == "Alex Hunter"

        # 2. Chat
        chat_res = await client.post("/chat", json={"message": "What is normal blood pressure?"}, headers=headers_a)
        assert chat_res.status_code == 200
        assert "session_id" in chat_res.json()

        # 3. Symptom Analysis
        symptom_res = await client.post("/symptoms/analyze", json={
            "symptoms": "Mild headache and fatigue",
            "duration": "1 day"
        }, headers=headers_a)
        assert symptom_res.status_code == 200
        assert "analysis" in symptom_res.json()
