"""Authorized report analysis orchestration and persistence."""

from datetime import datetime, timezone
from typing import Any, Protocol
from uuid import UUID

from pydantic import ValidationError

from app.core.analysis_concurrency import AnalysisInFlightRegistry
from app.core.errors import (
    AnalysisClaimConflict,
    AnalysisConsentRequiredError,
    AnalysisEvidenceUnavailableError,
    AnalysisExecutionError,
    AnalysisInProgressError,
    AnalysisInvalidResponseError,
    AnalysisPersistenceError,
    AppError,
)
from app.core.settings import Settings
from app.providers.analysis import AnalysisProvider
from app.schemas.analysis import IncidentAnalysisResponse, IncidentAnalysisResult
from app.services.image_validation import validate_image_bytes
from app.services.report_access import authorize_report_for_access


ANALYSIS_PROMPT_VERSION = "incident-analysis-prompt-v1"
ANALYSIS_SCHEMA_VERSION = "incident-analysis-result-v1"

_LEGACY_INCIDENT_TYPES = {
    "garbage_accumulation": "GARBAGE_ACCUMULATION",
    "suspected_open_waste_burning": "OPEN_WASTE_BURNING_SUSPECTED",
    "visible_smoke_or_haze": "VISIBLE_SMOKE_UNCLEAR_SOURCE",
    "other": "OTHER_WASTE_INCIDENT",
    "sewage_or_stagnant_water": "UNCERTAIN",
    "construction_dust_or_debris": "UNCERTAIN",
    "unclear": "UNCERTAIN",
}


class AnalysisRepository(Protocol):
    def get_by_id(self, report_id: str) -> dict[str, object] | None: ...

    def get_analysis_by_report_id(self, report_id: str) -> dict[str, Any] | None: ...

    def insert_analysis_claim(self, record: dict[str, Any]) -> dict[str, Any]: ...

    def claim_failed_analysis(
        self,
        *,
        report_id: str,
        provider: str,
        model_name: str,
        prompt_version: str,
        schema_version: str,
    ) -> dict[str, Any] | None: ...

    def complete_analysis(
        self,
        *,
        report_id: str,
        result: dict[str, Any],
        legacy_incident_type: str,
        prompt_version: str,
        schema_version: str,
        completed_at: str,
    ) -> dict[str, Any]: ...

    def mark_analysis_failed(self, report_id: str) -> None: ...

    def update_report_status(self, report_id: str, status: str) -> None: ...


class AnalysisStorage(Protocol):
    def download(self, object_path: str) -> bytes: ...


def _provider_model(settings: Settings) -> tuple[str, str]:
    if settings.ai_provider == "adk_gemini":
        return settings.ai_provider, settings.gemini_model
    return settings.ai_provider, "mock"


def _parse_timestamp(value: object) -> datetime:
    if isinstance(value, datetime):
        parsed = value
    elif isinstance(value, str):
        try:
            parsed = datetime.fromisoformat(value.replace("Z", "+00:00"))
        except ValueError as exc:
            raise AnalysisPersistenceError() from exc
    else:
        raise AnalysisPersistenceError()
    return parsed.replace(tzinfo=timezone.utc) if parsed.tzinfo is None else parsed


def _response_from_row(row: dict[str, Any]) -> IncidentAnalysisResponse:
    if row.get("analysis_status") != "COMPLETED":
        raise AnalysisInProgressError()
    result_payload = row.get("result")
    if not isinstance(result_payload, dict):
        raise AnalysisPersistenceError()
    try:
        result = IncidentAnalysisResult.model_validate(result_payload)
        return IncidentAnalysisResponse(
            report_id=UUID(str(row["report_id"])),
            analysis_id=UUID(str(row["id"])),
            provider=row["provider"],
            model_name=str(row["model_name"]),
            prompt_version=str(row["prompt_version"]),
            schema_version=str(row["schema_version"]),
            created_at=_parse_timestamp(row.get("completed_at") or row.get("created_at")),
            result=result,
        )
    except (KeyError, TypeError, ValueError, ValidationError) as exc:
        raise AnalysisPersistenceError() from exc


def _safe_mark_failed(repository: AnalysisRepository, report_id: str) -> None:
    try:
        repository.mark_analysis_failed(report_id)
    except Exception:
        # Preserve the original safe provider/storage error. The next request
        # will still see the database claim and return a safe in-progress error.
        pass


def _existing_result(
    row: dict[str, Any] | None,
) -> IncidentAnalysisResponse | None:
    if row is None:
        return None
    if row.get("analysis_status") == "COMPLETED":
        return _response_from_row(row)
    if row.get("analysis_status") == "PROCESSING":
        raise AnalysisInProgressError()
    if row.get("analysis_status") != "FAILED":
        raise AnalysisPersistenceError()
    return None


