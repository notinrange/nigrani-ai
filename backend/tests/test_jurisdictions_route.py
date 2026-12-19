"""HTTP test for GET /api/v1/jurisdictions (coverage only, never contact values)."""

from types import SimpleNamespace
from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.api.routes import jurisdictions as jurisdictions_routes
from app.core.settings import Settings
from app.main import create_app
from tests.contacts_fixture import CONTACT_ROWS


class FakeRepo:
    def __init__(self, client: object) -> None:
        pass

    def list_all_active_contacts(self) -> list[dict[str, Any]]:
        return CONTACT_ROWS


def test_jurisdictions_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    app = create_app(Settings(_env_file=None, app_env="test"))
    app.state.supabase_provider = SimpleNamespace(get_client=lambda: object())
    monkeypatch.setattr(jurisdictions_routes, "SupabaseReportRepository", FakeRepo)

    response = TestClient(app).get("/api/v1/jurisdictions")

    assert response.status_code == 200
    assert response.json() == {
        "states": [
            {"code": "DL", "name": "Delhi", "cities": []},
            {"code": "GJ", "name": "Gujarat", "cities": ["Ahmedabad"]},
        ]
    }
    assert "example.test" not in response.text
