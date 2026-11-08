"""Atomic report evidence and metadata persistence workflow."""

from datetime import datetime, timezone
from secrets import choice
from uuid import UUID, uuid4

from app.core.errors import DuplicateReportError, ReportPersistenceError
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
) -> ReportCreateResponse:
    """Upload evidence, then insert metadata, deleting evidence on DB failure."""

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
        "image_storage_key": object_path,
        "image_mime_type": image.mime_type,
        "image_size_bytes": image.size_bytes,
        "contact_name": form.contact_name,
        "contact_email": form.contact_email,
        "contact_phone": form.contact_phone,
        "include_contact_in_complaint": form.include_contact_in_complaint,
        "consent_ai_processing_at": datetime.now(timezone.utc).isoformat(),
    }

    try:
        persisted = repository.insert(record)
    except (DuplicateReportError, ReportPersistenceError):
        try:
            storage.delete(object_path)
        except Exception:
            pass
        raise
    except Exception as exc:
        try:
            storage.delete(object_path)
        except Exception:
            pass
        raise ReportPersistenceError() from exc

    try:
        return ReportCreateResponse(
            report_id=persisted["id"],
            reference=persisted["reference"],
            access_token=access_token,
            status=persisted["status"],
            created_at=persisted["created_at"],
        )
    except Exception as exc:
        # A successful DB insert cannot be rolled back through the current SDK
        # abstraction; keep this failure generic and never return a false success.
        raise ReportPersistenceError() from exc
