"""FastAPI dependency providers."""

from fastapi import Request

from app.core.analysis_concurrency import AnalysisInFlightRegistry
from app.core.settings import Settings
from app.core.supabase import SupabaseClientProvider
from app.core.throttle import ReportAccessThrottle
from app.providers.analysis import AnalysisProvider


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_supabase_provider(request: Request) -> SupabaseClientProvider:
    """Return the process-scoped, backend-only provider stored on the app."""

    return request.app.state.supabase_provider


def get_report_access_throttle(request: Request) -> ReportAccessThrottle:
    return request.app.state.report_access_throttle


def get_analysis_provider(request: Request) -> AnalysisProvider:
    return request.app.state.analysis_provider


def get_analysis_in_flight_registry(request: Request) -> AnalysisInFlightRegistry:
    return request.app.state.analysis_in_flight
