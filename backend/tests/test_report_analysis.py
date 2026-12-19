"""M2.3 authorized analysis, persistence and concurrency tests."""

import asyncio
import json
from datetime import datetime, timedelta, timezone
from io import BytesIO
from typing import Any
from uuid import UUID

import pytest

from app.core.analysis_concurrency import AnalysisInFlightRegistry
from app.core.errors import (
    AnalysisClaimConflict,
    AnalysisConsentRequiredError,
    AnalysisEvidenceUnavailableError,
    AnalysisExecutionError,
    AnalysisInProgressError,
    AnalysisInvalidResponseError,
    AnalysisQuotaError,
    AppError,
    ReportAccessDeniedError,
)
from app.core.settings import Settings
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.main import create_app
from app.schemas.analysis import IncidentAnalysisResult
from app.services.report_analysis import analyze_report
from PIL import Image


REPORT_ID = "11111111-1111-4111-8111-111111111111"
NOW = datetime(2026, 11, 10, 10, 0, tzinfo=timezone.utc)


def make_image() -> bytes:
    output = BytesIO()
    Image.new("RGB", (16, 16), color=(18, 96, 76)).save(output, format="PNG")
    return output.getvalue()


def make_result() -> IncidentAnalysisResult:
    return IncidentAnalysisResult.model_validate(
        {
            "incident_category": "garbage_accumulation",
            "factual_summary": "Visible waste is accumulated beside a roadside area.",
            "visual_observations": ["Discarded items are visible on the ground."],
            "visible_evidence": ["A mixed waste pile is visible in the image."],
            "uncertainties": ["The image does not establish the source or cause."],
            "confidence_level": "medium",
            "requires_human_review": True,
        }
    )


def make_settings(**overrides: Any) -> Settings:
    return Settings(_env_file=None, **overrides)


def make_report(token: str, *, consent: bool = True, created_at: object = NOW) -> dict[str, object]:
    return {
        "id": REPORT_ID,
        "reference": "NG-2026-ABC234",
        "access_token_hash": hash_report_access_token(token),
        "status": "RECEIVED",
        "user_description": "A large accumulation of garbage is visible near the roadside.",
        "locality": "Bhalswa Dairy",
        "landmark": "Near the local market",
        "image_storage_key": f"{REPORT_ID}/opaque-object.png",
        "image_mime_type": "image/png",
        "image_size_bytes": len(make_image()),
        "consent_ai_processing_at": "2026-11-10T09:00:00Z" if consent else None,
        "created_at": created_at,
        "contact_email": "private@example.test",
    }


class FakeStorage:
    def __init__(self, contents: bytes | None = None, error: Exception | None = None) -> None:
        self.contents = contents if contents is not None else make_image()
        self.error = error
        self.downloads: list[str] = []

    def download(self, object_path: str) -> bytes:
        self.downloads.append(object_path)
        if self.error is not None:
            raise self.error
        return self.contents


class FakeProvider:
    def __init__(
        self,
        *,
        result: IncidentAnalysisResult | dict[str, Any] | None = None,
        error: Exception | None = None,
        started: asyncio.Event | None = None,
        release: asyncio.Event | None = None,
    ) -> None:
        self.result = result if result is not None else make_result()
        self.error = error
        self.started = started
        self.release = release
        self.calls = 0
        self.inputs: list[dict[str, Any]] = []

    async def analyze(self, **kwargs: Any) -> IncidentAnalysisResult | dict[str, Any]:
        self.calls += 1
        self.inputs.append(kwargs)
        if self.started is not None:
            self.started.set()
        if self.release is not None:
            await self.release.wait()
        if self.error is not None:
            raise self.error
        return self.result


class FakeRepository:
    def __init__(self, report: dict[str, object]) -> None:
        self.report = report
        self.analysis: dict[str, Any] | None = None
        self.status_updates: list[tuple[str, str]] = []
        self.failed_marks = 0
        self._claim_id = "33333333-3333-4333-8333-333333333333"

    def get_by_id(self, report_id: str) -> dict[str, object] | None:
        return self.report if report_id == REPORT_ID else None

    def get_analysis_by_report_id(self, report_id: str) -> dict[str, Any] | None:
        if report_id != REPORT_ID:
            return None
        return self.analysis

    def insert_analysis_claim(self, record: dict[str, Any]) -> dict[str, Any]:
        if self.analysis is not None:
            raise AnalysisClaimConflict()
        self.analysis = {
            **record,
            "id": self._claim_id,
            "created_at": NOW.isoformat(),
            "completed_at": None,
            "result": None,
        }
        return self.analysis

    def claim_failed_analysis(self, **kwargs: Any) -> dict[str, Any] | None:
        if self.analysis is None or self.analysis.get("analysis_status") != "FAILED":
            return None
        self.analysis.update(
            {
                "analysis_status": "PROCESSING",
                "provider": kwargs["provider"],
                "model_name": kwargs["model_name"],
                "prompt_version": kwargs["prompt_version"],
                "schema_version": kwargs["schema_version"],
                "completed_at": None,
            }
        )
        return self.analysis

    def complete_analysis(self, **kwargs: Any) -> dict[str, Any]:
        assert self.analysis is not None
        assert self.analysis["analysis_status"] == "PROCESSING"
        result = kwargs["result"]
        self.analysis.update(
            {
                "analysis_status": "COMPLETED",
                "result": result,
                "incident_category": result["incident_category"],
                "factual_summary": result["factual_summary"],
                "visual_observations": result["visual_observations"],
                "visible_evidence": result["visible_evidence"],
                "uncertainties": result["uncertainties"],
                "confidence_level": result["confidence_level"],
                "requires_human_review": result["requires_human_review"],
                "incident_type": kwargs["legacy_incident_type"],
                "prompt_version": kwargs["prompt_version"],
                "schema_version": kwargs["schema_version"],
                "completed_at": kwargs["completed_at"],
                "model_name": self.analysis["model_name"],
            }
        )
        return self.analysis

    def mark_analysis_failed(self, report_id: str) -> None:
        assert report_id == REPORT_ID
        self.failed_marks += 1
        assert self.analysis is not None
        self.analysis["analysis_status"] = "FAILED"

    def update_report_status(self, report_id: str, status: str) -> None:
        self.status_updates.append((report_id, status))
        self.report["status"] = status


