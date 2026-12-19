"""Atomic report evidence and metadata persistence workflow."""

from datetime import datetime, timezone
from secrets import choice
from uuid import UUID, uuid4

from app.core.errors import (
    DuplicateReportError,
    IdempotencyConflictError,
    IdempotencyKeyDatabaseConflict,
    ReportPersistenceError,
)
from app.core.tokens import generate_report_access_token, hash_report_access_token
from app.repositories.reports import SupabaseReportRepository
from app.schemas.report import ReportCreateForm, ReportCreateResponse
from app.services.image_validation import ValidatedImage
from app.storage.evidence import SupabaseEvidenceStorage


REFERENCE_ALPHABET = "ABCDEFGHJKLMNPQRSTUVWXYZ23456789"


def generate_report_reference(*, year: int | None = None) -> str:
    """Create the human-friendly reference format from the API contract."""

    reference_year = year or datetime.now(timezone.utc).year
    suffix = "".join(choice(REFERENCE_ALPHABET) for _ in range(6))
    return f"NG-{reference_year}-{suffix}"


def _storage_path(report_id: UUID, image: ValidatedImage) -> str:
    extension = {
        "image/jpeg": "jpg",
        "image/png": "png",
        "image/webp": "webp",
    }[image.mime_type]
    return f"{report_id}/{uuid4()}.{extension}"


def persist_report(
    *,
    form: ReportCreateForm,
    contents: bytes,
    image: ValidatedImage,
    repository: SupabaseReportRepository,
    storage: SupabaseEvidenceStorage,
    idempotency_key_hash: str | None = None,
    payload_hash: str | None = None,
    user_id: str | None = None,
) -> ReportCreateResponse:
    """Persist once per key, cleaning up evidence on every failed insert."""

    if (idempotency_key_hash is None) != (payload_hash is None):
        raise ReportPersistenceError()

    if idempotency_key_hash is not None and payload_hash is not None:
        existing = repository.find_by_idempotency_key_hash(idempotency_key_hash)
        if existing is not None:
            return _replay_or_conflict(existing, payload_hash)

    report_id = uuid4()
    object_path = _storage_path(report_id, image)
    access_token = generate_report_access_token()
    report_reference = generate_report_reference()

    storage.upload(object_path, contents, image.mime_type)

    record = {
        "id": str(report_id),
        "reference": report_reference,
        "access_token_hash": hash_report_access_token(access_token),
        "status": "RECEIVED",
        "user_description": form.description,
        "locality": form.locality,
        "landmark": form.landmark,
        "latitude": form.latitude,
        "longitude": form.longitude,
        "state_code": form.state_code,
        "city": form.city,
        "image_storage_key": object_path,
        "image_mime_type": image.mime_type,
        "image_size_bytes": image.size_bytes,
        "contact_name": form.contact_name,
        "contact_email": form.contact_email,
        "contact_phone": form.contact_phone,
        "include_contact_in_complaint": form.include_contact_in_complaint,
        "consent_ai_processing_at": datetime.now(timezone.utc).isoformat(),
        "idempotency_key_hash": idempotency_key_hash,
        "idempotency_payload_hash": payload_hash,
        "user_id": user_id,
    }

    try:
        persisted = repository.insert(record)
    except IdempotencyKeyDatabaseConflict:
        _cleanup_storage(storage, object_path)
        if idempotency_key_hash is None or payload_hash is None:
            raise ReportPersistenceError()
        existing = repository.find_by_idempotency_key_hash(idempotency_key_hash)
        if existing is None:
            raise ReportPersistenceError()
        return _replay_or_conflict(existing, payload_hash)
    except (DuplicateReportError, ReportPersistenceError):
        _cleanup_storage(storage, object_path)
        raise
    except Exception as exc:
        _cleanup_storage(storage, object_path)
        raise ReportPersistenceError() from exc

    try:
        return ReportCreateResponse(
            report_id=persisted["id"],
            reference=persisted["reference"],
            access_token=access_token,
            status=persisted["status"],
            created_at=persisted["created_at"],
            replayed=False,
        )
    except Exception as exc:
        # A successful DB insert cannot be rolled back through the current SDK
        # abstraction; keep this failure generic and never return a false success.
        raise ReportPersistenceError() from exc


def _cleanup_storage(storage: SupabaseEvidenceStorage, object_path: str) -> None:
    try:
        storage.delete(object_path)
    except Exception:
        pass


def _replay_or_conflict(
    existing: dict[str, object], payload_hash: str
) -> ReportCreateResponse:
    if existing.get("idempotency_payload_hash") != payload_hash:
        raise IdempotencyConflictError()
    try:
        return ReportCreateResponse(
            report_id=existing["id"],
            reference=existing["reference"],
            access_token=None,
            status=existing["status"],
            created_at=existing["created_at"],
            replayed=True,
        )
    except Exception as exc:
        raise ReportPersistenceError() from exc
