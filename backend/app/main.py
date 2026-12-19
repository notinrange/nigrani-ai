"""FastAPI application entrypoint for Nigrani AI."""

from fastapi import FastAPI
from fastapi.middleware.cors import CORSMiddleware

from app.api.routes.health import router as health_router
from app.api.routes.jurisdictions import router as jurisdictions_router
from app.api.routes.me import router as me_router
from app.api.routes.geo import router as geo_router
from app.api.routes.reports import router as reports_router
from app.core.analysis_concurrency import AnalysisInFlightRegistry
from app.core.errors import install_exception_handlers, new_request_id
from app.core.settings import Settings, get_settings
from app.core.supabase import SupabaseClientProvider
from app.core.throttle import ReportAccessThrottle
from app.providers.factory import create_analysis_provider


def create_app(settings: Settings | None = None) -> FastAPI:
    """Create the application with explicit settings for reliable tests."""

    resolved_settings = settings or get_settings()
    app = FastAPI(
        title="Nigrani AI API",
        version="0.1.0",
        docs_url="/docs" if resolved_settings.app_env != "production" else None,
        redoc_url="/redoc" if resolved_settings.app_env != "production" else None,
    )
    app.state.settings = resolved_settings
    app.state.supabase_provider = SupabaseClientProvider(resolved_settings)
    app.state.analysis_provider = create_analysis_provider(resolved_settings)
    app.state.analysis_in_flight = AnalysisInFlightRegistry()
    app.state.report_access_throttle = ReportAccessThrottle(
        max_failures=resolved_settings.report_access_failure_max_attempts,
        window_seconds=resolved_settings.report_access_failure_window_seconds,
    )

    if resolved_settings.cors_origins:
        app.add_middleware(
            CORSMiddleware,
            allow_origins=resolved_settings.cors_origins,
            allow_credentials=False,
            allow_methods=["GET", "POST"],
            expose_headers=["Content-Disposition"],
            allow_headers=[
                "Accept",
                "Authorization",
                "Content-Type",
                "Idempotency-Key",
                "X-Report-Access-Token",
            ],
        )

    @app.middleware("http")
    async def request_id_middleware(request, call_next):
        request_id = new_request_id()
        request.state.request_id = request_id
        response = await call_next(request)
        response.headers["X-Request-ID"] = request_id
        return response

    install_exception_handlers(app)
    app.include_router(health_router, prefix=resolved_settings.api_v1_prefix)
    app.include_router(reports_router, prefix=resolved_settings.api_v1_prefix)
    app.include_router(jurisdictions_router, prefix=resolved_settings.api_v1_prefix)
    app.include_router(me_router, prefix=resolved_settings.api_v1_prefix)
    app.include_router(geo_router, prefix=resolved_settings.api_v1_prefix)
    return app


app = create_app()
