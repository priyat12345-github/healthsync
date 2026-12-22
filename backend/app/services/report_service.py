import uuid
import logging
from datetime import datetime, timezone
from typing import List, Dict, Any, Optional
from fastapi import HTTPException, status
from app.database import get_report_collection
from app.services.ocr_service import ocr_service, OCRServiceError
from app.services.report_parser import report_parser
from app.services.ai_service import ai_service, AIServiceError
from app.schemas.report import (
    MedicalReportResponse,
    ReportTestResult,
    MedicalReportFinding,
    AIReportAnalysis,
    TestExplanationItem,
    OverallReportAssessment,
    PossiblePatternItem
)

logger = logging.getLogger("healthsync.reports")

ALLOWED_EXTENSIONS = {".pdf", ".png", ".jpg", ".jpeg", ".txt"}
MAX_FILE_SIZE = 10 * 1024 * 1024  # 10 MB

class ReportService:
    async def init_indexes(self):
        """Initializes database indexes for medical_reports collection."""
        try:
            col = get_report_collection()
            await col.create_index("user_id")
            await col.create_index("created_at")
        except Exception:
            pass

    async def process_report_upload(
        self,
        user_id: str,
        filename: str,
        file_bytes: bytes,
        content_type: Optional[str] = None
    ) -> MedicalReportResponse:
        """
        Validates file, performs OCR, parses biomarker tests, generates structured AI explanation,
        and saves the complete record in the medical_reports collection under the authenticated user.
        """
        # 1. Validate file exists and not empty
        if not file_bytes or len(file_bytes) == 0:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Uploaded file is empty. Please upload a valid medical report."
            )

        # 2. Validate file size
        if len(file_bytes) > MAX_FILE_SIZE:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="File size exceeds the 10 MB limit. Please upload a smaller file."
            )

        # 3. Validate file extension
        ext = ("." + filename.split(".")[-1].lower()) if "." in filename else ""
        if ext not in ALLOWED_EXTENSIONS:
            raise HTTPException(
                status_code=status.HTTP_400_BAD_REQUEST,
                detail="Please upload a PDF, JPG, JPEG, or PNG medical report."
            )

        # 4. Run OCR text extraction
        try:
            extracted_text = ocr_service.extract_text_from_file(file_bytes, filename)
        except OCRServiceError as e:
            logger.warning(f"OCR Extraction failure for {filename}: {e}")
            raise HTTPException(
                status_code=status.HTTP_422_UNPROCESSABLE_ENTITY,
                detail=str(e)
            )
        except Exception as e:
            logger.error(f"Unexpected OCR failure: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Unable to process this report. Please upload a clearer image or PDF."
            )

        # 5. Parse test results and calculate Overall Assessment
        parsed_results = report_parser.parse_report_text(extracted_text)
        abnormal_count = sum(1 for r in parsed_results if str(r.get("status", "")).lower() in ["low", "high"])
        overall_assessment_dict = report_parser.generate_overall_assessment(parsed_results)

        # 6. Generate AI Explanation using existing AI Service
        try:
            ai_res = await ai_service.explain_medical_report(parsed_results, extracted_text)
        except AIServiceError as e:
            logger.warning(f"AI Service error on report: {e}")
            raise HTTPException(
                status_code=status.HTTP_503_SERVICE_UNAVAILABLE,
                detail=str(e)
            )
        except Exception as e:
            logger.error(f"Unexpected AI failure on report explanation: {e}")
            raise HTTPException(
                status_code=status.HTTP_500_INTERNAL_SERVER_ERROR,
                detail="Unable to generate the explanation right now. Please try again."
            )

        # Normalize structured AI analysis dict
        if isinstance(ai_res, dict):
            analysis_dict = ai_res
            overall_summary_text = ai_res.get("overall_summary", "")
        else:
            overall_summary_text = str(ai_res)
            analysis_dict = {
                "overall_summary": overall_summary_text,
                "test_explanations": [
                    {
                        "test_name": r["test_name"],
                        "value": r["value"],
                        "unit": r.get("unit", ""),
                        "reference_range": r.get("reference_range"),
                        "reference_range_source": r.get("reference_range_source", "report"),
                        "status": r.get("status", "Unknown"),
                        "severity": r.get("severity", "Unknown"),
                        "what_it_measures": f"{r['test_name']} is a standard clinical biomarker.",
                        "interpretation": f"Observed value is {r['value']} {r.get('unit', '')}.",
                        "explanation": f"Observed value is {r['value']} {r.get('unit', '')}.",
                        "possible_causes": [],
                        "possible_symptoms": [],
                        "possible_condition_associations": [],
                        "guidance": "Discuss these findings with your doctor."
                    }
                    for r in parsed_results
                ],
                "important_findings": [f"{r['test_name']} is recorded at {r['value']} {r.get('unit', '')}" for r in parsed_results],
                "general_guidance": ["Discuss these findings with your doctor."],
                "medical_attention_recommendation": "Consult your physician for personalized interpretation.",
                "medical_attention": "Consult your physician for personalized interpretation.",
                "disclaimer": "This information is provided for general educational purposes only and is not a medical diagnosis."
            }

        # Attach computed overall_assessment to analysis_dict
        analysis_dict["overall_assessment"] = overall_assessment_dict

        # Map AI explanations back to results items as requested in Section 25
        explanation_map = {
            te["test_name"].lower(): (te.get("interpretation") or te.get("explanation", ""))
            for te in analysis_dict.get("test_explanations", [])
        }
        for r in parsed_results:
            t_lower = r["test_name"].lower()
            r["ai_explanation"] = explanation_map.get(t_lower, "")

        # 7. Persist to MongoDB collection `medical_reports`
        report_id = str(uuid.uuid4())
        now = datetime.now(timezone.utc)
        doc = {
            "_id": report_id,
            "user_id": user_id,
            "filename": filename,
            "file_type": content_type or f"application/{ext.lstrip('.')}",
            "created_at": now,
            "ocr_text": extracted_text,
            "results": parsed_results,
            "overall_assessment": overall_assessment_dict,
            "analysis": analysis_dict,
            "ai_analysis": analysis_dict,
            "ai_explanation": overall_summary_text,
            "summary": overall_summary_text,
            "processing_status": "completed",
            "abnormal_count": abnormal_count
        }

        col = get_report_collection()
        await col.insert_one(doc)

        # Milestone 10: Create notification for patient that medical report analysis completed
        try:
            from app.services.notification_service import notification_service
            await notification_service.create_notification(
                recipient_id=user_id,
                recipient_role="patient",
                type="MEDICAL_REPORT_ANALYZED",
                title="Medical Report Analysis Completed",
                message=f"Analysis of '{filename}' is complete. Review biomarker breakdown and AI summary.",
                related_id=report_id,
                link="/reports"
            )
        except Exception as e:
            logger.warning(f"Notice creating medical report notification: {e}")

        result_items = [ReportTestResult(**r) for r in parsed_results]
        finding_items = [
            MedicalReportFinding(
                test_name=r["test_name"],
                value=r["value"],
                unit=r.get("unit", ""),
                reference_range=r.get("reference_range", "") or "",
                reference_range_source=r.get("reference_range_source", "report"),
                status=r.get("status", "Unknown"),
                severity=r.get("severity", "Unknown"),
                flag=str(r.get("status", "")).lower()
            )
            for r in parsed_results
        ]

        oa_obj = OverallReportAssessment(**overall_assessment_dict)
        structured_analysis = AIReportAnalysis(
            overall_assessment=oa_obj,
            overall_summary=analysis_dict.get("overall_summary", ""),
            test_explanations=[
                TestExplanationItem(**te) for te in analysis_dict.get("test_explanations", [])
            ],
            important_findings=analysis_dict.get("important_findings", []),
            general_guidance=analysis_dict.get("general_guidance", []),
            medical_attention_recommendation=analysis_dict.get("medical_attention_recommendation", analysis_dict.get("medical_attention", "")),
            medical_attention=analysis_dict.get("medical_attention", analysis_dict.get("medical_attention_recommendation", "")),
            disclaimer=analysis_dict.get("disclaimer", "This information is provided for general educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for diagnosis and treatment.")
        )

        return MedicalReportResponse(
            id=report_id,
            user_id=user_id,
            filename=filename,
            file_type=doc["file_type"],
            ocr_text=extracted_text,
            extracted_text=extracted_text,
            results=result_items,
            findings=finding_items,
            overall_assessment=oa_obj,
            analysis=structured_analysis,
            ai_analysis=structured_analysis,
            ai_explanation=overall_summary_text,
            summary=overall_summary_text,
            abnormal_count=abnormal_count,
            processing_status="completed",
            created_at=now,
            uploaded_at=now
        )

    async def get_patient_reports(self, user_id: str) -> List[MedicalReportResponse]:
        """
        Returns list of all analyzed reports for the logged-in patient, sorted newest first.
        """
        col = get_report_collection()
        cursor = col.find({"$or": [{"user_id": user_id}, {"patient_id": user_id}]}).sort("created_at", -1)
        docs = await cursor.to_list(100)

        reports = []
        for d in docs:
            raw_results = d.get("results", [])
            if not raw_results and "findings" in d:
                raw_results = [
                    {
                        "test_name": f.get("test_name", "Test"),
                        "value": str(f.get("value", "")),
                        "unit": f.get("unit", ""),
                        "reference_range": f.get("reference_range", ""),
                        "status": f.get("status") or (f.get("flag", "Unknown").capitalize())
                    }
                    for f in d.get("findings", [])
                ]

            created = d.get("created_at") or d.get("uploaded_at") or datetime.now(timezone.utc)
            ocr_txt = d.get("ocr_text") or d.get("extracted_text") or ""
            ai_exp = d.get("ai_explanation") or d.get("summary") or ""

            oa_dict = d.get("overall_assessment") or (analysis_raw.get("overall_assessment") if isinstance(analysis_raw, dict) else None)
            if not oa_dict and raw_results:
                oa_dict = report_parser.generate_overall_assessment(raw_results)
            oa_obj = OverallReportAssessment(**oa_dict) if oa_dict else None

            analysis_raw = d.get("analysis")
            structured_analysis = None
            if isinstance(analysis_raw, dict):
                structured_analysis = AIReportAnalysis(
                    overall_assessment=oa_obj,
                    overall_summary=analysis_raw.get("overall_summary", ai_exp),
                    test_explanations=[
                        TestExplanationItem(**te) for te in analysis_raw.get("test_explanations", [])
                    ],
                    important_findings=analysis_raw.get("important_findings", []),
                    general_guidance=analysis_raw.get("general_guidance", []),
                    medical_attention_recommendation=analysis_raw.get("medical_attention_recommendation", analysis_raw.get("medical_attention", "")),
                    medical_attention=analysis_raw.get("medical_attention", analysis_raw.get("medical_attention_recommendation", "")),
                    disclaimer=analysis_raw.get("disclaimer", "This information is provided for general educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for diagnosis and treatment.")
                )

            reports.append(MedicalReportResponse(
                id=str(d["_id"]),
                user_id=str(d.get("user_id") or d.get("patient_id", user_id)),
                filename=d.get("filename", "report.pdf"),
                file_type=d.get("file_type", "application/pdf"),
                ocr_text=ocr_txt,
                extracted_text=ocr_txt,
                results=[ReportTestResult(**r) for r in raw_results],
                findings=[MedicalReportFinding(**r) for r in raw_results],
                overall_assessment=oa_obj,
                analysis=structured_analysis,
                ai_analysis=structured_analysis,
                ai_explanation=ai_exp,
                summary=ai_exp,
                abnormal_count=d.get("abnormal_count", sum(1 for r in raw_results if r.get("status") in ["Low", "High"])),
                processing_status=d.get("processing_status", "completed"),
                created_at=created,
                uploaded_at=created
            ))

        return reports

    async def get_report_by_id(self, user_id: str, report_id: str) -> MedicalReportResponse:
        """
        Retrieves a single medical report record with patient ownership verification.
        """
        col = get_report_collection()
        doc = await col.find_one({"_id": report_id})
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Medical report not found."
            )

        owner_id = doc.get("user_id") or doc.get("patient_id")
        if str(owner_id) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: You do not have permission to view this medical report."
            )

        raw_results = doc.get("results", [])
        if not raw_results and "findings" in doc:
            raw_results = [
                {
                    "test_name": f.get("test_name", "Test"),
                    "value": str(f.get("value", "")),
                    "unit": f.get("unit", ""),
                    "reference_range": f.get("reference_range", ""),
                    "status": f.get("status") or (f.get("flag", "Unknown").capitalize())
                }
                for f in doc.get("findings", [])
            ]

        created = doc.get("created_at") or doc.get("uploaded_at") or datetime.now(timezone.utc)
        ocr_txt = doc.get("ocr_text") or doc.get("extracted_text") or ""
        ai_exp = doc.get("ai_explanation") or doc.get("summary") or ""

        oa_dict = doc.get("overall_assessment") or (doc.get("analysis", {}).get("overall_assessment") if isinstance(doc.get("analysis"), dict) else None)
        if not oa_dict and raw_results:
            oa_dict = report_parser.generate_overall_assessment(raw_results)
        oa_obj = OverallReportAssessment(**oa_dict) if oa_dict else None

        analysis_raw = doc.get("analysis")
        structured_analysis = None
        if isinstance(analysis_raw, dict):
            structured_analysis = AIReportAnalysis(
                overall_assessment=oa_obj,
                overall_summary=analysis_raw.get("overall_summary", ai_exp),
                test_explanations=[
                    TestExplanationItem(**te) for te in analysis_raw.get("test_explanations", [])
                ],
                important_findings=analysis_raw.get("important_findings", []),
                general_guidance=analysis_raw.get("general_guidance", []),
                medical_attention_recommendation=analysis_raw.get("medical_attention_recommendation", analysis_raw.get("medical_attention", "")),
                medical_attention=analysis_raw.get("medical_attention", analysis_raw.get("medical_attention_recommendation", "")),
                disclaimer=analysis_raw.get("disclaimer", "This information is provided for general educational purposes only and is not a medical diagnosis. Please consult a qualified healthcare professional for diagnosis and treatment.")
            )

        return MedicalReportResponse(
            id=str(doc["_id"]),
            user_id=str(owner_id),
            filename=doc.get("filename", "report.pdf"),
            file_type=doc.get("file_type", "application/pdf"),
            ocr_text=ocr_txt,
            extracted_text=ocr_txt,
            results=[ReportTestResult(**r) for r in raw_results],
            findings=[MedicalReportFinding(**r) for r in raw_results],
            overall_assessment=oa_obj,
            analysis=structured_analysis,
            ai_analysis=structured_analysis,
            ai_explanation=ai_exp,
            summary=ai_exp,
            abnormal_count=doc.get("abnormal_count", sum(1 for r in raw_results if r.get("status") in ["Low", "High"])),
            processing_status=doc.get("processing_status", "completed"),
            created_at=created,
            uploaded_at=created
        )

    async def delete_report_by_id(self, user_id: str, report_id: str) -> Dict[str, str]:
        """
        Deletes a medical report owned by the authenticated patient.
        """
        col = get_report_collection()
        doc = await col.find_one({"_id": report_id})
        if not doc:
            raise HTTPException(
                status_code=status.HTTP_404_NOT_FOUND,
                detail="Medical report not found."
            )

        owner_id = doc.get("user_id") or doc.get("patient_id")
        if str(owner_id) != str(user_id):
            raise HTTPException(
                status_code=status.HTTP_403_FORBIDDEN,
                detail="Forbidden: You do not have permission to delete this medical report."
            )

        await col.delete_one({"_id": report_id})
        return {"message": "Medical report deleted successfully."}

report_service = ReportService()
