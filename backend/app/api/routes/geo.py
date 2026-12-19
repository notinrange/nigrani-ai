"""GET /api/v1/geo/reverse — GPS to suggested state/city/locality (D-012)."""

from typing import Annotated

from fastapi import APIRouter, Depends, Query

from app.api.deps import get_app_settings
from app.core.settings import Settings
from app.schemas.geo import ReverseGeocodeResponse
from app.services import geocoding


router = APIRouter(prefix="/geo", tags=["geo"])


@router.get(
    "/reverse",
    response_model=ReverseGeocodeResponse,
    summary="Suggest state, city and locality for GPS coordinates (OpenStreetMap)",
)
def reverse(
    lat: Annotated[float, Query(ge=-90, le=90, allow_inf_nan=False)],
    lon: Annotated[float, Query(ge=-180, le=180, allow_inf_nan=False)],
    settings: Settings = Depends(get_app_settings),
) -> ReverseGeocodeResponse:
    return geocoding.reverse_geocode(lat, lon, user_agent=settings.geocoder_user_agent)
