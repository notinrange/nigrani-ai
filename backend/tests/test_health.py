"""Health and readiness handler tests using a mocked Supabase provider."""

import asyncio
import json

from fastapi.responses import JSONResponse
from starlette.exceptions import HTTPException as StarletteHTTPException
from starlette.requests import Request

from app.api.routes.health import health, readiness
from app.core.errors import http_error_handler
from app.core.supabase import SupabaseReadiness


class FakeSupabaseProvider:
    def __init__(self, readiness: SupabaseReadiness) -> None:
        self.readiness = readiness

    def check_readiness(self) -> SupabaseReadiness:
        return self.readiness


def test_health_reports_mocked_supabase_ready() -> None:
    response = health(FakeSupabaseProvider(SupabaseReadiness(ready=True, status="ready")))
    body = response.model_dump(mode="json")

    assert body["status"] == "ok"
    assert body["ready"] is True
    assert body["dependencies"]["supabase"]["status"] == "ready"


def test_readiness_returns_503_when_supabase_is_unavailable() -> None:
    response = readiness(FakeSupabaseProvider(SupabaseReadiness(ready=False, status="unavailable")))

    assert isinstance(response, JSONResponse)
    assert response.status_code == 503
    body = json.loads(response.body)
    assert body["ready"] is False
    assert body["dependencies"]["supabase"]["status"] == "unavailable"


def test_health_uses_safe_error_envelope_for_unknown_route() -> None:
    request = Request(
        {
            "type": "http",
            "http_version": "1.1",
            "method": "GET",
            "scheme": "http",
            "path": "/api/v1/does-not-exist",
            "raw_path": b"/api/v1/does-not-exist",
            "query_string": b"",
            "headers": [],
            "client": ("testclient", 1234),
            "server": ("testserver", 80),
            "root_path": "",
        }
    )
    request.state.request_id = "test-request"

    response = asyncio.run(http_error_handler(request, StarletteHTTPException(status_code=404)))
    body = json.loads(response.body)

    assert response.status_code == 404
    assert set(body) == {"error"}
    assert body["error"]["code"] == "HTTP_ERROR"
    assert body["error"]["request_id"] == "test-request"
