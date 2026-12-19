"""D-011 optional sign-in: bearer verification, owner access, report linking, /me/reports."""

from datetime import datetime, timedelta, timezone
from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.routes import me as me_routes
from app.api.routes import reports as reports_routes
from app.core import auth
from app.core.auth import AuthInvalidError, AuthUnavailableError, AuthUser, acting_as, verify_access_token
from app.core.errors import ReportAccessDeniedError
from app.core.settings import Settings
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.main import create_app
from app.services.report_access import authorize_report_for_access


REPORT_ID = "11111111-1111-4111-8111-111111111111"
OWNER = "aaaaaaaa-0000-4000-8000-000000000001"
STRANGER = "aaaaaaaa-0000-4000-8000-000000000002"
NOW = datetime(2026, 12, 19, 10, 0, tzinfo=timezone.utc)


def make_row(token: str, user_id: str | None = OWNER, created_at: str = "2026-12-19T09:00:00Z") -> dict[str, object]:
    return {
        "id": REPORT_ID, "reference": "NG-2026-ABC234", "access_token_hash": hash_report_access_token(token),
        "status": "RECEIVED", "user_description": "Garbage pile near the road.", "locality": "Bhalswa Dairy",
        "image_storage_key": f"{REPORT_ID}/opaque.png", "image_mime_type": "image/png",
        "image_size_bytes": 1234, "created_at": created_at, "user_id": user_id,
    }


class Repo:
    def __init__(self, row: dict[str, object]) -> None:
        self.row = row

    def get_by_id(self, report_id: str) -> dict[str, object] | None:
        return self.row if report_id == REPORT_ID else None


def authorize(repo: Repo, token: str = "", now: datetime = NOW) -> dict[str, object]:
    return authorize_report_for_access(
        report_id=REPORT_ID, access_token=token, repository=repo,  # type: ignore[arg-type]
        token_ttl_days=30, now=now,
    )


# --- Authorization boundary -----------------------------------------------------------


def test_owner_needs_no_report_token_and_does_not_expire() -> None:
    repo = Repo(make_row(generate_report_access_token()))
    with acting_as(AuthUser(id=OWNER, email=None)):
        assert authorize(repo)["id"] == REPORT_ID
        assert authorize(repo, now=NOW + timedelta(days=400))["id"] == REPORT_ID


@pytest.mark.parametrize("user_id", [None, STRANGER])
def test_non_owner_without_token_is_denied(user_id: str | None) -> None:
    repo = Repo(make_row(generate_report_access_token()))
    with acting_as(AuthUser(id=user_id, email=None) if user_id else None):
        with pytest.raises(ReportAccessDeniedError):
            authorize(repo)


def test_anonymous_report_is_never_owned_by_a_signed_in_user() -> None:
    repo = Repo(make_row(generate_report_access_token(), user_id=None))
    with acting_as(AuthUser(id=OWNER, email=None)):
        with pytest.raises(ReportAccessDeniedError):
            authorize(repo)


def test_report_token_still_works_for_anyone_and_owner_scope_resets() -> None:
    token = generate_report_access_token()
    repo = Repo(make_row(token))
    with acting_as(AuthUser(id=STRANGER, email=None)):
        assert authorize(repo, token)["id"] == REPORT_ID
    assert auth.current_owner_id() is None
    with pytest.raises(ReportAccessDeniedError):
        authorize(repo)


# --- Token verification -------------------------------------------------------------------


def test_verify_access_token_maps_supabase_results() -> None:
    from supabase_auth.errors import AuthApiError

    ok = SimpleNamespace(auth=SimpleNamespace(get_user=lambda t: SimpleNamespace(user=SimpleNamespace(id=OWNER, email="r@example.test"))))
    assert verify_access_token(ok, "jwt") == AuthUser(id=OWNER, email="r@example.test")

    def bad(_t: str) -> Any:
        raise AuthApiError("invalid JWT", 401, None)

    with pytest.raises(AuthInvalidError):
        verify_access_token(SimpleNamespace(auth=SimpleNamespace(get_user=bad)), "jwt")

    def down(_t: str) -> Any:
        raise ConnectionError("network")

    with pytest.raises(AuthUnavailableError):
        verify_access_token(SimpleNamespace(auth=SimpleNamespace(get_user=down)), "jwt")

    none_user = SimpleNamespace(auth=SimpleNamespace(get_user=lambda t: SimpleNamespace(user=None)))
    with pytest.raises(AuthInvalidError):
        verify_access_token(none_user, "jwt")


