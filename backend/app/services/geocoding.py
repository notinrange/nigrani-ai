"""Reverse geocoding GPS -> suggested state/city/locality via OpenStreetMap Nominatim (D-012).

Privacy and fair use:
- Coordinates are rounded to 3 decimals (~110 m) before leaving our server; the
  resident's browser never contacts OSM directly.
- Nothing is logged or stored; results are cached in memory by rounded point.
- Nominatim usage policy: at most 1 request per second, an identifying User-Agent,
  and "© OpenStreetMap contributors" attribution shown to users.
- The result is only a suggestion; the resident confirms or edits it.
"""

import threading
import time
from collections import OrderedDict
from dataclasses import dataclass, field
from typing import Any, Callable

import httpx

from app.core.errors import AppError
from app.core.jurisdictions import STATE_NAMES
from app.schemas.geo import ReverseGeocodeResponse


NOMINATIM_URL = "https://nominatim.openstreetmap.org/reverse"
ATTRIBUTION = "© OpenStreetMap contributors"
ROUND_DECIMALS = 3
CACHE_SIZE = 1000
MIN_INTERVAL_SECONDS = 1.0

_NAME_TO_CODE: dict[str, str] = {name.casefold(): code for code, name in STATE_NAMES.items()}
_NAME_TO_CODE.update(
    {
        "national capital territory of delhi": "DL",
        "nct of delhi": "DL",
        "new delhi": "DL",
        "orissa": "OD",
        "pondicherry": "PY",
        "dadra and nagar haveli": "DH",
        "daman and diu": "DH",
        "uttaranchal": "UK",
    }
)


class GeocodingUnavailableError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="GEOCODING_UNAVAILABLE",
            message="Your location could not be looked up right now. Please enter it manually.",
            status_code=503,
        )


@dataclass
class _RateLimiter:
    interval: float
    _last: float = 0.0
    _lock: threading.Lock = field(default_factory=threading.Lock)

    def wait(self, clock: Callable[[], float] = time.monotonic, sleep: Callable[[float], None] = time.sleep) -> None:
        with self._lock:
            remaining = self.interval - (clock() - self._last)
            if remaining > 0:
                sleep(remaining)
            self._last = clock()


_limiter = _RateLimiter(MIN_INTERVAL_SECONDS)
_cache: "OrderedDict[tuple[float, float], ReverseGeocodeResponse]" = OrderedDict()
_cache_lock = threading.Lock()


def state_code_for(name: object) -> str | None:
    if not isinstance(name, str) or not name.strip():
        return None
    return _NAME_TO_CODE.get(name.strip().casefold())


def _first(address: dict[str, Any], *keys: str) -> str | None:
    for key in keys:
        value = address.get(key)
        if isinstance(value, str) and value.strip():
            return value.strip()[:100]
    return None


def parse_nominatim(payload: Any) -> ReverseGeocodeResponse:
    address = payload.get("address") if isinstance(payload, dict) else None
    if not isinstance(address, dict):
        return ReverseGeocodeResponse(in_india=False, state_code=None, state_name=None, city=None,
                                      locality=None, attribution=ATTRIBUTION)
    in_india = str(address.get("country_code", "")).lower() == "in"
    if not in_india:
        return ReverseGeocodeResponse(in_india=False, state_code=None, state_name=None, city=None,
                                      locality=None, attribution=ATTRIBUTION)

    state_code = state_code_for(address.get("state")) or state_code_for(address.get("city"))
    city = _first(address, "city", "town", "municipality", "county")
    neighbourhood = _first(address, "suburb", "neighbourhood", "quarter", "village", "hamlet")
    district = _first(address, "city_district", "state_district")
    # Skip the district when it just repeats the city (e.g. "New Delhi").
    if district and city and district.casefold() == city.casefold():
        district = None
    locality_parts = [part for part in (neighbourhood, district) if part]
    locality = ", ".join(dict.fromkeys(locality_parts))[:200] or None
    return ReverseGeocodeResponse(
        in_india=True,
        state_code=state_code,
        state_name=STATE_NAMES.get(state_code) if state_code else None,
        city=city,
        locality=locality,
        attribution=ATTRIBUTION,
    )


def fetch_nominatim(lat: float, lon: float, user_agent: str, timeout: float) -> Any:
    response = httpx.get(
        NOMINATIM_URL,
        params={
            "format": "jsonv2",
            "lat": f"{lat:.{ROUND_DECIMALS}f}",
            "lon": f"{lon:.{ROUND_DECIMALS}f}",
            "zoom": 16,
            "addressdetails": 1,
            "accept-language": "en",
        },
        headers={"User-Agent": user_agent},
        timeout=timeout,
    )
    response.raise_for_status()
    return response.json()


def reverse_geocode(
    lat: float,
    lon: float,
    *,
    user_agent: str,
    timeout: float = 5.0,
    fetch: Callable[[float, float, str, float], Any] | None = None,
    limiter: _RateLimiter | None = None,
) -> ReverseGeocodeResponse:
    key = (round(lat, ROUND_DECIMALS), round(lon, ROUND_DECIMALS))
    with _cache_lock:
        cached = _cache.get(key)
        if cached is not None:
            _cache.move_to_end(key)
            return cached

    (limiter or _limiter).wait()
    try:
        payload = (fetch or fetch_nominatim)(key[0], key[1], user_agent, timeout)
        result = parse_nominatim(payload)
    except Exception as exc:
        raise GeocodingUnavailableError() from exc

    with _cache_lock:
        _cache[key] = result
        while len(_cache) > CACHE_SIZE:
            _cache.popitem(last=False)
    return result


def clear_cache() -> None:
    with _cache_lock:
        _cache.clear()
