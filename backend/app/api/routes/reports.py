"""Report intake and private persistence route."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, UploadFile, status

from app.api.deps import get_app_settings, get_supabase_provider
from app.core.settings import Settings
from app.core.supabase import SupabaseClientProvider
from app.repositories.reports import SupabaseReportRepository
from app.schemas.report import ReportCreateForm, ReportCreateResponse
from app.services.image_validation import validate_image_bytes
from app.services.report_persistence import persist_report
from app.storage.evidence import SupabaseEvidenceStorage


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

    client = supabase_provider.get_client()
    repository = SupabaseReportRepository(client)
    storage = SupabaseEvidenceStorage(client, settings.supabase_evidence_bucket)
    return persist_report(
        form=form,
        contents=contents,
        image=validated_image,
        repository=repository,
        storage=storage,
    )
