"""Supabase provider tests with the official SDK constructor mocked."""

from unittest.mock import Mock, patch

from app.core.settings import Settings
from app.core.supabase import SupabaseClientProvider


def test_provider_initializes_official_client_and_checks_reports_table() -> None:
    fake_client = Mock()
    fake_client.table.return_value.select.return_value.limit.return_value.execute.return_value = Mock(
        data=[]
    )
    settings = Settings(
        _env_file=None,
        supabase_url="https://example.supabase.co",
        supabase_secret_key="sb_secret_test-only",
    )

    with patch("app.core.supabase.create_client", return_value=fake_client) as create_client:
        provider = SupabaseClientProvider(settings)
        readiness = provider.check_readiness()

    create_client.assert_called_once_with("https://example.supabase.co/", "sb_secret_test-only")
    fake_client.table.assert_called_once_with("reports")
    assert readiness.ready is True
    assert readiness.status == "ready"
