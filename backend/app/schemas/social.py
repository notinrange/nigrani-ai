"""Social post draft schemas (D-004 revised 2026-12-19).

The resident posts from their own account. Nigrani AI never posts: it prepares text,
tags verified authority handles and, for X only, a prefilled share link that the
resident opens and posts themselves.
"""

from datetime import datetime
from typing import Literal
from uuid import UUID

from pydantic import BaseModel, ConfigDict, StrictBool


SocialPlatform = Literal["X", "FACEBOOK", "INSTAGRAM"]


class SocialDraftRequest(BaseModel):
    model_config = ConfigDict(extra="forbid")

    platform: SocialPlatform
    consent_public_sharing: StrictBool


class AuthorityTag(BaseModel):
    model_config = ConfigDict(extra="forbid")

    authority_name: str
    handle: str | None
    profile_url: str


class SocialDraftResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    submission_id: UUID
    platform: SocialPlatform
    channel: Literal["SOCIAL_X", "SOCIAL_FACEBOOK", "SOCIAL_INSTAGRAM"]
    status: Literal["SOCIAL_READY"]
    text: str
    character_count: int
    character_limit: int | None
    public_locality: str
    authority_tags: list[AuthorityTag]
    share_url: str | None
    image_included: Literal[False]
    privacy_notes: list[str]
    posting_note: str
    created_at: datetime
