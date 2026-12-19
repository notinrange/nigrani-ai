"""M3.4–M3.6 private handoff and self-reported confirmation schemas."""

from datetime import datetime
from typing import Annotated, Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, Field, StrictBool, StrictStr

from app.schemas.complaint import ComplaintKind


HandoffStatus = Literal[
    "COMPOSE_OPENED",
    "PORTAL_OPENED",
    "USER_CONFIRMED_SENT",
    "USER_CONFIRMED_SUBMITTED",
]


class HandoffRequest(BaseModel):
    """Resident-approved, resident-edited complaint for one channel."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    contact_id: UUID
    subject: Annotated[StrictStr, Field(min_length=1, max_length=200)]
    body: Annotated[StrictStr, Field(min_length=20, max_length=5000)]
    user_approved: StrictBool


class HandoffResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submission_id: UUID
    contact_id: UUID
    authority_name: str
    kind: ComplaintKind
    status: HandoffStatus
    destination: str
    compose_url: str | None
    fallback_url: str | None
    official_url: str | None
    copy_text: str
    attachment_instruction: str
    next_step: str
    created_at: datetime


class SubmissionConfirmationRequest(BaseModel):
    """Resident says they sent/submitted it themselves. Never an official acknowledgement."""

    model_config = ConfigDict(extra="forbid", str_strip_whitespace=True)

    submission_id: UUID
    acknowledgement_reference: (
        Annotated[
            StrictStr,
            Field(min_length=1, max_length=100, pattern=r"^[A-Za-z0-9][A-Za-z0-9 ./_#:-]*$"),
        ]
        | None
    ) = None


class SubmissionSummary(BaseModel):
    """Safe per-channel status. No recipient, body or contact data."""

    model_config = ConfigDict(extra="forbid")

    submission_id: UUID
    kind: ComplaintKind
    authority_name: str | None
    status: HandoffStatus
    self_reported: bool
    acknowledgement_reference: str | None
    acknowledgement_reference_source: Literal["RESIDENT"] | None
    created_at: datetime
    confirmed_at: datetime | None


class SubmissionListResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    report_id: UUID
    submissions: list[SubmissionSummary]
