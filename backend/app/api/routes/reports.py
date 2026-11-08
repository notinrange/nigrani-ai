"""Report intake and private persistence route."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Header, Request, UploadFile, status

from app.api.deps import get_app_settings, get_report_access_throttle, get_supabase_provider
from app.core.errors import ReportAccessDeniedError, ReportAccessTokenRequiredError
from app.core.idempotency import hash_idempotency_key, hash_report_payload, validate_idempotency_key
from app.core.settings import Settings
from app.core.supabase import SupabaseClientProvider
from app.repositories.reports import SupabaseReportRepository
from app.schemas.report import ReportCreateForm, ReportCreateResponse
from app.schemas.report import ReportDetailResponse
from app.services.image_validation import validate_image_bytes
from app.services.report_persistence import persist_report
from app.services.report_access import get_report_for_access
from app.storage.evidence import SupabaseEvidenceStorage
from app.core.throttle import ReportAccessThrottle


router = APIRouter(prefix="/reports", tags=["reports"])


@router.post(
    "",
    response_model=ReportCreateResponse,
    status_code=status.HTTP_201_CREATED,
    summary="Create a private incident report",
)
async def create_report(
    image: Annotated[UploadFile, File(...)],
    description: Annotated[str, Form(...)],
    locality: Annotated[str, Form(...)],
    consent_ai_processing: Annotated[bool, Form(...)],
    landmark: Annotated[str | None, Form()] = None,
    latitude: Annotated[float | None, Form()] = None,
    longitude: Annotated[float | None, Form()] = None,
    contact_name: Annotated[str | None, Form()] = None,
    contact_email: Annotated[str | None, Form()] = None,
    contact_phone: Annotated[str | None, Form()] = None,
    include_contact_in_complaint: Annotated[bool, Form()] = False,
    idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
) -> ReportCreateResponse:
    form = ReportCreateForm(
        description=description,
        locality=locality,
        landmark=landmark,
        latitude=latitude,
        longitude=longitude,
        contact_name=contact_name,
        contact_email=contact_email,
        contact_phone=contact_phone,
        include_contact_in_complaint=include_contact_in_complaint,
        consent_ai_processing=consent_ai_processing,
    )

    max_bytes = settings.max_upload_mb * 1024 * 1024
    try:
        contents = await image.read(max_bytes + 1)
    finally:
        await image.close()
    validated_image = validate_image_bytes(contents, settings)

    normalized_idempotency_key = (
        validate_idempotency_key(idempotency_key) if idempotency_key is not None else None
    )
    idempotency_key_hash = (
        hash_idempotency_key(normalized_idempotency_key)
        if normalized_idempotency_key is not None
        else None
    )
    payload_hash = (
        hash_report_payload(form, contents) if normalized_idempotency_key is not None else None
    )

    client = supabase_provider.get_client()
    repository = SupabaseReportRepository(client)
    storage = SupabaseEvidenceStorage(client, settings.supabase_evidence_bucket)
    return persist_report(
        form=form,
        contents=contents,
        image=validated_image,
        repository=repository,
        storage=storage,
        idempotency_key_hash=idempotency_key_hash,
        payload_hash=payload_hash,
    )


@router.get(
    "/{report_id}",
    response_model=ReportDetailResponse,
    summary="Retrieve a private report with its report access token",
)
def retrieve_report(
    request: Request,
    report_id: str,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
) -> ReportDetailResponse:
    client_key = request.client.host if request.client else "unknown"
    if throttle.is_blocked(client_key):
        raise ReportAccessDeniedError()
    if not access_token:
        throttle.record_failure(client_key)
        raise ReportAccessTokenRequiredError()

    client = supabase_provider.get_client()
    repository = SupabaseReportRepository(client)
    storage = SupabaseEvidenceStorage(client, settings.supabase_evidence_bucket)
    try:
        return get_report_for_access(
            report_id=report_id,
            access_token=access_token,
            repository=repository,
            storage=storage,
            token_ttl_days=settings.report_access_token_ttl_days,
            signed_url_ttl_seconds=settings.report_evidence_signed_url_ttl_seconds,
        )
    except ReportAccessDeniedError:
        throttle.record_failure(client_key)
        raise
