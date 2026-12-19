"""Typed application settings loaded from backend/.env or the environment."""

from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AnyHttpUrl, Field, PositiveInt, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[2]

class Settings(BaseSettings):
    """Settings used by the M0 backend.

    Secrets are represented as ``SecretStr`` values and are never included in
    response models or log messages.
    """

    model_config = SettingsConfigDict(
        env_file=BACKEND_DIR / ".env",
        env_file_encoding="utf-8",
        env_prefix="",
        case_sensitive=False,
        # CORS_ORIGINS is intentionally accepted as a simple comma-separated env value.
        # The validator below converts it to the typed list after loading.
        enable_decoding=False,
        extra="ignore",
    )

    app_env: Literal["development", "test", "production"] = "development"
    api_v1_prefix: str = "/api/v1"

    supabase_url: AnyHttpUrl | None = None
    supabase_secret_key: SecretStr | None = None
    supabase_evidence_bucket: str = "incident-evidence"

    # Mock remains the safe default. Gemini is explicitly opt-in and backend-only.
    ai_provider: Literal["mock", "adk_gemini"] = "mock"
    google_api_key: SecretStr | None = None
    gemini_model: str = "gemini-3.5-flash-lite"
    ai_request_timeout_seconds: PositiveInt = 30

    max_upload_mb: PositiveInt = 8
    max_image_pixels: PositiveInt = 20_000_000
    report_access_token_ttl_days: PositiveInt = 30
    report_access_failure_max_attempts: PositiveInt = 5
    report_access_failure_window_seconds: PositiveInt = 60
    report_evidence_signed_url_ttl_seconds: PositiveInt = 300
    cors_origins: list[str] = Field(default_factory=list)

    # D-012 reverse geocoding (OpenStreetMap Nominatim). Must identify the app; never
    # put a personal email here.
    geocoder_user_agent: str = "NigraniAI/0.1 (independent citizen reporting MVP)"

    # Complaint destinations live in the Supabase authority_contacts table (migration 0004),
    # not in environment variables.

    @field_validator("cors_origins", mode="before")
    @classmethod
    def parse_cors_origins(cls, value: object) -> object:
        """Accept the comma-separated value used by the checked-in env example."""

        if isinstance(value, str):
            return [origin.strip() for origin in value.split(",") if origin.strip()]
        return value

    @field_validator("gemini_model", mode="before")
    @classmethod
    def default_blank_gemini_model(cls, value: object) -> object:
        """Treat an empty dotenv placeholder as the approved model default."""

        if value is None or (isinstance(value, str) and not value.strip()):
            return "gemini-3.5-flash-lite"
        return value

    @model_validator(mode="after")
    def validate_supabase_pair(self) -> "Settings":
        """Reject a half-configured Supabase connection without requiring one for tests."""

        has_url = self.supabase_url is not None
        has_key = self.supabase_secret_key is not None and bool(
            self.supabase_secret_key.get_secret_value()
        )
        if has_url != has_key:
            raise ValueError("SUPABASE_URL and SUPABASE_SECRET_KEY must be configured together")
        return self


@lru_cache(maxsize=1)
def get_settings() -> Settings:
    """Return one settings instance for the process."""

    return Settings()
