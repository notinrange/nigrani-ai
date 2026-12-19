"""M3.4–M3.6 private complaint handoff and self-reported confirmation.

Nothing is sent from the backend: no SMTP, no Gmail OAuth, no portal automation.
The backend returns a compose URL or official portal URL plus copy text, and
records truthful states. "Opened" never becomes "sent"/"submitted" unless the
resident says so, and that is labelled self-reported. ACKNOWLEDGED/RESOLVED are
never set here.
"""

from datetime import datetime, timezone
from typing import Any, Protocol
from urllib.parse import quote, urlencode
from uuid import UUID

from pydantic import ValidationError

from app.core.errors import (
    AppError,
    ChannelNotAvailableError,
    ComplaintDraftRequiredError,
    HandoffPersistenceError,
    ReportRetrievalError,
    SubmissionNotConfirmableError,
    SubmissionNotFoundError,
    UserApprovalRequiredError,
)
from app.core.settings import Settings
from app.schemas.handoff import (
    HandoffRequest,
    HandoffResponse,
    SubmissionConfirmationRequest,
    SubmissionListResponse,
    SubmissionSummary,
)
from app.services.complaint_draft import ATTACHMENT_INSTRUCTION
from app.services.report_access import authorize_report_for_access
from app.services.routing import PRIVATE_KINDS, load_area_contacts


GMAIL_COMPOSE_BASE = "https://mail.google.com/mail/?"

OPENED_STATUS = {"EMAIL": "COMPOSE_OPENED", "PORTAL": "PORTAL_OPENED"}
CONFIRMED_STATUS = {"EMAIL": "USER_CONFIRMED_SENT", "PORTAL": "USER_CONFIRMED_SUBMITTED"}

# Legacy channel values (before authority_contacts) map onto the generic kinds.
CHANNEL_KIND = {
    "EMAIL": "EMAIL",
    "PORTAL": "PORTAL",
    "CPCB_EMAIL": "EMAIL",
    "MCD_GUIDED": "PORTAL",
    "CM_JANSUNWAI_GUIDED": "PORTAL",
}
CONFIRMABLE = {"COMPOSE_OPENED", "PORTAL_OPENED", "USER_CONFIRMED_SENT", "USER_CONFIRMED_SUBMITTED"}

NEXT_STEP = {
    "COMPOSE_OPENED": (
        "Your email app will open with the complaint filled in. Attach the photo, check the "
        "text and press Send yourself. It is not sent until you do."
    ),
    "PORTAL_OPENED": (
        "The official portal will open. Paste the complaint text, attach the photo and complete "
        "login, OTP and submission yourself. It is not submitted until you do."
    ),
}


class HandoffRepository(Protocol):
    def get_by_id(self, report_id: str) -> dict[str, object] | None: ...

    def insert_submission(self, record: dict[str, Any]) -> dict[str, Any]: ...

    def mark_private_handoff_consent(self, report_id: str, at: str) -> None: ...

    def insert_event(self, event: dict[str, Any]) -> None: ...

    def get_submission(self, report_id: str, submission_id: str) -> dict[str, Any] | None: ...

    def confirm_submission(
        self,
        *,
        submission_id: str,
        status: str,
        acknowledgement_reference: str | None,
        completed_at: str,
    ) -> dict[str, Any]: ...

    def list_submissions(self, report_id: str) -> list[dict[str, Any]]: ...

    def list_active_contacts(self, state_codes: list[str]) -> list[dict[str, Any]]: ...


def gmail_compose_url(to: str, subject: str, body: str) -> str:
    query = urlencode(
        {"view": "cm", "fs": "1", "to": to, "su": subject, "body": body},
        quote_via=quote,
    )
    return GMAIL_COMPOSE_BASE + query


def mailto_url(to: str, subject: str, body: str) -> str:
    # RFC 6068: line breaks in mailto bodies are CRLF, percent-encoded.
    crlf_body = body.replace("\r\n", "\n").replace("\n", "\r\n")
    return (
        f"mailto:{quote(to, safe='@')}"
        f"?subject={quote(subject, safe='')}&body={quote(crlf_body, safe='')}"
    )


def _authorize(report_id: str, access_token: str, settings: Settings, repository: Any, now: datetime | None):
    return authorize_report_for_access(
        report_id=report_id,
        access_token=access_token,
        repository=repository,
        token_ttl_days=settings.report_access_token_ttl_days,
        now=now,
    )


def _parse_time(value: object) -> datetime | None:
    if value is None:
        return None
    if isinstance(value, datetime):
        parsed = value
    else:
        parsed = datetime.fromisoformat(str(value).replace("Z", "+00:00"))
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed


def _summary(row: dict[str, Any]) -> SubmissionSummary:
    status = str(row["status"])
    ack = row.get("acknowledgement_reference")
    authority = row.get("authority_name")
    return SubmissionSummary(
        submission_id=UUID(str(row["id"])),
        kind=CHANNEL_KIND[str(row["channel"])],  # type: ignore[arg-type]
        authority_name=authority if isinstance(authority, str) and authority else None,
        status=status,  # type: ignore[arg-type]
        self_reported=status.startswith("USER_CONFIRMED_"),
        acknowledgement_reference=ack if isinstance(ack, str) and ack else None,
        acknowledgement_reference_source="RESIDENT" if isinstance(ack, str) and ack else None,
        created_at=_parse_time(row.get("created_at")) or datetime.now(timezone.utc),
        confirmed_at=_parse_time(row.get("completed_at")),
    )


