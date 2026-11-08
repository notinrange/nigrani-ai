"""Validation-only report intake route for M1.1."""

from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, UploadFile

from app.api.deps import get_app_settings
from app.core.errors import ReportPersistenceNotImplementedError
from app.core.settings import Settings
from app.schemas.report import ReportCreateForm
from app.services.image_validation import validate_image_bytes


router = APIRouter(prefix="/reports", tags=["reports"])


@router.post(
    "",
    status_code=501,
    summary="Validate a report intake request",
    description=(
        "M1.1 validates the multipart request only. It does not persist metadata or evidence; "
        "persistence is intentionally deferred to M1.2."
    ),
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
) -> None:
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
    validate_image_bytes(contents, settings)

    # The valid request deliberately stops here: M1.2 owns storage and persistence.
    raise ReportPersistenceNotImplementedError()
