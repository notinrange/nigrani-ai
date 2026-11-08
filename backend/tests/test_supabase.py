"""Supabase provider tests with the official SDK constructor mocked."""

from unittest.mock import Mock, patch

import pytest
from postgrest import APIError

from app.core.errors import DuplicateReportError, IdempotencyKeyDatabaseConflict
from app.core.settings import Settings
from app.core.supabase import SupabaseClientProvider
from app.repositories.reports import SupabaseReportRepository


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


def test_report_repository_returns_safe_persisted_fields() -> None:
    fake_client = Mock()
    fake_client.table.return_value.insert.return_value.select.return_value.execute.return_value = Mock(
        data=[
            {
                "id": "11111111-1111-4111-8111-111111111111",
                "reference": "NG-2026-ABC123",
                "status": "RECEIVED",
                "created_at": "2026-11-08T00:00:00Z",
            }
        ]
    )
    record = {
        "id": "11111111-1111-4111-8111-111111111111",
        "reference": "NG-2026-ABC123",
        "access_token_hash": "hash-only",
        "status": "RECEIVED",
    }

    result = SupabaseReportRepository(fake_client).insert(record)

    assert result["reference"] == "NG-2026-ABC123"
    fake_client.table.assert_called_once_with("reports")
    fake_client.table.return_value.insert.assert_called_once_with(record)
    fake_client.table.return_value.insert.return_value.select.assert_called_once_with(
        "id, reference, status, created_at"
    )


def test_report_repository_maps_unique_conflict_to_duplicate_error() -> None:
    fake_client = Mock()
    fake_client.table.return_value.insert.return_value.select.return_value.execute.side_effect = APIError(
        {"code": "23505", "message": "duplicate key"}
    )

    with pytest.raises(DuplicateReportError):
        SupabaseReportRepository(fake_client).insert({"reference": "NG-2026-ABC123"})


def test_report_repository_identifies_idempotency_unique_conflict() -> None:
    fake_client = Mock()
    fake_client.table.return_value.insert.return_value.select.return_value.execute.side_effect = APIError(
        {
            "code": "23505",
            "message": "duplicate key",
            "details": 'Key (idempotency_key_hash) already exists in reports_idempotency_key_hash_unique',
        }
    )

    with pytest.raises(IdempotencyKeyDatabaseConflict):
        SupabaseReportRepository(fake_client).insert({"idempotency_key_hash": "hash"})