def create_handoff(
    *,
    report_id: str,
    access_token: str,
    request: HandoffRequest,
    settings: Settings,
    repository: HandoffRepository,
    now: datetime | None = None,
) -> HandoffResponse:
    report = _authorize(report_id, access_token, settings, repository, now)

    if request.user_approved is not True:
        raise UserApprovalRequiredError()
    if report.get("status") != "DRAFT_READY":
        raise ComplaintDraftRequiredError()

    # The destination always comes from an active table row for the report's area,
    # never from the request.
    state_code = report.get("state_code") if isinstance(report.get("state_code"), str) else None
    city = report.get("city") if isinstance(report.get("city"), str) else None
    contact = next(
        (
            c
            for _score, c in load_area_contacts(repository, state_code, city)
            if c.id == request.contact_id and c.channel_type in PRIVATE_KINDS
        ),
        None,
    )
    if contact is None:
        raise ChannelNotAvailableError()

    kind = contact.channel_type
    destination = contact.value
    status = OPENED_STATUS[kind]
    current = now or datetime.now(timezone.utc)
    copy_text = f"{request.subject}\n\n{request.body}"
    is_email = kind == "EMAIL"

    try:
        row = repository.insert_submission(
            {
                "report_id": report_id,
                "channel": kind,
                "status": status,
                "authority_contact_id": str(contact.id),
                "authority_name": contact.authority_name,
                "recipient_or_url": destination,
                "subject": request.subject,
                "body": request.body,
                "approved_at": current.isoformat(),
            }
        )
        repository.mark_private_handoff_consent(report_id, current.isoformat())
        repository.insert_event(
            {
                "report_id": report_id,
                "event_type": f"HANDOFF_{status}",
                "channel": kind,
                "message_safe": (
                    "Email compose was opened for the resident. Not sent unless the resident confirms."
                    if is_email
                    else "Official portal was opened for the resident. Not submitted unless the resident confirms."
                ),
                "metadata_safe": {
                    "submission_id": str(row["id"]),
                    "authority_name": contact.authority_name,
                },
            }
        )
        submission_id = UUID(str(row["id"]))
    except AppError:
        raise
    except Exception as exc:
        raise HandoffPersistenceError() from exc

    return HandoffResponse(
        submission_id=submission_id,
        contact_id=contact.id,
        authority_name=contact.authority_name,
        kind=kind,  # type: ignore[arg-type]
        status=status,  # type: ignore[arg-type]
        destination=destination,
        compose_url=gmail_compose_url(destination, request.subject, request.body) if is_email else None,
        fallback_url=mailto_url(destination, request.subject, request.body) if is_email else None,
        official_url=None if is_email else destination,
        copy_text=copy_text,
        attachment_instruction=ATTACHMENT_INSTRUCTION,
        next_step=NEXT_STEP[status],
        created_at=current,
    )


def confirm_submission(
    *,
    report_id: str,
    access_token: str,
    request: SubmissionConfirmationRequest,
    settings: Settings,
    repository: HandoffRepository,
    now: datetime | None = None,
) -> SubmissionSummary:
    _authorize(report_id, access_token, settings, repository, now)

    row = repository.get_submission(report_id, str(request.submission_id))
    if row is None:
        raise SubmissionNotFoundError()
    kind = CHANNEL_KIND.get(str(row.get("channel")))
    if kind is None:
        raise SubmissionNotConfirmableError()
    if row.get("status") not in CONFIRMABLE:
        raise SubmissionNotConfirmableError()

    already_confirmed = str(row["status"]).startswith("USER_CONFIRMED_")
    status = CONFIRMED_STATUS[kind]
    existing_ack = row.get("acknowledgement_reference")
    ack = request.acknowledgement_reference or (existing_ack if isinstance(existing_ack, str) else None)
    completed_at = (
        str(row["completed_at"]) if already_confirmed and row.get("completed_at")
        else (now or datetime.now(timezone.utc)).isoformat()
    )

    try:
        updated = repository.confirm_submission(
            submission_id=str(request.submission_id),
            status=status,
            acknowledgement_reference=ack,
            completed_at=completed_at,
        )
        if not already_confirmed:
            repository.insert_event(
                {
                    "report_id": report_id,
                    "event_type": status,
                    "channel": kind,
                    "message_safe": (
                        "Resident reported that they sent the email (self-reported, not an official acknowledgement)."
                        if kind == "EMAIL"
                        else "Resident reported that they submitted on the portal (self-reported, not an official acknowledgement)."
                    ),
                    "metadata_safe": {"submission_id": str(request.submission_id)},
                }
            )
    except AppError:
        raise
    except Exception as exc:
        raise HandoffPersistenceError() from exc

    try:
        return _summary(updated)
    except (KeyError, TypeError, ValueError, ValidationError) as exc:
        raise HandoffPersistenceError() from exc


def list_submissions(
    *,
    report_id: str,
    access_token: str,
    settings: Settings,
    repository: HandoffRepository,
    now: datetime | None = None,
) -> SubmissionListResponse:
    report = _authorize(report_id, access_token, settings, repository, now)
    private_channels = set(CHANNEL_KIND)
    try:
        rows = repository.list_submissions(report_id)
        summaries = [
            _summary(row)
            for row in rows
            if row.get("channel") in private_channels
            and row.get("status") in CONFIRMABLE
        ]
    except AppError:
        raise
    except (KeyError, TypeError, ValueError, ValidationError) as exc:
        raise ReportRetrievalError() from exc
    return SubmissionListResponse(report_id=UUID(str(report["id"])), submissions=summaries)
