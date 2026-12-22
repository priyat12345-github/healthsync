from pydantic import BaseModel, Field, ConfigDict
from typing import List, Optional, Any, Dict
from datetime import datetime

class ReportTestResult(BaseModel):
    test_name: str
    value: str
    unit: str = ""
    reference_range: Optional[str] = None
    reference_range_source: str = "report"  # "report" | "medical_knowledge" | "not_available"
    status: str = "Unknown"  # "Low" | "Normal" | "High" | "Unknown"
    severity: str = "Unknown"  # "Low" | "Moderate" | "High" | "Unknown"
    ai_explanation: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

class TestExplanationItem(BaseModel):
    test_name: str
    value: str
    unit: str = ""
    reference_range: Optional[str] = None
    reference_range_source: str = "report"  # "report" | "medical_knowledge" | "not_available"
    status: str = "Unknown"  # "Low" | "Normal" | "High" | "Unknown"
    severity: str = "Unknown"  # "Low" | "Moderate" | "High" | "Unknown"
    what_it_measures: str = ""
    interpretation: str = ""
    possible_causes: List[str] = Field(default_factory=list)
    possible_symptoms: List[str] = Field(default_factory=list)
    possible_condition_associations: List[str] = Field(default_factory=list)
    guidance: str = ""
    explanation: Optional[str] = None  # Backward compatibility alias

    model_config = ConfigDict(from_attributes=True)

class PossiblePatternItem(BaseModel):
    pattern_name: str
    reason: str
    clinical_note: Optional[str] = "Laboratory results alone do not establish a diagnosis; clinical evaluation is required."

    model_config = ConfigDict(from_attributes=True)

class OverallReportAssessment(BaseModel):
    overall_severity: str = "Unknown"  # "Low Concern" | "Moderate Concern" | "High Concern" | "Unknown"
    overall_findings: str = ""
    possible_patterns: List[PossiblePatternItem] = Field(default_factory=list)
    overall_explanation: str = ""
    medical_disclaimer: str = (
        "This assessment is for educational purposes only and is not a medical diagnosis. "
        "Please consult a qualified healthcare professional for interpretation and diagnosis."
    )
    reference_range_note: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

class AIReportAnalysis(BaseModel):
    overall_assessment: Optional[OverallReportAssessment] = None
    overall_summary: str = ""
    test_explanations: List[TestExplanationItem] = Field(default_factory=list)
    important_findings: List[str] = Field(default_factory=list)
    general_guidance: List[str] = Field(default_factory=list)
    medical_attention_recommendation: str = ""
    medical_attention: Optional[str] = ""  # Backward compatibility alias
    disclaimer: str = (
        "This information is provided for general educational purposes only and is not a medical diagnosis. "
        "Please consult a qualified healthcare professional for diagnosis and treatment."
    )

    model_config = ConfigDict(from_attributes=True)

# Backward-compatibility alias for previous tests
class MedicalReportFinding(BaseModel):
    test_name: str
    value: Any
    unit: str = ""
    reference_range: Optional[str] = ""
    reference_range_source: Optional[str] = "report"
    status: str = "Unknown"
    severity: Optional[str] = "Unknown"
    flag: Optional[str] = None
    explanation: Optional[str] = None

    model_config = ConfigDict(from_attributes=True)

class MedicalReportResponse(BaseModel):
    id: str
    user_id: str
    filename: str
    file_type: str = "application/pdf"
    ocr_text: str = ""
    extracted_text: Optional[str] = None  # Alias for backward compatibility
    results: List[ReportTestResult] = Field(default_factory=list)
    findings: Optional[List[MedicalReportFinding]] = None  # Alias for backward compatibility
    analysis: Optional[AIReportAnalysis] = None
    ai_analysis: Optional[AIReportAnalysis] = None  # Alias
    overall_assessment: Optional[OverallReportAssessment] = None
    ai_explanation: str = ""
    summary: Optional[str] = None  # Alias for backward compatibility
    abnormal_count: int = 0
    processing_status: str = "completed"
    created_at: datetime
    uploaded_at: Optional[datetime] = None  # Alias for backward compatibility
    disclaimer: str = (
        "This information is provided for general educational purposes only and is not a medical diagnosis. "
        "Please consult a qualified healthcare professional for diagnosis and treatment."
    )

    model_config = ConfigDict(from_attributes=True)
