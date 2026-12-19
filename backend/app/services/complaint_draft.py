"""M3.2 complaint draft from resident-reviewed data.

The draft is a deterministic template, not model output: no model cost, no
invented recipients, causes, culprits or legal claims. Nothing is sent here.
"""

from datetime import datetime, timezone
from typing import Any, Protocol
from uuid import UUID

from app.core.errors import (
    AppError,
    ComplaintAnalysisNotReadyError,
    ComplaintDraftPersistenceError,
    HumanReviewRequiredError,
    ReportRetrievalError,
)
from app.core.jurisdictions import state_name
from app.core.settings import Settings
from app.schemas.analysis import IncidentCategory
from app.schemas.complaint import (
    ComplaintDraftRequest,
    ComplaintDraftResponse,
    ComplaintDraftText,
)
from app.services.report_access import authorize_report_for_access
from app.services.routing import load_area_contacts, route_complaint


SUBJECT_MAX_LENGTH = 200

ATTACHMENT_INSTRUCTION = (
    "Attach the original incident photo yourself before sending or submitting. "
    "Nigrani AI cannot attach it for you."
)

DISCLAIMER = (
    "Nigrani AI is an independent citizen reporting tool, not a government department. "
    "This draft is not sent or submitted until you send or submit it yourself."
)

CATEGORY_PHRASES: dict[IncidentCategory, str] = {
    IncidentCategory.suspected_open_waste_burning: "suspected open waste burning",
    IncidentCategory.visible_smoke_or_haze: "visible smoke or haze",
    IncidentCategory.garbage_accumulation: "garbage accumulation",
    IncidentCategory.sewage_or_stagnant_water: "sewage or stagnant water",
    IncidentCategory.construction_dust_or_debris: "construction dust or debris",
    IncidentCategory.other: "waste-related civic issue",
    IncidentCategory.unclear: "possible environmental or civic issue",
}


class ComplaintRepository(Protocol):
    def get_by_id(self, report_id: str) -> dict[str, object] | None: ...

    def get_analysis_by_report_id(self, report_id: str) -> dict[str, Any] | None: ...

    def get_complaint_contact(self, report_id: str) -> dict[str, Any] | None: ...

    def list_active_contacts(self, state_codes: list[str]) -> list[dict[str, Any]]: ...

    def record_complaint_draft(
        self,
        *,
        report_id: str,
        resident_description: str,
        update_status: bool,
        event: dict[str, Any],
    ) -> None: ...


def _parse_timestamp(value: object) -> datetime:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
    else:
        raise ValueError("timestamp missing")
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed


def _clean(value: object) -> str | None:
    return value.strip() if isinstance(value, str) and value.strip() else None


def _contact_lines(contact: dict[str, Any] | None) -> tuple[list[str], str | None]:
    """Return contact lines and signer name only when the resident opted in."""

    if not contact or contact.get("include_contact_in_complaint") is not True:
        return [], None
    name = _clean(contact.get("contact_name"))
    email = _clean(contact.get("contact_email"))
    phone = _clean(contact.get("contact_phone"))
    lines = [
        f"{label}: {value}"
        for label, value in (("Name", name), ("Email", email), ("Phone", phone))
        if value
    ]
    return lines, name


