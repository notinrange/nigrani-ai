"""Strict schema for safe environmental incident analysis."""

from enum import Enum
from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import (
    BaseModel,
    ConfigDict,
    Field,
    StrictBool,
    StrictStr,
    field_validator,
    model_validator,
)


class IncidentCategory(str, Enum):
    garbage_accumulation = "garbage_accumulation"
    suspected_open_waste_burning = "suspected_open_waste_burning"
    visible_smoke_or_haze = "visible_smoke_or_haze"
    sewage_or_stagnant_water = "sewage_or_stagnant_water"
    construction_dust_or_debris = "construction_dust_or_debris"
    other = "other"
    unclear = "unclear"


class ConfidenceLevel(str, Enum):
    low = "low"
    medium = "medium"
    high = "high"
    unknown = "unknown"


AnalysisText = Annotated[StrictStr, Field(min_length=1, max_length=1000)]
Observation = Annotated[StrictStr, Field(min_length=1, max_length=500)]


class IncidentAnalysisResult(BaseModel):
    """Only visible, uncertain and human-reviewable analysis may pass this model."""

    model_config = ConfigDict(
        extra="forbid",
        str_strip_whitespace=True,
        validate_assignment=True,
    )

    incident_category: IncidentCategory
    factual_summary: AnalysisText
    visual_observations: list[Observation] = Field(min_length=1, max_length=20)
    visible_evidence: list[Observation] = Field(min_length=1, max_length=20)
    uncertainties: list[Observation] = Field(min_length=1, max_length=20)
    confidence_level: ConfidenceLevel
    requires_human_review: StrictBool

    @field_validator(
        "visual_observations",
        "visible_evidence",
        "uncertainties",
    )
    @classmethod
    def reject_blank_observations(cls, values: list[str]) -> list[str]:
        if any(not value.strip() for value in values):
            raise ValueError("analysis observations must not be blank")
        return values

    @model_validator(mode="after")
    def require_human_review(self) -> "IncidentAnalysisResult":
        if not self.requires_human_review:
            raise ValueError("requires_human_review must be true")
        return self


class IncidentAnalysisResponse(BaseModel):
    """Safe response returned after a validated analysis is persisted."""

    model_config = ConfigDict(extra="forbid")

    report_id: UUID
    analysis_id: UUID
    provider: Literal["mock", "adk_gemini"]
    model_name: str
    prompt_version: str
    schema_version: str
    created_at: datetime
    result: IncidentAnalysisResult
