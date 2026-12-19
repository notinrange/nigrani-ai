"""M4.1/M4.2 public social post drafts for Nigrani AI's own accounts.

Draft only: no X API, no Meta Graph API, no auto-posting. Requires a separate
public-sharing consent. Text comes from the resident-reviewed summary after
removing contact details, phone numbers, emails, links and coordinates; the
location is reduced to a broad locality. No photo is included because faces and
number plates cannot be redacted reliably in the MVP. A human operator reviews
and posts manually.
"""

import re
from datetime import datetime, timezone
from typing import Any, Protocol
from uuid import UUID

from app.core.errors import (
    PublicSharingConsentRequiredError,
    ReviewRequiredError,
    SocialDraftPersistenceError,
)
from app.core.settings import Settings
from app.schemas.analysis import IncidentCategory
from app.schemas.social import SocialDraftRequest, SocialDraftResponse
from app.services.report_access import authorize_report_for_access


X_CHARACTER_LIMIT = 280
REMOVED = "[removed]"
FALLBACK_LOCALITY = "Delhi"

CHANNELS = {"X": "CPCB_SOCIAL_X", "FACEBOOK": "CPCB_SOCIAL_FACEBOOK"}

PUBLIC_PHRASES: dict[str, str] = {
    IncidentCategory.garbage_accumulation.value: "garbage accumulation",
    IncidentCategory.suspected_open_waste_burning.value: "open waste burning",
    IncidentCategory.visible_smoke_or_haze.value: "smoke or haze",
    IncidentCategory.sewage_or_stagnant_water.value: "sewage or stagnant water",
    IncidentCategory.construction_dust_or_debris.value: "construction dust or debris",
    IncidentCategory.other.value: "waste-related civic issue",
    IncidentCategory.unclear.value: "environmental or civic issue",
}

INDEPENDENCE = "Nigrani AI is an independent citizen reporting tool, not affiliated with any government authority."

PUBLISHING_NOTE = (
    "Not published. A Nigrani AI operator will check accuracy, privacy and tone, then may post it "
    "manually from Nigrani AI's own account. A social post is not an official complaint or acknowledgement."
)

BASE_PRIVACY_NOTES = [
    "Your name, phone, email, landmark and exact coordinates are never included.",
    "No photo is included: faces and number plates cannot be blurred reliably yet.",
    "An operator reviews the text before anything is posted.",
]

_EMAIL = re.compile(r"[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}")
_URL = re.compile(r"(?:https?://|www\.)\S+", re.IGNORECASE)
_COORDINATE = re.compile(r"-?\d{1,3}\.\d{3,}")
_PHONE_CANDIDATE = re.compile(r"\+?\d[\d\s().-]{5,}\d")
_SPACES = re.compile(r"[ \t]{2,}")


class SocialRepository(Protocol):
    def get_by_id(self, report_id: str) -> dict[str, object] | None: ...

    def get_social_context(self, report_id: str) -> dict[str, Any] | None: ...

    def get_latest_reviewed_category(self, report_id: str) -> str | None: ...

    def insert_submission(self, record: dict[str, Any]) -> dict[str, Any]: ...

    def mark_public_sharing_consent(self, report_id: str, at: str) -> None: ...

    def insert_event(self, event: dict[str, Any]) -> None: ...


def scrub_public_text(text: str, private_values: list[str]) -> tuple[str, bool]:
    """Remove contact details and precise identifiers. Returns (text, changed)."""

    original = text
    for value in sorted({v.strip() for v in private_values if v and len(v.strip()) >= 3}, key=len, reverse=True):
        text = re.sub(re.escape(value), REMOVED, text, flags=re.IGNORECASE)
    text = _EMAIL.sub(REMOVED, text)
    text = _URL.sub(REMOVED, text)
    text = _COORDINATE.sub(REMOVED, text)
    text = _PHONE_CANDIDATE.sub(
        lambda m: REMOVED if sum(ch.isdigit() for ch in m.group()) >= 7 else m.group(), text
    )
    text = _SPACES.sub(" ", text).strip()
    return text, text != original


