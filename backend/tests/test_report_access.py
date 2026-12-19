"""M1.6 report retrieval authorization and privacy tests."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from uuid import UUID
from unittest.mock import Mock

import pytest

from app.api.routes.reports import retrieve_report
from app.core.errors import ReportAccessDeniedError, ReportAccessTokenRequiredError
from app.core.settings import Settings
from app.core.throttle import ReportAccessThrottle
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.main import create_app
from app.services.report_access import get_report_for_access, get_report_for_reference_access
from app.storage.evidence import SupabaseEvidenceStorage


REPORT_ID = "11111111-1111-4111-8111-111111111111"
EVENT_ID = "22222222-2222-4222-8222-222222222222"
NOW = datetime(2026, 11, 8, 10, 0, tzinfo=timezone.utc)


class FakeRepository:
    def __init__(self, row: dict[str, object] | None) -> None:
        self.row = row
        self.requested_id: str | None = None

    def get_by_id(self, report_id: str) -> dict[str, object] | None:
        self.requested_id = report_id
        if self.row is None or report_id != str(self.row["id"]):
            return None
        return self.row

    def get_by_reference(self, reference: str) -> dict[str, object] | None:
        if self.row is None or reference != str(self.row["reference"]):
            return None
        return self.row

    def list_events(self, report_id: str) -> list[dict[str, object]]:
        assert report_id == REPORT_ID
        return [
            {
                "id": EVENT_ID,
                "event_type": "REPORT_RECEIVED",
                "channel": "SYSTEM",
                "message_safe": "Report received.",
                "created_at": "2026-11-08T10:00:00Z",
            }
        ]


class FakeStorage:
    def __init__(self) -> None:
        self.paths: list[str] = []

    def create_signed_url(self, object_path: str, expires_in: int) -> str:
        self.paths.append(object_path)
        assert expires_in == 300
        return "https://example.test/private-signed-image"


def make_row(token: str, *, created_at: object = "2026-11-08T10:00:00Z") -> dict[str, object]:
    return {
        "id": REPORT_ID,
        "reference": "NG-2026-ABC234",
        "access_token_hash": hash_report_access_token(token),
        "status": "RECEIVED",
        "user_description": "A large accumulation of garbage is visible near the roadside.",
        "locality": "Bhalswa Dairy",
        "landmark": "Near the local market",
        "latitude": 28.76237,
        "longitude": 77.1673,
        "image_storage_key": f"{REPORT_ID}/opaque-object.png",
        "image_mime_type": "image/png",
        "image_size_bytes": 245678,
        "created_at": created_at,
        "contact_email": "private@example.test",
    }


def access(token: str, row: dict[str, object] | None = None):
    repository = FakeRepository(row or make_row(token))
    storage = FakeStorage()
    response = get_report_for_access(
        report_id=REPORT_ID,
        access_token=token,
        repository=repository,
        storage=storage,
        token_ttl_days=30,
        signed_url_ttl_seconds=300,
        now=NOW,
    )
    return response, storage


def test_correct_report_id_and_token_returns_safe_report_and_timeline() -> None:
    token = generate_report_access_token()
    response, storage = access(token)

    payload = response.model_dump(mode="json")
    assert response.report_id == UUID(REPORT_ID)
    assert response.reference == "NG-2026-ABC234"
    assert response.submitted_at == NOW
    assert response.events[0].event_type == "REPORT_RECEIVED"
    assert response.evidence.signed_url == "https://example.test/private-signed-image"
    assert storage.paths == [f"{REPORT_ID}/opaque-object.png"]
    assert "access_token_hash" not in payload
    assert "image_storage_key" not in payload
    assert "contact_email" not in payload


def test_valid_reference_and_token_returns_same_safe_report() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_row(token))
    storage = FakeStorage()

    response = get_report_for_reference_access(
        reference="NG-2026-ABC234",
        access_token=token,
        repository=repository,
        storage=storage,
        token_ttl_days=30,
        signed_url_ttl_seconds=300,
        now=NOW,
    )

    assert response.reference == "NG-2026-ABC234"
    assert response.report_id == UUID(REPORT_ID)
    assert storage.paths == [f"{REPORT_ID}/opaque-object.png"]


def test_invalid_reference_is_denied_without_private_image_access() -> None:
    token = generate_report_access_token()
    storage = FakeStorage()

    with pytest.raises(ReportAccessDeniedError) as error:
        get_report_for_reference_access(
            reference="not-a-report-reference",
            access_token=token,
            repository=FakeRepository(make_row(token)),
            storage=storage,
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )

    assert error.value.code == "REPORT_ACCESS_DENIED"
    assert storage.paths == []


def test_incorrect_reference_token_is_denied() -> None:
    owner_token = generate_report_access_token()
    with pytest.raises(ReportAccessDeniedError):
        get_report_for_reference_access(
            reference="NG-2026-ABC234",
            access_token=generate_report_access_token(),
            repository=FakeRepository(make_row(owner_token)),
            storage=FakeStorage(),
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )


def test_expired_reference_token_is_denied() -> None:
    token = generate_report_access_token()
    storage = FakeStorage()

    with pytest.raises(ReportAccessDeniedError):
        get_report_for_reference_access(
            reference="NG-2026-ABC234",
            access_token=token,
            repository=FakeRepository(
                make_row(token, created_at=NOW - timedelta(days=31))
            ),
            storage=storage,
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )

    assert storage.paths == []


def test_reference_cannot_be_used_to_access_another_report() -> None:
    report_token = generate_report_access_token()
    other_resident_token = generate_report_access_token()
    with pytest.raises(ReportAccessDeniedError) as error:
        get_report_for_reference_access(
            reference="NG-2026-ABC234",
            access_token=other_resident_token,
            repository=FakeRepository(make_row(report_token)),
            storage=FakeStorage(),
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )

    assert error.value.status_code == 404


def test_storage_adapter_creates_signed_url_without_public_url_lookup() -> None:
    client = Mock()
    bucket = client.storage.from_.return_value
    bucket.create_signed_url.return_value = {
        "signedURL": "https://example.test/private-signed-image"
    }
    storage = SupabaseEvidenceStorage(client, "incident-evidence")

    signed_url = storage.create_signed_url(f"{REPORT_ID}/opaque-object.png", 300)

    assert signed_url == "https://example.test/private-signed-image"
    bucket.create_signed_url.assert_called_once_with(f"{REPORT_ID}/opaque-object.png", 300)
    bucket.get_public_url.assert_not_called()


@pytest.mark.parametrize("requested_token", ["wrong-token", ""])
def test_wrong_token_is_denied_before_private_image_access(requested_token: str) -> None:
    valid_token = generate_report_access_token()
    repository = FakeRepository(make_row(valid_token))
    storage = FakeStorage()

    with pytest.raises(ReportAccessDeniedError) as error:
        get_report_for_access(
            report_id=REPORT_ID,
            access_token=requested_token,
            repository=repository,
            storage=storage,
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )

    assert error.value.status_code == 404
    assert storage.paths == []


def test_wrong_report_id_does_not_disclose_report_existence() -> None:
    token = generate_report_access_token()
    repository = FakeRepository(make_row(token))
    storage = FakeStorage()

    with pytest.raises(ReportAccessDeniedError) as error:
        get_report_for_access(
            report_id="33333333-3333-4333-8333-333333333333",
            access_token=token,
            repository=repository,
            storage=storage,
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )

    assert error.value.code == "REPORT_ACCESS_DENIED"
    assert storage.paths == []


def test_malformed_report_reference_is_denied() -> None:
    token = generate_report_access_token()
    with pytest.raises(ReportAccessDeniedError):
        get_report_for_access(
            report_id="not-a-uuid",
            access_token=token,
            repository=FakeRepository(make_row(token)),
            storage=FakeStorage(),
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )


def test_expired_token_is_denied_without_signing_image() -> None:
    token = generate_report_access_token()
    old_created_at = NOW - timedelta(days=31)
    storage = FakeStorage()

    with pytest.raises(ReportAccessDeniedError):
        get_report_for_access(
            report_id=REPORT_ID,
            access_token=token,
            repository=FakeRepository(make_row(token, created_at=old_created_at)),
            storage=storage,
            token_ttl_days=30,
            signed_url_ttl_seconds=300,
            now=NOW,
        )

    assert storage.paths == []


def test_another_resident_token_cannot_access_report() -> None:
    owner_token = generate_report_access_token()
    other_token = generate_report_access_token()
    with pytest.raises(ReportAccessDeniedError):
        access(other_token, make_row(owner_token))


def test_missing_header_is_rejected_and_throttled() -> None:
    settings = Settings(_env_file=None)
    throttle = ReportAccessThrottle(max_failures=2, window_seconds=60)
    request = SimpleNamespace(client=SimpleNamespace(host="198.51.100.10"))

    with pytest.raises(ReportAccessTokenRequiredError):
        retrieve_report(
            request=request,
            report_id=REPORT_ID,
            access_token=None,
            settings=settings,
            supabase_provider=SimpleNamespace(),
            throttle=throttle,
            user=None,
        )
    with pytest.raises(ReportAccessTokenRequiredError):
        retrieve_report(
            request=request,
            report_id=REPORT_ID,
            access_token=None,
            settings=settings,
            supabase_provider=SimpleNamespace(),
            throttle=throttle,
            user=None,
        )
    with pytest.raises(ReportAccessDeniedError):
        retrieve_report(
            request=request,
            report_id=REPORT_ID,
            access_token=None,
            settings=settings,
            supabase_provider=SimpleNamespace(),
            throttle=throttle,
            user=None,
        )


def test_retrieval_route_wires_header_authorization_and_private_storage() -> None:
    token = generate_report_access_token()
    # The route uses the real clock, so the row must be inside the token TTL.
    row = make_row(token, created_at=datetime.now(timezone.utc).isoformat())
    client = Mock()
    reports_table = Mock()
    events_table = Mock()
    reports_table.select.return_value.eq.return_value.limit.return_value.execute.return_value.data = [row]
    events_table.select.return_value.eq.return_value.order.return_value.execute.return_value.data = []
    client.table.side_effect = [reports_table, events_table]
    client.storage.from_.return_value.create_signed_url.return_value = {
        "signedURL": "https://example.test/private-signed-image"
    }

    class FakeProvider:
        def get_client(self):
            return client

    response = retrieve_report(
        request=SimpleNamespace(client=SimpleNamespace(host="198.51.100.11")),
        report_id=REPORT_ID,
        access_token=token,
        settings=Settings(_env_file=None),
        supabase_provider=FakeProvider(),
        throttle=ReportAccessThrottle(),
        user=None,
    )

    assert response.reference == "NG-2026-ABC234"
    reports_table.select.assert_called_once()
    client.storage.from_.return_value.create_signed_url.assert_called_once()


def test_token_is_header_only_in_openapi() -> None:
    openapi = create_app(Settings(_env_file=None, app_env="test")).openapi()
    parameters = openapi["paths"]["/api/v1/reports/{report_id}"]["get"]["parameters"]

    assert {parameter["name"] for parameter in parameters} == {
        "report_id",
        "X-Report-Access-Token",
        "authorization",  # optional Supabase sign-in bearer token (D-011)
    }
    assert next(
        parameter for parameter in parameters if parameter["name"] == "X-Report-Access-Token"
    )["in"] == "header"
    assert all(parameter["in"] != "query" for parameter in parameters)


def test_reference_lookup_route_is_exposed_with_existing_access_header() -> None:
    openapi = create_app(Settings(_env_file=None, app_env="test")).openapi()
    operation = openapi["paths"]["/api/v1/reports/lookup/{reference}"]["get"]

    assert any(
        parameter["name"] == "X-Report-Access-Token" and parameter["in"] == "header"
        for parameter in operation["parameters"]
    )
