"""M3.1/M3.2 routing and complaint-draft schemas."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr

from app.schemas.analysis import IncidentCategory


# Private complaint kinds. Destinations come from the authority_contacts table.
ComplaintKind = Literal["EMAIL", "PORTAL"]


class ComplaintDraftRequest(BaseModel):
    """Resident-reviewed assessment. The resident, not the model, is the source of truth."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    reviewed_category: IncidentCategory
    reviewed_summary: Annotated[StrictStr, Field(min_length=10, max_length=1000)]
    human_confirmed: StrictBool
    include_coordinates: StrictBool = False


class ComplaintChannelOption(BaseModel):
    model_config = ConfigDict(extra="forbid")

    contact_id: UUID
    authority_name: str
    label: str
    kind: ComplaintKind
    destination: str
    recommended: bool


class ComplaintRoute(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["SUGGESTED", "NEEDS_MANUAL_REVIEW"]
    recommended_contact_id: UUID | None
    reason: str


class ComplaintDraftText(BaseModel):
    model_config = ConfigDict(extra="forbid")

    subject: str
    body: str


class ComplaintDraftResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_id: UUID
    reference: str
    reviewed_category: IncidentCategory
    route: ComplaintRoute
    channels: list[ComplaintChannelOption]
    draft: ComplaintDraftText
    contact_included: bool
    coordinates_included: bool
    attachment_instruction: str
    disclaimer: str
    generated_at: datetime
