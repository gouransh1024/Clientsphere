from __future__ import annotations
from typing import Any, List, Optional
from pydantic import BaseModel, Field


class CsvProcessRequest(BaseModel):
    filename: str = Field(default="leads.csv", max_length=120)
    csv_content: str = Field(..., min_length=1)


class LeadScoreFactor(BaseModel):
    factor: str
    delta: int


class NormalizedLead(BaseModel):
    row_number: int
    first_name: str
    last_name: str
    email: str
    phone: Optional[str] = None
    company_name: Optional[str] = None
    source: str = "csv_import"
    score: int
    score_factors: List[LeadScoreFactor]


class CsvProcessResponse(BaseModel):
    filename: str
    summary: dict[str, int]
    normalized_leads: List[NormalizedLead]
    duplicates: List[dict[str, Any]]
    errors: List[dict[str, Any]]


class OpportunityInput(BaseModel):
    id: str
    title: str
    stage: str
    amount: float
    probability: int
    status: str
    expected_close_date: Optional[str] = None


class LeadInput(BaseModel):
    id: str
    status: str
    score: int
    source: str = "web_form"


class ForecastRequest(BaseModel):
    opportunities: List[OpportunityInput]
    leads: List[LeadInput] = []
    avg_sales_cycle_days: int = Field(default=45, ge=1, le=365)


class GroundingDocument(BaseModel):
    id: str
    title: str
    content: str
    source_type: str
    source_id: str


class AiQueryRequest(BaseModel):
    question: str = Field(..., min_length=2, max_length=1000)
    user_role: str
    tenant_id: str
    prompt_version: str = "v1.1.0"
    documents: List[GroundingDocument] = []


class AgentRunRequest(BaseModel):
    opportunity_id: str
    requested_discount_percent: float = Field(..., ge=0, le=50)
    user_role: str
    idempotency_key: str
    reason: str = "Enterprise multi-year commitment"