async def run_analysis(
    *,
    repository: FakeRepository,
    provider: FakeProvider,
    storage: FakeStorage | None = None,
    settings: Settings | None = None,
    token: str,
    in_flight: AnalysisInFlightRegistry | None = None,
):
    return await analyze_report(
        report_id=REPORT_ID,
        access_token=token,
        settings=settings or make_settings(),
        provider=provider,
        repository=repository,
        storage=storage or FakeStorage(),
        in_flight=in_flight or AnalysisInFlightRegistry(),
        now=NOW,
    )


def test_analysis_endpoint_is_exposed_with_header_only_authentication() -> None:
    openapi = create_app(make_settings(app_env="test")).openapi()
    operation = openapi["paths"]["/api/v1/reports/{report_id}/analysis"]["post"]
    parameters = operation["parameters"]
    token_parameter = next(
        parameter for parameter in parameters if parameter["name"] == "X-Report-Access-Token"
    )
    assert token_parameter["in"] == "header"
    assert all(parameter["in"] != "query" for parameter in parameters)


def test_valid_mock_analysis_downloads_private_image_and_persists_safe_result() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    provider = FakeProvider()
    storage = FakeStorage()

    response = asyncio.run(
        run_analysis(
            repository=repository,
            provider=provider,
            storage=storage,
            token=token,
        )
    )

    assert response.report_id == UUID(REPORT_ID)
    assert response.result.incident_category.value == "garbage_accumulation"
    assert provider.calls == 1
    assert storage.downloads == [f"{REPORT_ID}/opaque-object.png"]
    assert repository.status_updates == [(REPORT_ID, "NEEDS_REVIEW")]
    assert repository.analysis is not None
    assert repository.analysis["provider"] == "mock"
    assert repository.analysis["prompt_version"] == "incident-analysis-prompt-v1"
    assert repository.analysis["schema_version"] == "incident-analysis-result-v1"
    assert token not in json.dumps(repository.analysis)
    assert "contact_email" not in provider.inputs[0]
    assert "contact_phone" not in provider.inputs[0]
    assert "contact_name" not in provider.inputs[0]


def test_invalid_token_is_rejected_before_evidence_or_provider() -> None:
    owner_token = generate_report_access_token()
    repository = FakeRepository(make_report(owner_token))
    provider = FakeProvider()
    storage = FakeStorage()

    with pytest.raises(ReportAccessDeniedError):
        asyncio.run(
            run_analysis(
                repository=repository,
                provider=provider,
                storage=storage,
                token=generate_report_access_token(),
            )
        )

    assert provider.calls == 0
    assert storage.downloads == []


def test_expired_token_is_rejected_before_evidence_or_provider() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(
        make_report(token, created_at=NOW - timedelta(days=31))
    )
    provider = FakeProvider()
    storage = FakeStorage()

    with pytest.raises(ReportAccessDeniedError):
        asyncio.run(
            run_analysis(
                repository=repository,
                provider=provider,
                storage=storage,
                token=token,
            )
        )

    assert provider.calls == 0
    assert storage.downloads == []


def test_missing_consent_is_rejected_after_authorization() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token, consent=False))
    provider = FakeProvider()
    storage = FakeStorage()

    with pytest.raises(AnalysisConsentRequiredError):
        asyncio.run(
            run_analysis(
                repository=repository,
                provider=provider,
                storage=storage,
                token=token,
            )
        )

    assert provider.calls == 0
    assert storage.downloads == []


def test_missing_evidence_fails_without_fabricating_result() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    provider = FakeProvider()
    storage = FakeStorage(error=AnalysisEvidenceUnavailableError())

    with pytest.raises(AnalysisEvidenceUnavailableError):
        asyncio.run(
            run_analysis(
                repository=repository,
                provider=provider,
                storage=storage,
                token=token,
            )
        )

    assert provider.calls == 0
    assert repository.failed_marks == 1
    assert repository.analysis is not None
    assert repository.analysis["analysis_status"] == "FAILED"