def _claim_analysis(
    *,
    repository: AnalysisRepository,
    report_id: str,
    provider_name: str,
    model_name: str,
    allow_failed_retry: bool = True,
) -> IncidentAnalysisResponse | None:
    existing = repository.get_analysis_by_report_id(report_id)
    cached = _existing_result(existing)
    if cached is not None:
        return cached

    if existing is not None:
        if not allow_failed_retry:
            raise AnalysisInProgressError()
        claimed = repository.claim_failed_analysis(
            report_id=report_id,
            provider=provider_name,
            model_name=model_name,
            prompt_version=ANALYSIS_PROMPT_VERSION,
            schema_version=ANALYSIS_SCHEMA_VERSION,
        )
        if claimed is not None:
            return None
        current = repository.get_analysis_by_report_id(report_id)
        cached = _existing_result(current)
        if cached is not None:
            return cached
        raise AnalysisInProgressError()

    claim = {
        "report_id": report_id,
        "provider": provider_name,
        "model_name": model_name,
        "incident_type": "UNCERTAIN",
        "observations": [],
        "uncertainties": ["Analysis is in progress."],
        "confidence_band": "UNKNOWN",
        "suggested_route": "NEEDS_MANUAL_REVIEW",
        "prompt_version": ANALYSIS_PROMPT_VERSION,
        "schema_version": ANALYSIS_SCHEMA_VERSION,
        "analysis_status": "PROCESSING",
    }
    try:
        repository.insert_analysis_claim(claim)
    except AnalysisClaimConflict:
        current = repository.get_analysis_by_report_id(report_id)
        cached = _existing_result(current)
        if cached is not None:
            return cached
        raise AnalysisInProgressError() from None
    return None


async def analyze_report(
    *,
    report_id: str,
    access_token: str,
    settings: Settings,
    provider: AnalysisProvider,
    repository: AnalysisRepository,
    storage: AnalysisStorage,
    in_flight: AnalysisInFlightRegistry,
    now: datetime | None = None,
) -> IncidentAnalysisResponse:
    """Authorize, analyze and persist one report assessment."""

    async with in_flight.lock(report_id) as waited_for_existing_request:
        report = authorize_report_for_access(
            report_id=report_id,
            access_token=access_token,
            repository=repository,  # type: ignore[arg-type]
            token_ttl_days=settings.report_access_token_ttl_days,
            now=now,
        )

        if not report.get("consent_ai_processing_at"):
            raise AnalysisConsentRequiredError()

        provider_name, model_name = _provider_model(settings)
        cached = _claim_analysis(
            repository=repository,
            report_id=report_id,
            provider_name=provider_name,
            model_name=model_name,
            allow_failed_retry=not waited_for_existing_request,
        )
        if cached is not None:
            return cached

        completed_row: dict[str, Any] | None = None
        try:
            object_path = report.get("image_storage_key")
            stored_mime_type = report.get("image_mime_type")
            description = report.get("user_description")
            locality = report.get("locality")
            landmark = report.get("landmark")
            if not all(
                isinstance(value, str) and value
                for value in (object_path, stored_mime_type, description, locality)
            ):
                raise AnalysisPersistenceError()

            image_bytes = storage.download(object_path)
            validated_image = validate_image_bytes(image_bytes, settings)
            if validated_image.mime_type != stored_mime_type:
                raise AnalysisEvidenceUnavailableError()

            result = await provider.analyze(
                image_bytes=image_bytes,
                mime_type=validated_image.mime_type,
                description=description,
                locality=locality,
                landmark=landmark if isinstance(landmark, str) else None,
            )
            try:
                validated_result = IncidentAnalysisResult.model_validate(
                    result.model_dump(mode="json")
                    if isinstance(result, IncidentAnalysisResult)
                    else result
                )
            except (ValidationError, TypeError, ValueError):
                raise AnalysisInvalidResponseError() from None

            result_payload = validated_result.model_dump(mode="json")
            completed_at = (now or datetime.now(timezone.utc)).isoformat()
            completed_row = repository.complete_analysis(
                report_id=report_id,
                result=result_payload,
                legacy_incident_type=_LEGACY_INCIDENT_TYPES[
                    validated_result.incident_category.value
                ],
                prompt_version=ANALYSIS_PROMPT_VERSION,
                schema_version=ANALYSIS_SCHEMA_VERSION,
                completed_at=completed_at,
            )
        except AppError:
            if completed_row is None:
                _safe_mark_failed(repository, report_id)
            raise
        except Exception as exc:
            if completed_row is None:
                _safe_mark_failed(repository, report_id)
            raise AnalysisExecutionError() from exc

        try:
            repository.update_report_status(report_id, "NEEDS_REVIEW")
        except AppError:
            raise
        except Exception as exc:
            raise AnalysisPersistenceError() from exc

        return _response_from_row(completed_row)
