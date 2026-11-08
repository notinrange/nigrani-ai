"""FastAPI dependency providers."""

from fastapi import Request

from app.core.settings import Settings
from app.core.supabase import SupabaseClientProvider
from app.core.throttle import ReportAccessThrottle


def get_app_settings(request: Request) -> Settings:
    return request.app.state.settings


def get_supabase_provider(request: Request) -> SupabaseClientProvider:
    """Return the process-scoped, backend-only provider stored on the app."""

    return request.app.state.supabase_provider


def get_report_access_throttle(request: Request) -> ReportAccessThrottle:
    return request.app.state.report_access_throttle
