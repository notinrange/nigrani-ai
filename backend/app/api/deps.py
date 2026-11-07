"""FastAPI dependency providers."""

from fastapi import Request

from app.core.supabase import SupabaseClientProvider


def get_supabase_provider(request: Request) -> SupabaseClientProvider:
    """Return the process-scoped, backend-only provider stored on the app."""

    return request.app.state.supabase_provider
