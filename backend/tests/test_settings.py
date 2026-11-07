"""Settings unit tests."""

import pytest
from pydantic import ValidationError

from app.core.settings import Settings


def test_defaults_keep_ai_provider_mock_and_do_not_require_supabase(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.delenv("SUPABASE_URL", raising=False)
    monkeypatch.delenv("SUPABASE_SECRET_KEY", raising=False)

    settings = Settings(_env_file=None)

    assert settings.ai_provider == "mock"
    assert settings.supabase_url is None
    assert settings.supabase_secret_key is None
    assert settings.cors_origins == []


def test_settings_parse_backend_environment_values() -> None:
    settings = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_secret_key="sb_secret_test-only",
        cors_origins="http://localhost:5173, https://demo.example",
    )

    assert str(settings.supabase_url) == "https://example.supabase.co/"
    assert settings.supabase_secret_key.get_secret_value() == "sb_secret_test-only"
    assert settings.cors_origins == ["http://localhost:5173", "https://demo.example"]


def test_settings_reject_half_configured_supabase() -> None:
    with pytest.raises(ValidationError, match="must be configured together"):
        Settings(_env_file=None, supabase_url="https://example.supabase.co")
