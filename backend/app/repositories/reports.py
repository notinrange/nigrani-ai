"""Supabase repository for private report metadata."""

from typing import Any

from supabase import Client

from app.core.errors import DuplicateReportError, ReportPersistenceError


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
