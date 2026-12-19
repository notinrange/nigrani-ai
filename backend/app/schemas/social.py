"""M4.1/M4.2 social post draft schemas. Drafts only; nothing is published."""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, StrictBool


SocialPlatform = Literal["X", "FACEBOOK"]


class SocialDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    platform: SocialPlatform
    consent_public_sharing: StrictBool


class SocialDraftResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submission_id: UUID
    platform: SocialPlatform
    channel: Literal["CPCB_SOCIAL_X", "CPCB_SOCIAL_FACEBOOK"]
    status: Literal["SOCIAL_READY"]
    text: str
    character_count: int
    character_limit: int | None
    public_locality: str
    image_included: Literal[False]
    privacy_notes: list[str]
    publishing_note: str
    created_at: datetime
