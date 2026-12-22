from pydantic import BaseModel, Field
from typing import Optional, List, Dict, Any
from datetime import datetime

class ConditionItem(BaseModel):
    name: str = Field(..., description="Name of potential condition or category")
    reason: str = Field(..., description="Explanation of why this condition may relate to the symptoms")

class SymptomAnalysisDetails(BaseModel):
    possible_conditions: List[ConditionItem] = Field(default_factory=list)
    severity: str = Field("Low", description="'Low', 'Moderate', or 'High'")
    guidance: List[str] = Field(default_factory=list)
    warning_signs: List[str] = Field(default_factory=list)
    medical_attention: str = Field(..., description="Recommendation regarding consulting a physician")

class SymptomAnalysisRequest(BaseModel):
    symptoms: str = Field(..., min_length=2, max_length=2000, description="Reported symptoms")
    duration: str = Field(..., min_length=1, max_length=100, description="Duration of symptoms")
    age: Optional[int] = Field(None, ge=1, le=125, description="Patient age")
    gender: Optional[str] = Field(None, max_length=50, description="Patient gender")
    additional_info: Optional[str] = Field(None, max_length=2000, description="Additional context")

class SymptomRecordResponse(BaseModel):
    id: str
    user_id: str
    age: Optional[int] = None
    gender: Optional[str] = None
    symptoms: str
    duration: str
    additional_info: Optional[str] = None
    analysis: SymptomAnalysisDetails
    possible_causes: Optional[List[str]] = None
    explanation: Optional[str] = None
    severity: Optional[str] = None
    doctor_consultation_advised: Optional[bool] = None
    disclaimer: str = (
        "This information is for general educational purposes only and is not a medical diagnosis. "
        "Consult a qualified healthcare professional for diagnosis and treatment."
    )
    created_at: datetime

# Backward compatibility alias
SymptomAnalysisResponse = SymptomRecordResponse
