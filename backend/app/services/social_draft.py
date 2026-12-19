"""Social post drafts the resident posts from their own account (D-004 revised 2026-12-19).

Nigrani AI never posts: no X API, no Meta Graph API, no auto-posting. It prepares
privacy-filtered text, tags verified authority handles from the authority_contacts
table and, for X only, returns a prefilled share link that the resident opens and
posts themselves. Facebook and Instagram do not allow prefilled text from a website,
so the resident copies the text and opens the authority's page.

Requires a separate public-sharing consent. Contact details, phone numbers, emails,
links, landmark and coordinates are removed; the location is reduced to a broad
locality. No photo is included by Nigrani AI.
"""

import re
from datetime import datetime, timezone
from typing import Any, Protocol
from urllib.parse import quote
from uuid import UUID

from app.core.errors import (
    PublicSharingConsentRequiredError,
    ReviewRequiredError,
    SocialDraftPersistenceError,
)
from app.core.jurisdictions import state_name
from app.core.settings import Settings
from app.schemas.analysis import IncidentCategory
from app.schemas.authority import AuthorityContact
from app.schemas.social import AuthorityTag, SocialDraftRequest, SocialDraftResponse
from app.services.report_access import authorize_report_for_access
from app.services.routing import load_area_contacts


X_CHARACTER_LIMIT = 280
X_SHARE_BASE = "https://x.com/intent/tweet?text="
MAX_TAGS = 2
REMOVED = "[removed]"
FALLBACK_LOCALITY = "the reported area"

CHANNELS = {"X": "SOCIAL_X", "FACEBOOK": "SOCIAL_FACEBOOK", "INSTAGRAM": "SOCIAL_INSTAGRAM"}

PUBLIC_PHRASES: dict[str, str] = {
    IncidentCategory.garbage_accumulation.value: "garbage accumulation",
    IncidentCategory.suspected_open_waste_burning.value: "open waste burning",
    IncidentCategory.visible_smoke_or_haze.value: "smoke or haze",
    IncidentCategory.sewage_or_stagnant_water.value: "sewage or stagnant water",
    IncidentCategory.construction_dust_or_debris.value: "construction dust or debris",
    IncidentCategory.other.value: "waste-related civic issue",
    IncidentCategory.unclear.value: "environmental or civic issue",
}

ATTRIBUTION = "Prepared with Nigrani AI, an independent citizen reporting tool not affiliated with any government authority."

POSTING_NOTES = {
    "X": (
        "Nothing is posted automatically. \"Open X\" fills in the text; check it and press Post "
        "yourself from your own account. A social post is not an official complaint."
    ),
    "FACEBOOK": (
        "Nothing is posted automatically. Copy the text, open the authority's Facebook page and post "
        "or comment yourself from your own account. A social post is not an official complaint."
    ),
    "INSTAGRAM": (
        "Nothing is posted automatically. Copy the text and post it yourself from your own Instagram "
        "account, tagging the authority. A social post is not an official complaint."
    ),
}