# --- HTTP ----------------------------------------------------------------------------------


class HttpRepo(Repo):
    def __init__(self, row: dict[str, object]) -> None:
        super().__init__(row)

    def list_events(self, report_id: str) -> list[dict[str, object]]:
        return []

    def list_by_user(self, user_id: str, limit: int = 50) -> list[dict[str, Any]]:
        if user_id != OWNER:
            return []
        return [{"id": REPORT_ID, "reference": "NG-2026-ABC234", "status": "RECEIVED",
                 "locality": "Bhalswa Dairy", "state_code": "DL", "city": None,
                 "created_at": "2026-12-19T09:00:00Z"}]


class Storage:
    def create_signed_url(self, object_path: str, expires_in: int) -> str:
        return "https://storage.example.test/signed"


def make_client(monkeypatch: pytest.MonkeyPatch, row: dict[str, object]) -> TestClient:
    app = create_app(Settings(_env_file=None, app_env="test"))
    app.state.supabase_provider = SimpleNamespace(get_client=lambda: object())
    repo = HttpRepo(row)
    monkeypatch.setattr(reports_routes, "SupabaseReportRepository", lambda client: repo)
    monkeypatch.setattr(reports_routes, "SupabaseEvidenceStorage", lambda client, bucket: Storage())
    monkeypatch.setattr(me_routes, "SupabaseReportRepository", lambda client: repo)

    def fake_verify(client: object, token: str) -> AuthUser:
        users = {"owner-jwt": OWNER, "stranger-jwt": STRANGER}
        if token not in users:
            raise AuthInvalidError()
        return AuthUser(id=users[token], email="r@example.test")

    monkeypatch.setattr(auth, "verify_access_token", fake_verify)
    return TestClient(app)


def test_http_owner_opens_report_with_bearer_only(monkeypatch: pytest.MonkeyPatch) -> None:
    client = make_client(monkeypatch, make_row(generate_report_access_token(), created_at=datetime.now(timezone.utc).isoformat()))
    url = f"/api/v1/reports/{REPORT_ID}"

    owner = client.get(url, headers={"Authorization": "Bearer owner-jwt"})
    assert owner.status_code == 200
    assert owner.json()["reference"] == "NG-2026-ABC234"
    assert "user_id" not in owner.text

    stranger = client.get(url, headers={"Authorization": "Bearer stranger-jwt"})
    assert stranger.status_code == 404
    assert stranger.json()["error"]["code"] == "REPORT_ACCESS_DENIED"

    invalid = client.get(url, headers={"Authorization": "Bearer forged"})
    assert invalid.status_code == 401
    assert invalid.json()["error"]["code"] == "AUTH_INVALID"

    malformed = client.get(url, headers={"Authorization": "Basic abc"})
    assert malformed.status_code == 401

    nothing = client.get(url)
    assert nothing.status_code == 401
    assert nothing.json()["error"]["code"] == "REPORT_ACCESS_TOKEN_REQUIRED"


def test_http_me_reports(monkeypatch: pytest.MonkeyPatch) -> None:
    client = make_client(monkeypatch, make_row(generate_report_access_token()))

    assert client.get("/api/v1/me/reports").json()["error"]["code"] == "AUTH_REQUIRED"

    mine = client.get("/api/v1/me/reports", headers={"Authorization": "Bearer owner-jwt"})
    assert mine.status_code == 200
    data = mine.json()
    assert data["email"] == "r@example.test"
    assert data["reports"][0]["reference"] == "NG-2026-ABC234"
    assert data["reports"][0]["state_name"] == "Delhi"
    assert "access_token" not in mine.text

    other = client.get("/api/v1/me/reports", headers={"Authorization": "Bearer stranger-jwt"})
    assert other.json()["reports"] == []
