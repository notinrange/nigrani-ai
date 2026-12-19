"""Reverse geocoding response (D-012). A suggestion the resident confirms or edits."""

from pydantic import BaseModel, ConfigDict


class ReverseGeocodeResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    in_india: bool
    state_code: str | None
    state_name: str | None
    city: str | None
    locality: str | None
    attribution: str
