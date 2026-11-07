"""Liveness and Supabase readiness endpoints."""

from datetime import datetime, timezone

from fastapi import APIRouter, Depends
from fastapi.responses import JSONResponse

from app import __version__
from app.api.deps import get_supabase_provider
from app.core.supabase import SupabaseClientProvider
from app.schemas.health import DependencyHealth, HealthResponse


router = APIRouter(prefix="/health", tags=["health"])


def build_health_response(provider: SupabaseClientProvider) -> HealthResponse:
    readiness = provider.check_readiness()
    return HealthResponse(
        service="nigrani-ai-api",
        version=__version__,
        status="ok" if readiness.ready else "degraded",
        ready=readiness.ready,
        dependencies={
            "supabase": DependencyHealth(status=readiness.status),
        },
        checked_at=datetime.now(timezone.utc),
    )


@router.get("", response_model=HealthResponse, summary="Application health")
def health(provider: SupabaseClientProvider = Depends(get_supabase_provider)) -> HealthResponse:
    """Return liveness and dependency readiness without exposing configuration values."""

    return build_health_response(provider)


@router.get("/ready", response_model=HealthResponse, summary="Supabase readiness")
def readiness(
    provider: SupabaseClientProvider = Depends(get_supabase_provider),
) -> HealthResponse | JSONResponse:
    """Return HTTP 503 until the configured Supabase project responds."""

    response = build_health_response(provider)
    if not response.ready:
        return JSONResponse(status_code=503, content=response.model_dump(mode="json"))
    return response
