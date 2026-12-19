"""Supabase repository for private report metadata."""

from typing import Any

from supabase import Client

from app.core.errors import (
    AnalysisClaimConflict,
    AnalysisPersistenceError,
    ComplaintDraftPersistenceError,
    DuplicateReportError,
    HandoffPersistenceError,
    IdempotencyKeyDatabaseConflict,
    ReportPersistenceError,
    ReportRetrievalError,
    SocialDraftPersistenceError,
)


REPORT_DETAIL_COLUMNS = (
    "id, reference, access_token_hash, status, user_description, "
    "locality, landmark, latitude, longitude, state_code, city, image_storage_key, "
    "image_mime_type, image_size_bytes, consent_ai_processing_at, created_at, user_id"
)

# Never selects recipient, subject or body: responses only need safe status fields.
SUBMISSION_COLUMNS = (
    "id, report_id, channel, status, authority_name, acknowledgement_reference, completed_at, created_at"
)

COMPLAINT_CONTACT_COLUMNS = (
    "contact_name, contact_email, contact_phone, include_contact_in_complaint"
)

ANALYSIS_COLUMNS = (
    "id, report_id, provider, model_name, incident_type, observations, "
    "uncertainties, confidence_band, suggested_route, raw_provider_output_redacted, "
    "incident_category, factual_summary, visual_observations, visible_evidence, "
    "confidence_level, requires_human_review, prompt_version, schema_version, "
    "analysis_status, result, completed_at, created_at"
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

    def get_analysis_by_report_id(self, report_id: str) -> dict[str, Any] | None:
        """Load only the persisted analysis fields needed by the service."""

        try:
            response = (
                self._client.table("incident_analyses")
                .select(ANALYSIS_COLUMNS)
                .eq("report_id", report_id)
                .limit(1)
                .execute()
            )
        except Exception as exc:
            raise AnalysisPersistenceError() from exc

        data = response.data
        if not isinstance(data, list) or not data:
            return None
        row = data[0]
        if not isinstance(row, dict):
            raise AnalysisPersistenceError()
        return row

    def insert_analysis_claim(self, record: dict[str, Any]) -> dict[str, Any]:
        """Create the unique processing claim before invoking the provider."""

        try:
            response = (
                self._client.table("incident_analyses")
                .insert(record)
                .select(ANALYSIS_COLUMNS)
                .execute()
            )
        except Exception as exc:
            if getattr(exc, "code", None) == "23505":
                raise AnalysisClaimConflict() from exc
            raise AnalysisPersistenceError() from exc
        return self._one_analysis_row(response.data)

    def claim_failed_analysis(
        self,
        *,
        report_id: str,
        provider: str,
        model_name: str,
        prompt_version: str,
        schema_version: str,
    ) -> dict[str, Any] | None:
        """Atomically move one failed row back to processing."""

        try:
            response = (
                self._client.table("incident_analyses")
                .update(
                    {
                        "analysis_status": "PROCESSING",
                        "provider": provider,
                        "model_name": model_name,
                        "prompt_version": prompt_version,
                        "schema_version": schema_version,
                        "completed_at": None,
                    }
                )
                .eq("report_id", report_id)
                .eq("analysis_status", "FAILED")
                .select(ANALYSIS_COLUMNS)
                .execute()
            )
        except Exception as exc:
            raise AnalysisPersistenceError() from exc
        return self._optional_analysis_row(response.data)

    def complete_analysis(
        self,
        *,
        report_id: str,
        result: dict[str, Any],
        legacy_incident_type: str,
        prompt_version: str,
        schema_version: str,
        completed_at: str,
    ) -> dict[str, Any]:
        """Persist the validated result and mark the unique claim complete."""

        try:
            response = (
                self._client.table("incident_analyses")
                .update(
                    {
                        "analysis_status": "COMPLETED",
                        "incident_type": legacy_incident_type,
                        "observations": result["visual_observations"],
                        "uncertainties": result["uncertainties"],
                        "confidence_band": str(result["confidence_level"]).upper(),
                        "suggested_route": "NEEDS_MANUAL_REVIEW",
                        "incident_category": result["incident_category"],
                        "factual_summary": result["factual_summary"],
                        "visual_observations": result["visual_observations"],
                        "visible_evidence": result["visible_evidence"],
                        "confidence_level": result["confidence_level"],
                        "requires_human_review": result["requires_human_review"],
                        "result": result,
                        "prompt_version": prompt_version,
                        "schema_version": schema_version,
                        "completed_at": completed_at,
                    }
                )
                .eq("report_id", report_id)
                .eq("analysis_status", "PROCESSING")
                .select(ANALYSIS_COLUMNS)
                .execute()
            )
        except Exception as exc:
            raise AnalysisPersistenceError() from exc
        return self._one_analysis_row(response.data)

    def mark_analysis_failed(self, report_id: str) -> None:
        """Release a failed claim so a later request can retry safely."""

        try:
            self._client.table("incident_analyses").update(
                {
                    "analysis_status": "FAILED",
                    "completed_at": None,
                    "result": None,
                }
            ).eq("report_id", report_id).eq("analysis_status", "PROCESSING").execute()
        except Exception as exc:
            raise AnalysisPersistenceError() from exc

    def get_complaint_contact(self, report_id: str) -> dict[str, Any] | None:
        """Load contact fields only for the private complaint draft; never for display."""

        try:
            response = (
                self._client.table("reports")
                .select(COMPLAINT_CONTACT_COLUMNS)
                .eq("id", report_id)
                .limit(1)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc

        data = response.data
        if not isinstance(data, list) or not data:
            return None
        row = data[0]
        return row if isinstance(row, dict) else None

    def record_complaint_draft(
        self,
        *,
        report_id: str,
        resident_description: str,
        update_status: bool,
        event: dict[str, Any],
    ) -> None:
        """Store the resident-reviewed summary and append a safe timeline event."""

        changes: dict[str, Any] = {"resident_description": resident_description}
        if update_status:
            changes["status"] = "DRAFT_READY"
        try:
            self._client.table("reports").update(changes).eq("id", report_id).execute()
            self._client.table("report_events").insert(event).execute()
        except Exception as exc:
            raise ComplaintDraftPersistenceError() from exc

    # --- M3.4–M3.6 handoff records ------------------------------------------------

    def insert_submission(self, record: dict[str, Any]) -> dict[str, Any]:
        try:
            response = (
                self._client.table("report_submissions")
                .insert(record)
                .select(SUBMISSION_COLUMNS)
                .execute()
            )
        except Exception as exc:
            raise HandoffPersistenceError() from exc
        return self._one_row(response.data, HandoffPersistenceError)

    def mark_private_handoff_consent(self, report_id: str, at: str) -> None:
        """Record the first private-handoff approval time; never overwrite it."""

        try:
            self._client.table("reports").update({"consent_private_handoff_at": at}).eq(
                "id", report_id
            ).is_("consent_private_handoff_at", "null").execute()
        except Exception as exc:
            raise HandoffPersistenceError() from exc

    def insert_event(self, event: dict[str, Any]) -> None:
        try:
            self._client.table("report_events").insert(event).execute()
        except Exception as exc:
            raise HandoffPersistenceError() from exc

    def get_submission(self, report_id: str, submission_id: str) -> dict[str, Any] | None:
        try:
            response = (
                self._client.table("report_submissions")
                .select(SUBMISSION_COLUMNS)
                .eq("id", submission_id)
                .eq("report_id", report_id)
                .limit(1)
                .execute()
            )
        except Exception as exc:
            raise HandoffPersistenceError() from exc
        data = response.data
        if not isinstance(data, list) or not data or not isinstance(data[0], dict):
            return None
        return data[0]

    def confirm_submission(
        self,
        *,
        submission_id: str,
        status: str,
        acknowledgement_reference: str | None,
        completed_at: str,
    ) -> dict[str, Any]:
        try:
            response = (
                self._client.table("report_submissions")
                .update(
                    {
                        "status": status,
                        "acknowledgement_reference": acknowledgement_reference,
                        "completed_at": completed_at,
                    }
                )
                .eq("id", submission_id)
                .select(SUBMISSION_COLUMNS)
                .execute()
            )
        except Exception as exc:
            raise HandoffPersistenceError() from exc
        return self._one_row(response.data, HandoffPersistenceError)

    def list_submissions(self, report_id: str) -> list[dict[str, Any]]:
        try:
            response = (
                self._client.table("report_submissions")
                .select(SUBMISSION_COLUMNS)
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

    # --- Signed-in residents (D-011) -----------------------------------------------------

    def list_by_user(self, user_id: str, limit: int = 50) -> list[dict[str, Any]]:
        try:
            response = (
                self._client.table("reports")
                .select("id, reference, status, locality, state_code, city, created_at")
                .eq("user_id", user_id)
                .order("created_at", desc=True)
                .limit(limit)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc
        data = response.data
        return [row for row in data if isinstance(row, dict)] if isinstance(data, list) else []

    # --- Authority contacts ------------------------------------------------------------

    CONTACT_COLUMNS = (
        "id, state_code, city, authority_name, channel_type, value, handle, categories, priority, active"
    )

    def list_active_contacts(self, state_codes: list[str]) -> list[dict[str, Any]]:
        try:
            response = (
                self._client.table("authority_contacts")
                .select(self.CONTACT_COLUMNS)
                .eq("active", True)
                .in_("state_code", state_codes)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc
        data = response.data
        return [row for row in data if isinstance(row, dict)] if isinstance(data, list) else []

    def list_all_active_contacts(self) -> list[dict[str, Any]]:
        try:
            response = (
                self._client.table("authority_contacts")
                .select(self.CONTACT_COLUMNS)
                .eq("active", True)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc
        data = response.data
        return [row for row in data if isinstance(row, dict)] if isinstance(data, list) else []

    # --- M4 social drafts ------------------------------------------------------------

    def get_social_context(self, report_id: str) -> dict[str, Any] | None:
        """Reviewed summary plus contact values, used only to scrub them from public text."""

        try:
            response = (
                self._client.table("reports")
                .select("resident_description, contact_name, contact_email, contact_phone")
                .eq("id", report_id)
                .limit(1)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc
        data = response.data
        if not isinstance(data, list) or not data or not isinstance(data[0], dict):
            return None
        return data[0]

    def get_latest_reviewed_category(self, report_id: str) -> str | None:
        try:
            response = (
                self._client.table("report_events")
                .select("metadata_safe, created_at")
                .eq("report_id", report_id)
                .eq("event_type", "COMPLAINT_DRAFT_READY")
                .order("created_at", desc=True)
                .limit(1)
                .execute()
            )
        except Exception as exc:
            raise ReportRetrievalError() from exc
        data = response.data
        if not isinstance(data, list) or not data or not isinstance(data[0], dict):
            return None
        metadata = data[0].get("metadata_safe")
        category = metadata.get("reviewed_category") if isinstance(metadata, dict) else None
        return category if isinstance(category, str) else None

    def mark_public_sharing_consent(self, report_id: str, at: str) -> None:
        """Record the first separate public-sharing consent time; never overwrite it."""

        try:
            self._client.table("reports").update({"consent_public_sharing_at": at}).eq(
                "id", report_id
            ).is_("consent_public_sharing_at", "null").execute()
        except Exception as exc:
            raise SocialDraftPersistenceError() from exc

    @staticmethod
    def _one_row(data: Any, error: type[Exception]) -> dict[str, Any]:
        row = data[0] if isinstance(data, list) and data else data
        if not isinstance(row, dict):
            raise error()
        return row

    def update_report_status(self, report_id: str, status: str) -> None:
        try:
            self._client.table("reports").update({"status": status}).eq(
                "id", report_id
            ).execute()
        except Exception as exc:
            raise AnalysisPersistenceError() from exc

    @staticmethod
    def _one_analysis_row(data: Any) -> dict[str, Any]:
        row = data[0] if isinstance(data, list) and data else data
        if not isinstance(row, dict):
            raise AnalysisPersistenceError()
        return row

    @staticmethod
    def _optional_analysis_row(data: Any) -> dict[str, Any] | None:
        if isinstance(data, list) and not data:
            return None
        return SupabaseReportRepository._one_analysis_row(data)
