"""Authorization and safe response assembly for report retrieval."""

import re
from datetime import datetime, timedelta, timezone
from uuid import UUID

from app.core.auth import current_owner_id
from app.core.jurisdictions import state_name
from app.core.errors import ReportAccessDeniedError
from app.core.tokens import verify_report_access_token
from app.repositories.reports import SupabaseReportRepository
from app.schemas.report import (
    ReportDetailResponse,
    ReportEvidenceResponse,
    ReportEventResponse,
)
from app.storage.evidence import SupabaseEvidenceStorage


REPORT_REFERENCE_PATTERN = re.compile(r"^NG-\d{4}-[A-Z0-9]{6}$")


def _parse_timestamp(value: object) -> datetime:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError as exc:
            raise ReportAccessDeniedError() from exc
    else:
        raise ReportAccessDeniedError()
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed


def get_report_for_access(
    *,
    report_id: str,
    access_token: str,
    repository: SupabaseReportRepository,
    storage: SupabaseEvidenceStorage,
    token_ttl_days: int,
    signed_url_ttl_seconds: int,
    now: datetime | None = None,
) -> ReportDetailResponse:
    """Authorize a report token before reading or signing any private evidence."""

    row = authorize_report_for_access(
        report_id=report_id,
        access_token=access_token,
        repository=repository,
        token_ttl_days=token_ttl_days,
        now=now,
    )
    return _build_report_response(
        row=row,
        repository=repository,
        storage=storage,
        signed_url_ttl_seconds=signed_url_ttl_seconds,
        now=now,
    )


def authorize_report_for_access(
    *,
    report_id: str,
    access_token: str,
    repository: SupabaseReportRepository,
    token_ttl_days: int,
    now: datetime | None = None,
) -> dict[str, object]:
    """Authorize a report and return internal metadata for another service.

    This is the shared authorization boundary for report retrieval and analysis.
    Callers must not expose the returned storage key, token hash or contact data.
    """

    try:
        report_uuid = UUID(report_id)
    except ValueError as exc:
        raise ReportAccessDeniedError() from exc

    row = repository.get_by_id(str(report_uuid))
    return _authorize_report_row(
        row=row,
        access_token=access_token,
        repository=repository,
        token_ttl_days=token_ttl_days,
        now=now,
    )


def get_report_for_reference_access(
    *,
    reference: str,
    access_token: str,
    repository: SupabaseReportRepository,
    storage: SupabaseEvidenceStorage,
    token_ttl_days: int,
    signed_url_ttl_seconds: int,
    now: datetime | None = None,
) -> ReportDetailResponse:
    """Resolve a validated reference and reuse the UUID authorization path."""

    normalized_reference = reference.strip().upper()
    if not REPORT_REFERENCE_PATTERN.fullmatch(normalized_reference):
        raise ReportAccessDeniedError()

    row = repository.get_by_reference(normalized_reference)
    authorized_row = _authorize_report_row(
        row=row,
        access_token=access_token,
        repository=repository,
        token_ttl_days=token_ttl_days,
        now=now,
    )
    return _build_report_response(
        row=authorized_row,
        repository=repository,
        storage=storage,
        signed_url_ttl_seconds=signed_url_ttl_seconds,
        now=now,
    )


def _authorize_report_row(
    *,
    row: dict[str, object] | None,
    access_token: str,
    repository: SupabaseReportRepository,
    token_ttl_days: int,
    now: datetime | None,
) -> dict[str, object]:
    if row is None:
        raise ReportAccessDeniedError()

    try:
        report_uuid = UUID(str(row["id"]))
    except (KeyError, TypeError, ValueError) as exc:
        raise ReportAccessDeniedError() from exc

    owner_id = current_owner_id()
    row_user = row.get("user_id")
    is_owner = owner_id is not None and row_user is not None and str(row_user) == owner_id

    if not is_owner:
        # Anonymous path: the report access token must match and be within its lifetime.
        stored_hash = row.get("access_token_hash")
        if (
            not access_token
            or not isinstance(stored_hash, str)
            or not verify_report_access_token(access_token, stored_hash)
        ):
            raise ReportAccessDeniedError()

        submitted_at = _parse_timestamp(row.get("created_at"))
        current_time = now or datetime.now(timezone.utc)
        if current_time.tzinfo is None:
            current_time = current_time.replace(tzinfo=timezone.utc)
        if current_time >= submitted_at + timedelta(days=token_ttl_days):
            raise ReportAccessDeniedError()

    object_path = row.get("image_storage_key")
    if not isinstance(object_path, str) or not object_path:
        raise ReportAccessDeniedError()

    return row


def _build_report_response(
    *,
    row: dict[str, object],
    repository: SupabaseReportRepository,
    storage: SupabaseEvidenceStorage,
    signed_url_ttl_seconds: int,
    now: datetime | None,
) -> ReportDetailResponse:
    try:
        report_uuid = UUID(str(row["id"]))
        submitted_at = _parse_timestamp(row.get("created_at"))
    except (KeyError, TypeError, ValueError) as exc:
        raise ReportAccessDeniedError() from exc

    current_time = now or datetime.now(timezone.utc)
    if current_time.tzinfo is None:
        current_time = current_time.replace(tzinfo=timezone.utc)

    object_path = row.get("image_storage_key")
    if not isinstance(object_path, str) or not object_path:
        raise ReportAccessDeniedError()

    signed_url = storage.create_signed_url(object_path, signed_url_ttl_seconds)
    signed_url_expires_at = current_time + timedelta(seconds=signed_url_ttl_seconds)

    raw_events = repository.list_events(str(report_uuid))
    events = [
        ReportEventResponse(
            id=event["id"],
            event_type=event.get("event_type", ""),
            channel=event.get("channel"),
            message=event.get("message_safe"),
            created_at=event["created_at"],
        )
        for event in raw_events
    ]

    return ReportDetailResponse(
        report_id=report_uuid,
        reference=str(row["reference"]),
        description=str(row["user_description"]),
        locality=str(row["locality"]),
        landmark=row.get("landmark"),
        state_code=row.get("state_code"),
        state_name=state_name(row.get("state_code")),
        city=row.get("city"),
        latitude=row.get("latitude"),
        longitude=row.get("longitude"),
        submitted_at=submitted_at,
        status=str(row["status"]),
        evidence=ReportEvidenceResponse(
            mime_type=row["image_mime_type"],
            size_bytes=row["image_size_bytes"],
            signed_url=signed_url,
            signed_url_expires_at=signed_url_expires_at,
        ),
        events=events,
    )
