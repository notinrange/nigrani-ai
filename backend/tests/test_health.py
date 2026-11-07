"""Health and readiness endpoint tests using a mocked Supabase provider."""

from fastapi.testclient import TestClient

from app.api.deps import get_supabase_provider
from app.core.settings import Settings
from app.core.supabase import SupabaseReadiness
from app.main import create_app


class FakeSupabaseProvider:
    def __init__(self, readiness: SupabaseReadiness) -> None:
        self.readiness = readiness

    def check_readiness(self) -> SupabaseReadiness:
        return self.readiness


def test_health_reports_mocked_supabase_ready() -> None:
    app = create_app(Settings(_env_file=None, app_env="test"))
    app.dependency_overrides[get_supabase_provider] = lambda: FakeSupabaseProvider(
        SupabaseReadiness(ready=True, status="ready")
    )

    response = TestClient(app).get("/api/v1/health")

    assert response.status_code == 200
    body = response.json()
    assert body["status"] == "ok"
    assert body["ready"] is True
    assert body["dependencies"]["supabase"]["status"] == "ready"
    assert "SUPABASE" not in response.text


def test_readiness_returns_503_when_supabase_is_unavailable() -> None:
    app = create_app(Settings(_env_file=None, app_env="test"))
    app.dependency_overrides[get_supabase_provider] = lambda: FakeSupabaseProvider(
        SupabaseReadiness(ready=False, status="unavailable")
    )

    response = TestClient(app).get("/api/v1/health/ready")

    assert response.status_code == 503
    assert response.json()["ready"] is False
    assert response.json()["dependencies"]["supabase"]["status"] == "unavailable"


def test_health_uses_safe_error_envelope_for_unknown_route() -> None:
    app = create_app(Settings(_env_file=None, app_env="test"))

    response = TestClient(app).get("/api/v1/does-not-exist")

    assert response.status_code == 404
    assert set(response.json()) == {"error"}
    assert response.json()["error"]["code"] == "HTTP_ERROR"
    assert response.json()["error"]["request_id"]
