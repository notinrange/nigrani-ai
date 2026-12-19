"""Request and response schemas for report intake."""

from datetime import datetime
from typing import Annotated
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, FiniteFloat, field_validator, model_validator
from typing_extensions import Literal

from app.core.jurisdictions import STATE_NAMES


def _required_text(value: str, field_name: str) -> str:
    normalized = value.strip()
    if not normalized:
        raise ValueError(f"{field_name} must not be blank")
    return normalized


class ReportCreateForm(BaseModel):
    """The non-file fields from the API contract's multipart report request."""

    model_config = ConfigDict(extra="forbid")

    description: Annotated[str, Field(min_length=10, max_length=2000)]
    locality: Annotated[str, Field(min_length=1, max_length=200)]
    landmark: Annotated[str | None, Field(default=None, max_length=300)] = None
    latitude: Annotated[FiniteFloat | None, Field(default=None, ge=-90, le=90)] = None
    longitude: Annotated[FiniteFloat | None, Field(default=None, ge=-180, le=180)] = None
    state_code: Annotated[str | None, Field(default=None, max_length=10)] = None
    city: Annotated[str | None, Field(default=None, max_length=100)] = None
    contact_name: Annotated[str | None, Field(default=None, max_length=200)] = None
    contact_email: Annotated[str | None, Field(default=None, max_length=254)] = None
    contact_phone: Annotated[str | None, Field(default=None, max_length=40)] = None
    include_contact_in_complaint: bool = False
    consent_ai_processing: bool

    @field_validator("description", "locality")
    @classmethod
    def validate_required_text(cls, value: str, info) -> str:
        return _required_text(value, info.field_name)

    @field_validator("state_code")
    @classmethod
    def validate_state_code(cls, value: str | None) -> str | None:
        if value is None or not value.strip():
            return None
        code = value.strip().upper()
        if code not in STATE_NAMES:
            raise ValueError("state_code must be a supported Indian state or union territory code")
        return code

    @field_validator("landmark", "city", "contact_name", "contact_email", "contact_phone")
    @classmethod
    def normalize_optional_text(cls, value: str | None) -> str | None:
        if value is None:
            return None
        normalized = value.strip()
        return normalized or None

    @model_validator(mode="after")
    def validate_coordinates_and_consent(self) -> "ReportCreateForm":
        if (self.latitude is None) != (self.longitude is None):
            raise ValueError("latitude and longitude must be provided together")
        if not self.consent_ai_processing:
            raise ValueError("consent_ai_processing must be true")
        return self


class ReportCreateResponse(BaseModel):
    """Creation response; replayed responses never repeat the raw access token."""

    model_config = ConfigDict(extra="forbid")

    report_id: UUID
    reference: str
    access_token: str | None
    status: Literal["RECEIVED"]
    created_at: datetime
    replayed: bool = False


class ReportEvidenceResponse(BaseModel):
    mime_type: Literal["image/jpeg", "image/png", "image/webp"]
    size_bytes: int = Field(gt=0)
    signed_url: str
    signed_url_expires_at: datetime


class ReportEventResponse(BaseModel):
    id: UUID
    event_type: str
    channel: str | None = None
    message: str | None = None
    created_at: datetime


class ReportDetailResponse(BaseModel):
    """Safe resident-facing report data; internal paths and token hashes are omitted."""

    report_id: UUID
    reference: str
    description: str
    locality: str
    landmark: str | None = None
    state_code: str | None = None
    state_name: str | None = None
    city: str | None = None
    latitude: FiniteFloat | None = None
    longitude: FiniteFloat | None = None
    submitted_at: datetime
    status: str
    evidence: ReportEvidenceResponse
    events: list[ReportEventResponse]