BASE_PRIVACY_NOTES = [
    "Your name, phone, email, landmark and exact coordinates are never included.",
    "This will be public on your own account. Nigrani AI does not add your photo; if you add one, "
    "make sure no faces, number plates or home details are visible.",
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

    def list_active_contacts(self, state_codes: list[str]) -> list[dict[str, Any]]: ...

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


def broad_locality(locality: str, private_values: list[str], fallback: str = FALLBACK_LOCALITY) -> str:
    """Keep only comma-separated parts without digits (drops house numbers, PIN codes)."""

    scrubbed, _ = scrub_public_text(locality, private_values)
    parts = [
        part.strip()
        for part in scrubbed.split(",")
        if part.strip() and not any(ch.isdigit() for ch in part) and REMOVED not in part
    ]
    result = ", ".join(parts)[:80].strip(" ,")
    return result or fallback


def _truncate(text: str, limit: int) -> str:
    if len(text) <= limit:
        return text
    if limit <= 1:
        return ""
    cut = text[: limit - 1].rsplit(" ", 1)[0].rstrip(" ,.;:")
    return cut + "…"


def select_tags(
    platform: str, category: IncidentCategory, area_contacts: list[tuple[int, AuthorityContact]]
) -> list[AuthorityContact]:
    """Verified handles for this platform that handle the category, most local first."""

    matching = [
        (score, contact)
        for score, contact in area_contacts
        if contact.channel_type == platform and contact.handles(category)
    ]
    matching.sort(key=lambda item: (-item[0], item[1].priority, item[1].authority_name))
    seen: set[str] = set()
    tags: list[AuthorityContact] = []
    for _score, contact in matching:
        if contact.authority_name in seen:
            continue
        seen.add(contact.authority_name)
        tags.append(contact)
    return tags[:MAX_TAGS]


def _mentions(tags: list[AuthorityContact]) -> str:
    return " ".join(f"@{tag.handle}" if tag.handle else tag.authority_name for tag in tags)


def build_x_text(phrase: str, locality: str, summary: str, tags: list[AuthorityContact]) -> str:
    mentions = _mentions(tags)
    head = f"Possible {phrase} reported in {locality}."
    ask = f"{mentions} please check and take action." if mentions else "Concerned authorities, please check and take action."
    tail = "(via Nigrani AI, independent citizen tool)"
    room = X_CHARACTER_LIMIT - len(head) - len(ask) - len(tail) - 3
    body = _truncate(summary, room) if room > 20 else ""
    return _truncate(" ".join(part for part in (head, body, ask, tail) if part), X_CHARACTER_LIMIT)


def build_long_text(phrase: str, locality: str, summary: str, tags: list[AuthorityContact]) -> str:
    mentions = _mentions(tags)
    ask = (
        f"{mentions}, please verify the situation and take appropriate action."
        if mentions
        else "Requesting the concerned authorities to verify the situation and take appropriate action."
    )
    return "\n\n".join(
        [
            f"Possible {phrase} reported in {locality}.",
            f"What I observed: {summary}",
            ask,
            f"This describes what was visible and does not establish the source or cause. {ATTRIBUTION}",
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
    category_value = repository.get_latest_reviewed_category(report_id)
    if not isinstance(reviewed_summary, str) or not reviewed_summary.strip() or category_value not in PUBLIC_PHRASES:
        raise ReviewRequiredError()
    category = IncidentCategory(category_value)

    private_values = [
        str(context.get(key) or "") for key in ("contact_name", "contact_email", "contact_phone")
    ] + [str(report.get("landmark") or "")]
    summary, summary_changed = scrub_public_text(reviewed_summary.strip(), private_values)

    state_code = report.get("state_code") if isinstance(report.get("state_code"), str) else None
    city = report.get("city") if isinstance(report.get("city"), str) else None
    area_fallback = ", ".join(p for p in (city, state_name(state_code)) if p) or FALLBACK_LOCALITY
    broad = broad_locality(str(report.get("locality") or ""), private_values, fallback="")
    locality = broad or area_fallback
    state = state_name(state_code)
    if state and state.casefold() not in locality.casefold():
        locality = f"{locality}, {state}"
    phrase = PUBLIC_PHRASES[category_value]

    tags = select_tags(request.platform, category, load_area_contacts(repository, state_code, city))

    if request.platform == "X":
        text = build_x_text(phrase, locality, summary, tags)
        limit: int | None = X_CHARACTER_LIMIT
        share_url: str | None = X_SHARE_BASE + quote(text, safe="")
    else:
        text = build_long_text(phrase, locality, summary, tags)
        limit = None
        share_url = None

    notes = list(BASE_PRIVACY_NOTES)
    if summary_changed:
        notes.insert(0, "Some details that could identify a person (such as contact details or numbers) were removed from the summary.")
    if not broad:
        notes.append("Only a broad area is shown because the locality contained specific details.")
    if not tags:
        notes.append("No verified account for this authority and platform is on file yet, so no one is tagged.")

    current = now or datetime.now(timezone.utc)
    channel = CHANNELS[request.platform]
    try:
        row = repository.insert_submission(
            {
                "report_id": report_id,
                "channel": channel,
                "status": "SOCIAL_READY",
                "authority_contact_id": str(tags[0].id) if tags else None,
                "authority_name": tags[0].authority_name if tags else None,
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
                "message_safe": "A public post draft was prepared after separate consent for the resident to post. Nothing was posted.",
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
        authority_tags=[
            AuthorityTag(authority_name=tag.authority_name, handle=tag.handle, profile_url=tag.value)
            for tag in tags
        ],
        share_url=share_url,
        image_included=False,
        privacy_notes=notes,
        posting_note=POSTING_NOTES[request.platform],
        created_at=current,
    )
