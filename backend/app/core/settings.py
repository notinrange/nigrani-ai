"""Typed application settings loaded from backend/.env or the environment."""

import re
from functools import lru_cache
from pathlib import Path
from typing import Literal

from pydantic import AnyHttpUrl, Field, PositiveInt, SecretStr, field_validator, model_validator
from pydantic_settings import BaseSettings, SettingsConfigDict


BACKEND_DIR = Path(__file__).resolve().parents[2]

# Deliberately simple: one address, no display name, no list, no query string.
_EMAIL_PATTERN = re.compile(r"^[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}$")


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

    # M3.1 verified complaint destinations. Empty means the channel is disabled and
    # never offered. Values must come from official sources, never from model output.
    cpcb_complaint_email: str | None = None
    mcd_official_complaint_url: AnyHttpUrl | None = None
    cm_jansunwai_complaint_url: AnyHttpUrl | None = None

    @field_validator(
        "cpcb_complaint_email",
        "mcd_official_complaint_url",
        "cm_jansunwai_complaint_url",
        mode="before",
    )
    @classmethod
    def blank_destination_disables_channel(cls, value: object) -> object:
        if value is None or (isinstance(value, str) and not value.strip()):
            return None
        return value.strip() if isinstance(value, str) else value

    @field_validator("cpcb_complaint_email")
    @classmethod
    def validate_complaint_email(cls, value: str | None) -> str | None:
        if value is None:
            return None
        if not _EMAIL_PATTERN.fullmatch(value):
            raise ValueError("CPCB_COMPLAINT_EMAIL must be a single plain email address")
        return value.lower()

    @field_validator("mcd_official_complaint_url", "cm_jansunwai_complaint_url")
    @classmethod
    def require_https_destination(cls, value: AnyHttpUrl | None) -> AnyHttpUrl | None:
        if value is not None and value.scheme != "https":
            raise ValueError("official complaint URLs must use https")
        return value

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
