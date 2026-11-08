"""Authorization and safe response assembly for report retrieval."""

import re
from datetime import datetime, timedelta, timezone
from uuid import UUID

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

    try:
        report_uuid = UUID(report_id)
    except ValueError as exc:
        raise ReportAccessDeniedError() from exc

    row = repository.get_by_id(str(report_uuid))
    return _authorize_and_build_report(
        row=row,
        access_token=access_token,
        repository=repository,
        storage=storage,
        token_ttl_days=token_ttl_days,
        signed_url_ttl_seconds=signed_url_ttl_seconds,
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
    return _authorize_and_build_report(
        row=row,
        access_token=access_token,
        repository=repository,
        storage=storage,
        token_ttl_days=token_ttl_days,
        signed_url_ttl_seconds=signed_url_ttl_seconds,
        now=now,
    )


def _authorize_and_build_report(
    *,
    row: dict[str, object] | None,
    access_token: str,
    repository: SupabaseReportRepository,
    storage: SupabaseEvidenceStorage,
    token_ttl_days: int,
    signed_url_ttl_seconds: int,
    now: datetime | None,
) -> ReportDetailResponse:
    if row is None:
        raise ReportAccessDeniedError()

    try:
        report_uuid = UUID(str(row["id"]))
    except (KeyError, TypeError, ValueError) as exc:
        raise ReportAccessDeniedError() from exc

    stored_hash = row.get("access_token_hash")
    if not isinstance(stored_hash, str) or not verify_report_access_token(access_token, stored_hash):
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
