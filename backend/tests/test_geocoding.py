"""D-012 reverse geocoding: parsing, rounding, caching, rate limit, errors, HTTP."""

from typing import Any

import pytest
from fastapi.testclient import TestClient

from app.core.settings import Settings
from app.main import create_app
from app.services import geocoding
from app.services.geocoding import (
    GeocodingUnavailableError,
    _RateLimiter,
    parse_nominatim,
    reverse_geocode,
    state_code_for,
)

DELHI_PAYLOAD = {
    "address": {
        "suburb": "Bhalswa Dairy",
        "city_district": "North West Delhi",
        "city": "Delhi",
        "state": "Delhi",
        "postcode": "110042",
        "road": "Private Road 12",
        "country_code": "in",
    }
}


@pytest.fixture(autouse=True)
def _clear_cache() -> None:
    geocoding.clear_cache()


class NoWait(_RateLimiter):
    def __init__(self) -> None:
        super().__init__(0.0)


def test_parse_delhi_address_gives_safe_suggestion() -> None:
    result = parse_nominatim(DELHI_PAYLOAD)

    assert result.in_india is True
    assert result.state_code == "DL" and result.state_name == "Delhi"
    assert result.city == "Delhi"
    assert result.locality == "Bhalswa Dairy, North West Delhi"
    assert "110042" not in result.model_dump_json()  # postcode and road are not returned
    assert "Private Road" not in result.model_dump_json()
    assert result.attribution == "© OpenStreetMap contributors"


def test_district_equal_to_city_is_not_repeated_in_locality() -> None:
    result = parse_nominatim({"address": {"quarter": "Central Vista", "city_district": "New Delhi",
                                          "city": "New Delhi", "state": "Delhi", "country_code": "in"}})
    assert result.city == "New Delhi"
    assert result.locality == "Central Vista"


@pytest.mark.parametrize(
    ("name", "code"),
    [("Delhi", "DL"), ("National Capital Territory of Delhi", "DL"), ("Gujarat", "GJ"),
     ("Orissa", "OD"), ("haryana", "HR"), ("Atlantis", None), ("", None), (None, None)],
)
def test_state_name_mapping(name: Any, code: str | None) -> None:
    assert state_code_for(name) == code


def test_outside_india_or_missing_address_returns_no_suggestion() -> None:
    abroad = parse_nominatim({"address": {"state": "Punjab", "country_code": "pk"}})
    assert abroad.in_india is False and abroad.state_code is None
    assert parse_nominatim({"error": "Unable to geocode"}).in_india is False


def test_coordinates_are_rounded_and_results_cached() -> None:
    calls: list[tuple[float, float, str]] = []

    def fetch(lat: float, lon: float, ua: str, timeout: float) -> Any:
        calls.append((lat, lon, ua))
        return DELHI_PAYLOAD

    first = reverse_geocode(28.762371, 77.167333, user_agent="UA", fetch=fetch, limiter=NoWait())
    second = reverse_geocode(28.76241, 77.16729, user_agent="UA", fetch=fetch, limiter=NoWait())

    assert calls == [(28.762, 77.167, "UA")]  # ~110 m precision leaves the server, once
    assert first == second


def test_fetch_failure_is_a_safe_503_error() -> None:
    def boom(*_args: Any) -> Any:
        raise RuntimeError("upstream detail with coordinates")

    with pytest.raises(GeocodingUnavailableError):
        reverse_geocode(28.7, 77.1, user_agent="UA", fetch=boom, limiter=NoWait())


def test_rate_limiter_spaces_calls_one_second_apart() -> None:
    now = [100.0]
    slept: list[float] = []
    limiter = _RateLimiter(1.0)

    def clock() -> float:
        return now[0]

    def sleep(seconds: float) -> None:
        slept.append(seconds)
        now[0] += seconds

    limiter.wait(clock, sleep)
    now[0] += 0.25
    limiter.wait(clock, sleep)

    assert slept == [pytest.approx(0.75)]


def test_http_reverse_endpoint(monkeypatch: pytest.MonkeyPatch) -> None:
    seen: dict[str, Any] = {}

    def fake_reverse(lat: float, lon: float, *, user_agent: str, **_: Any):
        seen.update(lat=lat, lon=lon, ua=user_agent)
        return parse_nominatim(DELHI_PAYLOAD)

    monkeypatch.setattr(geocoding, "reverse_geocode", fake_reverse)
    client = TestClient(create_app(Settings(_env_file=None, app_env="test")))

    ok = client.get("/api/v1/geo/reverse", params={"lat": 28.7623, "lon": 77.1673})
    assert ok.status_code == 200
    assert ok.json()["state_code"] == "DL"
    assert "NigraniAI" in seen["ua"] and "@" not in seen["ua"]

    assert client.get("/api/v1/geo/reverse", params={"lat": 91, "lon": 77}).status_code == 422
    assert client.get("/api/v1/geo/reverse", params={"lat": "nan", "lon": 77}).status_code == 422
    assert client.get("/api/v1/geo/reverse", params={"lat": 28.7}).status_code == 422


def test_http_upstream_failure_envelope(monkeypatch: pytest.MonkeyPatch) -> None:
    def failing(*_a: Any, **_k: Any):
        raise GeocodingUnavailableError()

    monkeypatch.setattr(geocoding, "reverse_geocode", failing)
    client = TestClient(create_app(Settings(_env_file=None, app_env="test")))

    response = client.get("/api/v1/geo/reverse", params={"lat": 28.7, "lon": 77.1})
    assert response.status_code == 503
    assert response.json()["error"]["code"] == "GEOCODING_UNAVAILABLE"