def build_draft(
    *,
    report: dict[str, object],
    request: ComplaintDraftRequest,
    contact: dict[str, Any] | None,
) -> tuple[ComplaintDraftText, bool, bool]:
    """Build subject/body. Returns (draft, contact_included, coordinates_included)."""

    reference = str(report["reference"])
    locality = str(report["locality"]).strip()
    area = ", ".join(
        part for part in (_clean(report.get("city")), state_name(_clean(report.get("state_code")))) if part
    )
    if area and area.casefold() not in locality.casefold():
        locality = f"{locality}, {area}"
    landmark = _clean(report.get("landmark"))
    observation = str(report["user_description"]).strip()
    reported_on = _parse_timestamp(report.get("created_at")).strftime("%d %B %Y")
    phrase = CATEGORY_PHRASES[request.reviewed_category]

    latitude = report.get("latitude")
    longitude = report.get("longitude")
    coordinates_included = bool(
        request.include_coordinates and latitude is not None and longitude is not None
    )
    contact_lines, signer = _contact_lines(contact)

    subject = f"Resident report {reference}: {phrase} at {locality}"
    if len(subject) > SUBJECT_MAX_LENGTH:
        subject = subject[: SUBJECT_MAX_LENGTH - 3].rstrip() + "..."

    where = f"{locality}, near {landmark}" if landmark else locality
    lines = [
        "Dear Sir/Madam,",
        "",
        f"I am writing to report {phrase} that I observed at {where}. "
        "I request the concerned department to verify the situation and take appropriate action.",
        "",
        f"Report reference: {reference}",
        f"Date reported: {reported_on} (UTC)",
        f"Location: {locality}",
    ]
    if landmark:
        lines.append(f"Landmark: {landmark}")
    if coordinates_included:
        lines.append(f"Map coordinates: {latitude}, {longitude}")
    lines += [
        "",
        "What I observed:",
        observation,
        "",
        "Summary (reviewed by me):",
        request.reviewed_summary,
        "",
        "A photograph of the incident is attached.",
    ]
    if contact_lines:
        lines += ["", "My contact details:", *contact_lines]
    lines += [
        "",
        "Note: This complaint was prepared with Nigrani AI, an independent citizen reporting "
        "tool not affiliated with any government authority. It describes what was visible and "
        "does not establish the source or cause of the incident.",
        "",
        "Regards,",
        signer or "A concerned resident",
    ]
    return (
        ComplaintDraftText(subject=subject, body="\n".join(lines)),
        bool(contact_lines),
        coordinates_included,
    )


def create_complaint_draft(
    *,
    report_id: str,
    access_token: str,
    request: ComplaintDraftRequest,
    settings: Settings,
    repository: ComplaintRepository,
    now: datetime | None = None,
) -> ComplaintDraftResponse:
    """Authorize, check review state, route deterministically and build a draft."""

    report = authorize_report_for_access(
        report_id=report_id,
        access_token=access_token,
        repository=repository,  # type: ignore[arg-type]
        token_ttl_days=settings.report_access_token_ttl_days,
        now=now,
    )

    if request.human_confirmed is not True:
        raise HumanReviewRequiredError()

    analysis = repository.get_analysis_by_report_id(report_id)
    if analysis is None or analysis.get("analysis_status") != "COMPLETED":
        raise ComplaintAnalysisNotReadyError()

    contact = repository.get_complaint_contact(report_id)
    state_code = _clean(report.get("state_code"))
    decision = route_complaint(
        category=request.reviewed_category,
        area_contacts=load_area_contacts(repository, state_code, _clean(report.get("city"))),
        state_code=state_code,
    )
    try:
        draft, contact_included, coordinates_included = build_draft(
            report=report, request=request, contact=contact
        )
    except (KeyError, TypeError, ValueError) as exc:
        # Malformed stored row: a server-side problem, not an authorization failure.
        raise ReportRetrievalError() from exc

    event = {
        "report_id": report_id,
        "event_type": "COMPLAINT_DRAFT_READY",
        "channel": "SYSTEM",
        "message_safe": "Resident confirmed the assessment and a complaint draft was prepared. Nothing has been sent.",
        "metadata_safe": {
            "reviewed_category": request.reviewed_category.value,
            "route_status": decision.route.status,
            "recommended_contact_id": (
                str(decision.route.recommended_contact_id)
                if decision.route.recommended_contact_id
                else None
            ),
        },
    }
    try:
        repository.record_complaint_draft(
            report_id=report_id,
            resident_description=request.reviewed_summary,
            update_status=report.get("status") != "CLOSED",
            event=event,
        )
    except AppError:
        raise
    except Exception as exc:
        raise ComplaintDraftPersistenceError() from exc

    return ComplaintDraftResponse(
        report_id=UUID(str(report["id"])),
        reference=str(report["reference"]),
        reviewed_category=request.reviewed_category,
        route=decision.route,
        channels=decision.channels,
        draft=draft,
        contact_included=contact_included,
        coordinates_included=coordinates_included,
        attachment_instruction=ATTACHMENT_INSTRUCTION,
        disclaimer=DISCLAIMER,
        generated_at=now or datetime.now(timezone.utc),
    )
