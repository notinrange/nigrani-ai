"""M3.2 complaint-draft service and endpoint tests (mock data only)."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.routes import reports as reports_routes
from app.core.errors import (
    ComplaintAnalysisNotReadyError,
    ComplaintDraftPersistenceError,
    HumanReviewRequiredError,
    ReportAccessDeniedError,
)
from app.core.settings import Settings
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.main import create_app
from app.schemas.analysis import IncidentCategory
from app.schemas.complaint import ComplaintChannel, ComplaintDraftRequest
from app.services.complaint_draft import create_complaint_draft


REPORT_ID = "11111111-1111-4111-8111-111111111111"
NOW = datetime(2026, 12, 19, 10, 0, tzinfo=timezone.utc)
CONTACT = {
    "contact_name": "Asha Resident",
    "contact_email": "asha@example.test",
    "contact_phone": "+91-90000-00000",
}


def make_settings(**overrides: Any) -> Settings:
    base = {
        "cpcb_complaint_email": "complaints@cpcb.example.test",
        "mcd_official_complaint_url": "https://mcd.example.test/complaint",
        "cm_jansunwai_complaint_url": "https://cm.example.test/onlineComplaint",
    }
    base.update(overrides)
    return Settings(_env_file=None, **base)


def make_report(token: str, **overrides: Any) -> dict[str, object]:
    row: dict[str, object] = {
        "id": REPORT_ID,
        "reference": "NG-2026-ABC234",
        "access_token_hash": hash_report_access_token(token),
        "status": "NEEDS_REVIEW",
        "user_description": "A large pile of garbage near the roadside has not been cleared for days.",
        "locality": "Bhalswa Dairy",
        "landmark": "Near the local market",
        "latitude": 28.76237,
        "longitude": 77.1673,
        "image_storage_key": f"{REPORT_ID}/opaque-object.png",
        "image_mime_type": "image/png",
        "image_size_bytes": 1234,
        "consent_ai_processing_at": "2026-12-19T09:00:00Z",
        "created_at": "2026-12-19T09:00:00Z",
    }
    row.update(overrides)
    return row


def make_request(**overrides: Any) -> ComplaintDraftRequest:
    payload: dict[str, Any] = {
        "reviewed_category": "garbage_accumulation",
        "reviewed_summary": "Mixed waste is piled beside the road next to a water body.",
        "human_confirmed": True,
    }
    payload.update(overrides)
    return ComplaintDraftRequest.model_validate(payload)


class FakeRepository:
    def __init__(
        self,
        report: dict[str, object],
        *,
        analysis_status: str | None = "COMPLETED",
        contact: dict[str, Any] | None = None,
        include_contact: bool = False,
        record_error: Exception | None = None,
    ) -> None:
        self.report = report
        self.analysis = (
            None if analysis_status is None else {"report_id": REPORT_ID, "analysis_status": analysis_status}
        )
        self.contact = {**(contact or CONTACT), "include_contact_in_complaint": include_contact}
        self.record_error = record_error
        self.recorded: list[dict[str, Any]] = []
        self.contact_reads = 0

    def get_by_id(self, report_id: str) -> dict[str, object] | None:
        return self.report if report_id == REPORT_ID else None

    def get_analysis_by_report_id(self, report_id: str) -> dict[str, Any] | None:
        return self.analysis

    def get_complaint_contact(self, report_id: str) -> dict[str, Any] | None:
        self.contact_reads += 1
        return self.contact

    def record_complaint_draft(self, **kwargs: Any) -> None:
        if self.record_error is not None:
            raise self.record_error
        self.recorded.append(kwargs)


def draft(token: str, repository: FakeRepository, request: ComplaintDraftRequest | None = None, **settings: Any):
    return create_complaint_draft(
        report_id=REPORT_ID,
        access_token=token,
        request=request or make_request(),
        settings=make_settings(**settings),
        repository=repository,  # type: ignore[arg-type]
        now=NOW,
    )


def test_draft_is_built_from_reviewed_data_and_routed_deterministically() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))

    response = draft(token, repository)

    assert response.reference == "NG-2026-ABC234"
    assert response.reviewed_category is IncidentCategory.garbage_accumulation
    assert response.route.status == "SUGGESTED"
    assert response.route.recommended_channel is ComplaintChannel.MCD_GUIDED
    assert response.draft.subject == "Resident report NG-2026-ABC234: garbage accumulation at Bhalswa Dairy"
    body = response.draft.body
    assert "Mixed waste is piled beside the road next to a water body." in body
    assert "has not been cleared for days" in body
    assert "Landmark: Near the local market" in body
    assert "19 December 2026" in body
    assert "not affiliated with any government authority" in body
    assert "does not establish the source or cause" in body
    assert "Attach the original incident photo" in response.attachment_instruction
    assert "not sent or submitted" in response.disclaimer


def test_contact_and_coordinates_are_excluded_by_default() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token), include_contact=False)

    response = draft(token, repository)

    assert response.contact_included is False
    assert response.coordinates_included is False
    for private_value in (*CONTACT.values(), "28.76237", "77.1673"):
        assert private_value not in response.draft.body
        assert private_value not in response.draft.subject
    assert response.draft.body.endswith("A concerned resident")


def test_contact_is_included_only_when_resident_opted_in() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token), include_contact=True)

    response = draft(token, repository)

    assert response.contact_included is True
    assert "Email: asha@example.test" in response.draft.body
    assert "Phone: +91-90000-00000" in response.draft.body
    assert response.draft.body.endswith("Asha Resident")


def test_coordinates_need_explicit_request_and_stored_values() -> None:
    token = generate_report_access_token()

    with_coords = draft(token, FakeRepository(make_report(token)), make_request(include_coordinates=True))
    assert with_coords.coordinates_included is True
    assert "Map coordinates: 28.76237, 77.1673" in with_coords.draft.body

    no_stored = draft(
        token,
        FakeRepository(make_report(token, latitude=None, longitude=None)),
        make_request(include_coordinates=True),
    )
    assert no_stored.coordinates_included is False
    assert "Map coordinates" not in no_stored.draft.body


def test_human_confirmation_is_required() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))

    with pytest.raises(HumanReviewRequiredError):
        draft(token, repository, make_request(human_confirmed=False))
    assert repository.recorded == []
    assert repository.contact_reads == 0


@pytest.mark.parametrize("status", [None, "PROCESSING", "FAILED"])
def test_completed_analysis_is_required(status: str | None) -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token), analysis_status=status)

    with pytest.raises(ComplaintAnalysisNotReadyError):
        draft(token, repository)
    assert repository.recorded == []


def test_wrong_or_expired_token_is_denied_before_any_read() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))

    with pytest.raises(ReportAccessDeniedError):
        draft(generate_report_access_token(), repository)

    expired = FakeRepository(make_report(token, created_at=(NOW - timedelta(days=31)).isoformat()))
    with pytest.raises(ReportAccessDeniedError):
        draft(token, expired)
    assert repository.contact_reads == 0 and expired.contact_reads == 0


def test_disabled_channel_is_not_offered_and_route_needs_manual_review() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))

    response = draft(token, repository, mcd_official_complaint_url="")

    assert response.route.status == "NEEDS_MANUAL_REVIEW"
    assert response.route.recommended_channel is None
    assert ComplaintChannel.MCD_GUIDED not in {option.channel for option in response.channels}


def test_records_reviewed_summary_status_and_safe_event() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token), include_contact=True)

    draft(token, repository)

    recorded = repository.recorded[0]
    assert recorded["resident_description"] == "Mixed waste is piled beside the road next to a water body."
    assert recorded["update_status"] is True
    event = recorded["event"]
    assert event["event_type"] == "COMPLAINT_DRAFT_READY"
    assert "Nothing has been sent" in event["message_safe"]
    assert event["metadata_safe"] == {
        "reviewed_category": "garbage_accumulation",
        "route_status": "SUGGESTED",
        "recommended_channel": "MCD_GUIDED",
    }
    event_text = str(event)
    for private_value in (*CONTACT.values(), "28.76237", "Bhalswa"):
        assert private_value not in event_text


def test_closed_report_status_is_not_regressed() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token, status="CLOSED"))

    draft(token, repository)

    assert repository.recorded[0]["update_status"] is False


def test_persistence_failure_returns_safe_error() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token), record_error=RuntimeError("db said: secret detail"))

    with pytest.raises(ComplaintDraftPersistenceError):
        draft(token, repository)


@pytest.mark.parametrize(
    "payload",
    [
        {"reviewed_category": "made_up", "reviewed_summary": "Enough text here.", "human_confirmed": True},
        {"reviewed_category": "other", "reviewed_summary": "short", "human_confirmed": True},
        {"reviewed_category": "other", "reviewed_summary": "Enough text here.", "human_confirmed": "yes"},
        {
            "reviewed_category": "other",
            "reviewed_summary": "Enough text here.",
            "human_confirmed": True,
            "recipient": "attacker@example.test",
        },
    ],
)
def test_request_schema_rejects_invalid_or_extra_fields(payload: dict[str, Any]) -> None:
    with pytest.raises(Exception):
        ComplaintDraftRequest.model_validate(payload)


# --- HTTP layer -----------------------------------------------------------------


def make_client(monkeypatch: pytest.MonkeyPatch, repository: FakeRepository) -> TestClient:
    app = create_app(make_settings(app_env="test"))
    app.state.supabase_provider = SimpleNamespace(get_client=lambda: object())
    monkeypatch.setattr(reports_routes, "SupabaseReportRepository", lambda client: repository)
    return TestClient(app)


def body(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "reviewed_category": "suspected_open_waste_burning",
        "reviewed_summary": "Grey smoke rises from a waste pile beside the road.",
        "human_confirmed": True,
    }
    payload.update(overrides)
    return payload


def test_endpoint_returns_draft_and_route(monkeypatch: pytest.MonkeyPatch) -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_report(token))
    client = make_client(monkeypatch, repository)

    response = client.post(
        f"/api/v1/reports/{REPORT_ID}/complaint-draft",
        json=body(),
        headers={"X-Report-Access-Token": token},
    )

    assert response.status_code == 200
    data = response.json()
    assert data["route"]["recommended_channel"] == "CPCB_EMAIL"
    assert data["channels"][0]["destination"] == "complaints@cpcb.example.test"
    assert "suspected open waste burning" in data["draft"]["subject"]
    assert token not in response.text
    assert "access_token_hash" not in response.text
    assert "image_storage_key" not in response.text


def test_endpoint_requires_token(monkeypatch: pytest.MonkeyPatch) -> None:
    token = generate_report_access_token()
    client = make_client(monkeypatch, FakeRepository(make_report(token)))

    response = client.post(f"/api/v1/reports/{REPORT_ID}/complaint-draft", json=body())

    assert response.status_code == 401
    assert response.json()["error"]["code"] == "REPORT_ACCESS_TOKEN_REQUIRED"


def test_endpoint_error_codes(monkeypatch: pytest.MonkeyPatch) -> None:
    token = generate_report_access_token()
    url = f"/api/v1/reports/{REPORT_ID}/complaint-draft"
    headers = {"X-Report-Access-Token": token}

    denied = make_client(monkeypatch, FakeRepository(make_report(token))).post(
        url, json=body(), headers={"X-Report-Access-Token": generate_report_access_token()}
    )
    assert denied.status_code == 404
    assert denied.json()["error"]["code"] == "REPORT_ACCESS_DENIED"

    not_ready = make_client(monkeypatch, FakeRepository(make_report(token), analysis_status=None)).post(
        url, json=body(), headers=headers
    )
    assert not_ready.status_code == 409
    assert not_ready.json()["error"]["code"] == "ANALYSIS_NOT_READY"

    unconfirmed = make_client(monkeypatch, FakeRepository(make_report(token))).post(
        url, json=body(human_confirmed=False), headers=headers
    )
    assert unconfirmed.status_code == 422
    assert unconfirmed.json()["error"]["code"] == "HUMAN_REVIEW_REQUIRED"

    invalid = make_client(monkeypatch, FakeRepository(make_report(token))).post(
        url, json=body(reviewed_category="not-a-category"), headers=headers
    )
    assert invalid.status_code == 422
    assert invalid.json()["error"]["code"] == "VALIDATION_ERROR"
