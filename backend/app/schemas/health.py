"""Health response schemas."""

from datetime import datetime
from typing import Literal

from pydantic import BaseModel, ConfigDict


class DependencyHealth(BaseModel):
    model_config = ConfigDict(extra="forbid")

    status: Literal["ready", "not_configured", "unavailable"]


class HealthResponse(BaseModel):
    model_config = ConfigDict(extra="forbid")

    service: str
    version: str
    status: Literal["ok", "degraded"]
    ready: bool
    dependencies: dict[str, DependencyHealth]
    checked_at: datetime