@pytest.mark.parametrize(
    "contents",
    [
        b"not-an-image",
        b"\x89PNG\r\n\x1a\n" + b"x" * (1024 * 1024),
    ],
    # Short ids: pytest stores the test id in an env var, which Windows caps at 32767 chars.
    ids=["bad-signature", "oversized-png"],
)
def test_downloaded_image_is_revalidated_for_signature_and_size(contents: bytes) -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    provider = FakeProvider()
    settings = make_settings(max_upload_mb=1)

    with pytest.raises(AppError) as error:
        asyncio.run(
            run_analysis(
                repository=repository,
                provider=provider,
                storage=FakeStorage(contents=contents),
                settings=settings,
                token=token,
            )
        )

    assert getattr(error.value, "code", None) in {
        "IMAGE_TYPE_NOT_ALLOWED",
        "IMAGE_TOO_LARGE",
    }
    assert provider.calls == 0


def test_provider_failure_is_persisted_as_retryable_failure() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    provider = FakeProvider(error=AnalysisQuotaError())

    with pytest.raises(AnalysisQuotaError):
        asyncio.run(run_analysis(repository=repository, provider=provider, token=token))

    assert provider.calls == 1
    assert repository.failed_marks == 1
    assert repository.analysis is not None
    assert repository.analysis["result"] is None


def test_invalid_structured_response_is_rejected_and_not_persisted() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    provider = FakeProvider(result={"incident_category": "unclear", "unexpected": "field"})

    with pytest.raises(AnalysisInvalidResponseError):
        asyncio.run(run_analysis(repository=repository, provider=provider, token=token))

    assert repository.failed_marks == 1
    assert repository.analysis is not None
    assert repository.analysis["result"] is None


def test_completed_analysis_is_returned_without_second_download_or_provider_call() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    provider = FakeProvider()
    storage = FakeStorage()

    first = asyncio.run(
        run_analysis(repository=repository, provider=provider, storage=storage, token=token)
    )
    second = asyncio.run(
        run_analysis(repository=repository, provider=provider, storage=storage, token=token)
    )

    assert second == first
    assert provider.calls == 1
    assert storage.downloads == [f"{REPORT_ID}/opaque-object.png"]


def test_failed_analysis_can_be_retried() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    failing_provider = FakeProvider(error=AnalysisExecutionError())

    with pytest.raises(AnalysisExecutionError):
        asyncio.run(run_analysis(repository=repository, provider=failing_provider, token=token))

    successful_provider = FakeProvider()
    response = asyncio.run(
        run_analysis(repository=repository, provider=successful_provider, token=token)
    )

    assert response.result.requires_human_review is True
    assert failing_provider.calls == 1
    assert successful_provider.calls == 1
    assert repository.analysis is not None
    assert repository.analysis["analysis_status"] == "COMPLETED"


def test_concurrent_same_report_requests_call_provider_once() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    started = asyncio.Event()
    release = asyncio.Event()
    provider = FakeProvider(started=started, release=release)
    in_flight = AnalysisInFlightRegistry()

    async def run_concurrent():
        first = asyncio.create_task(
            run_analysis(
                repository=repository,
                provider=provider,
                token=token,
                in_flight=in_flight,
            )
        )
        await started.wait()
        second = asyncio.create_task(
            run_analysis(
                repository=repository,
                provider=provider,
                token=token,
                in_flight=in_flight,
            )
        )
        release.set()
        return await asyncio.gather(first, second)

    responses = asyncio.run(run_concurrent())
    assert responses[0] == responses[1]
    assert provider.calls == 1


def test_concurrent_failed_requests_do_not_start_a_second_provider_call() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    started = asyncio.Event()
    release = asyncio.Event()
    provider = FakeProvider(
        error=AnalysisExecutionError(),
        started=started,
        release=release,
    )
    in_flight = AnalysisInFlightRegistry()

    async def run_concurrent():
        first = asyncio.create_task(
            run_analysis(
                repository=repository,
                provider=provider,
                token=token,
                in_flight=in_flight,
            )
        )
        await started.wait()
        second = asyncio.create_task(
            run_analysis(
                repository=repository,
                provider=provider,
                token=token,
                in_flight=in_flight,
            )
        )
        release.set()
        return await asyncio.gather(first, second, return_exceptions=True)

    responses = asyncio.run(run_concurrent())
    assert isinstance(responses[0], AnalysisExecutionError)
    assert isinstance(responses[1], AnalysisInProgressError)
    assert provider.calls == 1


def test_stored_image_mime_mismatch_is_rejected() -> None:
    token = generate_report_access_token()
    report = make_report(token)
    report["image_mime_type"] = "image/jpeg"
    repository = FakeRepository(report)
    provider = FakeProvider()

    with pytest.raises(AnalysisEvidenceUnavailableError):
        asyncio.run(run_analysis(repository=repository, provider=provider, token=token))

    assert provider.calls == 0