def broad_locality(locality: str, private_values: list[str]) -> str:
    """Keep only comma-separated parts without digits (drops house numbers, PIN codes)."""

    scrubbed, _ = scrub_public_text(locality, private_values)
    parts = [
        part.strip()
        for part in scrubbed.split(",")
        if part.strip() and not any(ch.isdigit() for ch in part) and REMOVED not in part
    ]
    result = ", ".join(parts)[:80].strip(" ,")
    return result or FALLBACK_LOCALITY


def _truncate(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    if limit <= 1:
        return ""
    cut = text[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,.;:")
    return cut + "…"


def build_x_text(phrase: str, locality: str, summary: str) -> str:
    head = f"Resident-reported concern in {locality}: possible {phrase}."
    tail = "Concerned authorities, please verify. Via Nigrani AI (independent; not a government body)."
    room = X_CHARACTER_LIMIT - len(head) - len(tail) - 2
    body = _truncate(summary, room) if room > 20 else ""
    return " ".join(part for part in (head, body, tail) if part)


def build_facebook_text(phrase: str, locality: str, summary: str) -> str:
    return "\n\n".join(
        [
            f"A resident has reported a possible {phrase} in {locality}.",
            f"What was observed (reviewed by the resident): {summary}",
            "We request the concerned authorities to verify the situation and take appropriate action.",
            "This post is based on a resident's report. It describes what was visible and does not "
            f"establish the source or cause. {INDEPENDENCE}",
        ]
    )


def create_social_draft(
    *,
    report_id: str,
    access_token: str,
    request: SocialDraftRequest,
    settings: Settings,
    repository: SocialRepository,
    now: datetime | None = None,
) -> SocialDraftResponse:
    report = authorize_report_for_access(
        report_id=report_id,
        access_token=access_token,
        repository=repository,  # type: ignore[arg-type]
        token_ttl_days=settings.report_access_token_ttl_days,
        now=now,
    )

    if request.consent_public_sharing is not True:
        raise PublicSharingConsentRequiredError()

    context = repository.get_social_context(report_id) or {}
    reviewed_summary = context.get("resident_description")
    category = repository.get_latest_reviewed_category(report_id)
    if not isinstance(reviewed_summary, str) or not reviewed_summary.strip() or category not in PUBLIC_PHRASES:
        raise ReviewRequiredError()

    private_values = [
        str(context.get(key) or "") for key in ("contact_name", "contact_email", "contact_phone")
    ] + [str(report.get("landmark") or "")]
    summary, summary_changed = scrub_public_text(reviewed_summary.strip(), private_values)
    locality = broad_locality(str(report.get("locality") or ""), private_values)
    phrase = PUBLIC_PHRASES[category]

    if request.platform == "X":
        text = build_x_text(phrase, locality, summary)
        limit: int | None = X_CHARACTER_LIMIT
    else:
        text = build_facebook_text(phrase, locality, summary)
        limit = None

    notes = list(BASE_PRIVACY_NOTES)
    if summary_changed:
        notes.insert(0, "Some details that could identify a person (such as contact details or numbers) were removed from the summary.")
    if locality == FALLBACK_LOCALITY:
        notes.append("Only a broad area is shown because the locality contained specific details.")

    current = now or datetime.now(timezone.utc)
    channel = CHANNELS[request.platform]
    try:
        row = repository.insert_submission(
            {
                "report_id": report_id,
                "channel": channel,
                "status": "SOCIAL_READY",
                "recipient_or_url": None,
                "subject": None,
                "body": text,
            }
        )
        repository.mark_public_sharing_consent(report_id, current.isoformat())
        repository.insert_event(
            {
                "report_id": report_id,
                "event_type": "SOCIAL_DRAFT_READY",
                "channel": channel,
                "message_safe": "A public post draft was prepared after separate consent. Not published.",
                "metadata_safe": {"submission_id": str(row["id"]), "platform": request.platform},
            }
        )
        submission_id = UUID(str(row["id"]))
    except Exception as exc:
        raise SocialDraftPersistenceError() from exc

    return SocialDraftResponse(
        submission_id=submission_id,
        platform=request.platform,
        channel=channel,  # type: ignore[arg-type]
        status="SOCIAL_READY",
        text=text,
        character_count=len(text),
        character_limit=limit,
        public_locality=locality,
        image_included=False,
        privacy_notes=notes,
        publishing_note=PUBLISHING_NOTE,
        created_at=current,
    )
