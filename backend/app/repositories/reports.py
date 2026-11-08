"""Supabase repository for private report metadata."""

from typing import Any

from supabase import Client

from app.core.errors import (
    DuplicateReportError,
    IdempotencyKeyDatabaseConflict,
    ReportPersistenceError,
    ReportRetrievalError,
)


REPORT_DETAIL_COLUMNS = (
    "id, reference, access_token_hash, status, user_description, "
    "locality, landmark, latitude, longitude, image_storage_key, "
    "image_mime_type, image_size_bytes, created_at"
)


class SupabaseReportRepository:
    """Persist report metadata through Supabase's Data API."""

    def __init__(self, client: Client) -> None:
        self._client = client

    def insert(self, record: dict[str, Any]) -> dict[str, Any]:
        try:
            response = (
                self._client.table("reports")
                .insert(record)
                .select("id, reference, status, created_at")
                .execute()
            )
        except Exception as exc:
            if getattr(exc, "code", None) == "23505":
                error_text = " ".join(
                    str(getattr(exc, field, ""))
                    for field in ("message", "details", "hint")
                ).lower()
                if "idempotency_key_hash" in error_text:
                    raise IdempotencyKeyDatabaseConflict() from exc
                raise DuplicateReportError() from exc
            # Do not expose PostgREST messages, SQL details or PII.
            raise ReportPersistenceError() from exc

        data = response.data
        if isinstance(data, list) and data:
            row = data[0]
        elif isinstance(data, dict):
            row = data
        else:
            raise ReportPersistenceError()

        if not isinstance(row, dict):
            raise ReportPersistenceError()
        return row

    def find_by_idempotency_key_hash(self, key_hash: str) -> dict[str, Any] | None:
        try:
            response = (
                self._client.table("reports")
                .select("id, reference, status, created_at, idempotency_payload_hash")
                .eq("idempotency_key_hash", key_hash)
                .limit(1)
                .execute()
            )
        except Exception as exc:
            raise ReportPersistenceError() from exc

        data = response.data
        if not isinstance(data, list) or not data:
            return None
        row = data[0]
        if not isinstance(row, dict):
            raise ReportPersistenceError()
        return row

    def get_by_id(self, report_id: str) -> dict[str, Any] | None:
        """Load internal report fields needed for token authorization and display."""

        return self._get_one("id", report_id)

    def get_by_reference(self, reference: str) -> dict[str, Any] | None:
        """Load the same internal fields using the human-facing report reference."""

        return self._get_one("reference", reference)

    def _get_one(self, column: str, value: str) -> dict[str, Any] | None:

        try:
            response = (
                self._client.table("reports")
                .select(REPORT_DETAIL_COLUMNS)
                .eq(column, value)
                .limit(1)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc

        data = response.data
        if not isinstance(data, list) or not data:
            return None
        row = data[0]
        if not isinstance(row, dict):
            raise ReportRetrievalError()
        return row

    def list_events(self, report_id: str) -> list[dict[str, Any]]:
        """Return only the safe event fields used by the resident timeline."""

        try:
            response = (
                self._client.table("report_events")
                .select("id, event_type, channel, message_safe, created_at")
                .eq("report_id", report_id)
                .order("created_at", desc=False)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc

        data = response.data
        if not isinstance(data, list):
            raise ReportRetrievalError()
        return [row for row in data if isinstance(row, dict)]
