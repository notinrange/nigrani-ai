"""Report intake and private persistence route."""

import re
from typing import Annotated

from fastapi import APIRouter, Depends, File, Form, Header, Request, Response, UploadFile, status

from app.api.deps import (
    get_analysis_in_flight_registry,
    get_analysis_provider,
    get_app_settings,
    get_report_access_throttle,
    get_supabase_provider,
)
from app.core.analysis_concurrency import AnalysisInFlightRegistry
from app.core.auth import AuthUser, acting_as, get_optional_user
from app.core.errors import ReportAccessDeniedError, ReportAccessTokenRequiredError
from app.core.idempotency import hash_idempotency_key, hash_report_payload, validate_idempotency_key
from app.core.settings import Settings
from app.core.supabase import SupabaseClientProvider
from app.repositories.reports import SupabaseReportRepository
from app.providers.analysis import AnalysisProvider
from app.schemas.analysis import IncidentAnalysisResponse
from app.schemas.complaint import ComplaintDraftRequest, ComplaintDraftResponse
from app.services.complaint_draft import create_complaint_draft
from app.schemas.handoff import (
    HandoffRequest,
    HandoffResponse,
    SubmissionConfirmationRequest,
    SubmissionListResponse,
    SubmissionSummary,
)
from app.services.handoff import confirm_submission, create_handoff, list_submissions
from app.schemas.social import SocialDraftRequest, SocialDraftResponse
from app.services.social_draft import create_social_draft
from app.schemas.report import ReportCreateForm, ReportCreateResponse
from app.schemas.report import ReportDetailResponse
from app.services.image_validation import validate_image_bytes
from app.services.report_persistence import persist_report
from app.services.report_access import get_report_for_access, get_report_for_reference_access
from app.services.report_analysis import analyze_report
from app.services.report_pdf import build_report_pdf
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
    state_code: Annotated[str | None, Form()] = None,
    city: Annotated[str | None, Form()] = None,
    contact_name: Annotated[str | None, Form()] = None,
    contact_email: Annotated[str | None, Form()] = None,
    contact_phone: Annotated[str | None, Form()] = None,
    include_contact_in_complaint: Annotated[bool, Form()] = False,
    idempotency_key: Annotated[str | None, Header(alias="Idempotency-Key")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    user: AuthUser | None = Depends(get_optional_user),
) -> ReportCreateResponse:
    form = ReportCreateForm(
        description=description,
        locality=locality,
        landmark=landmark,
        latitude=latitude,
        longitude=longitude,
        state_code=state_code,
        city=city,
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
        user_id=user.id if user else None,
    )


@router.post(
    "/{report_id}/analysis",
    response_model=IncidentAnalysisResponse,
    status_code=status.HTTP_200_OK,
    summary="Analyze an authorized incident report",
)
async def create_report_analysis(
    request: Request,
    report_id: str,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
    provider: AnalysisProvider = Depends(get_analysis_provider),
    in_flight: AnalysisInFlightRegistry = Depends(get_analysis_in_flight_registry),
) -> IncidentAnalysisResponse:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return await analyze_report(
                report_id=report_id,
                access_token=token,
                settings=settings,
                provider=provider,
                repository=repository,
                storage=storage,
                in_flight=in_flight,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise


@router.post(
    "/{report_id}/complaint-draft",
    response_model=ComplaintDraftResponse,
    status_code=status.HTTP_200_OK,
    summary="Prepare an editable complaint draft from the resident-reviewed assessment",
)
def create_complaint_draft_route(
    request: Request,
    report_id: str,
    body: ComplaintDraftRequest,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
) -> ComplaintDraftResponse:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, _storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return create_complaint_draft(
                report_id=report_id,
                access_token=token,
                request=body,
                settings=settings,
                repository=repository,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise


@router.post(
    "/{report_id}/handoff",
    response_model=HandoffResponse,
    status_code=status.HTTP_200_OK,
    summary="Get a Gmail compose or official portal handoff for a resident-approved draft",
)
def create_handoff_route(
    request: Request,
    report_id: str,
    body: HandoffRequest,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
) -> HandoffResponse:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, _storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return create_handoff(
                report_id=report_id,
                access_token=token,
                request=body,
                settings=settings,
                repository=repository,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise


@router.post(
    "/{report_id}/submission-confirmation",
    response_model=SubmissionSummary,
    status_code=status.HTTP_200_OK,
    summary="Record the resident's own confirmation that they sent or submitted the complaint",
)
def confirm_submission_route(
    request: Request,
    report_id: str,
    body: SubmissionConfirmationRequest,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
) -> SubmissionSummary:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, _storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return confirm_submission(
                report_id=report_id,
                access_token=token,
                request=body,
                settings=settings,
                repository=repository,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise


@router.get(
    "/{report_id}/submissions",
    response_model=SubmissionListResponse,
    summary="List this report's private handoff statuses",
)
def list_submissions_route(
    request: Request,
    report_id: str,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
) -> SubmissionListResponse:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, _storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return list_submissions(
                report_id=report_id,
                access_token=token,
                settings=settings,
                repository=repository,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise


@router.post(
    "/{report_id}/social-drafts",
    response_model=SocialDraftResponse,
    status_code=status.HTTP_200_OK,
    summary="Prepare a privacy-filtered public post draft (never published automatically)",
)
def create_social_draft_route(
    request: Request,
    report_id: str,
    body: SocialDraftRequest,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
) -> SocialDraftResponse:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, _storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return create_social_draft(
                report_id=report_id,
                access_token=token,
                request=body,
                settings=settings,
                repository=repository,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise


@router.get(
    "/{report_id}/pdf",
    response_class=Response,
    responses={200: {"content": {"application/pdf": {}}, "description": "The resident's PDF copy"}},
    summary="Download the resident's own PDF copy of a report (no access token inside)",
)
def download_report_pdf(
    request: Request,
    report_id: str,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
) -> Response:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            reference, pdf_bytes = build_report_pdf(
                report_id=report_id,
                access_token=token,
                settings=settings,
                repository=repository,
                storage=storage,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise
    safe_ref = re.sub(r"[^A-Za-z0-9-]", "", reference)[:40] or "report"
    return Response(
        content=pdf_bytes,
        media_type="application/pdf",
        headers={
            "Content-Disposition": f'attachment; filename="nigrani-report-{safe_ref}.pdf"',
            "Cache-Control": "no-store",
        },
    )


def _require_report_access_token(
    request: Request,
    access_token: str | None,
    throttle: ReportAccessThrottle,
    user: AuthUser | None = None,
) -> tuple[str, str]:
    """A report access token, or a signed-in user who owns the report, is required."""

    client_key = request.client.host if request.client else "unknown"
    if throttle.is_blocked(client_key):
        raise ReportAccessDeniedError()
    if not access_token and user is None:
        throttle.record_failure(client_key)
        raise ReportAccessTokenRequiredError()
    return access_token or "", client_key


def _record_access_denial(throttle: ReportAccessThrottle, client_key: str) -> None:
    throttle.record_failure(client_key)


def _private_report_dependencies(
    settings: Settings,
    supabase_provider: SupabaseClientProvider,
) -> tuple[SupabaseReportRepository, SupabaseEvidenceStorage]:
    client = supabase_provider.get_client()
    return (
        SupabaseReportRepository(client),
        SupabaseEvidenceStorage(client, settings.supabase_evidence_bucket),
    )


@router.get(
    "/lookup/{reference}",
    response_model=ReportDetailResponse,
    summary="Retrieve a private report by reference with its report access token",
)
def retrieve_report_by_reference(
    request: Request,
    reference: str,
    access_token: Annotated[str | None, Header(alias="X-Report-Access-Token")] = None,
    settings: Settings = Depends(get_app_settings),
    supabase_provider: SupabaseClientProvider = Depends(get_supabase_provider),
    throttle: ReportAccessThrottle = Depends(get_report_access_throttle),
    user: AuthUser | None = Depends(get_optional_user),
) -> ReportDetailResponse:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)
    repository, storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return get_report_for_reference_access(
                reference=reference,
                access_token=token,
                repository=repository,
                storage=storage,
                token_ttl_days=settings.report_access_token_ttl_days,
                signed_url_ttl_seconds=settings.report_evidence_signed_url_ttl_seconds,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise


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
    user: AuthUser | None = Depends(get_optional_user),
) -> ReportDetailResponse:
    token, client_key = _require_report_access_token(request, access_token, throttle, user)

    repository, storage = _private_report_dependencies(settings, supabase_provider)
    try:
        with acting_as(user):
            return get_report_for_access(
                report_id=report_id,
                access_token=token,
                repository=repository,
                storage=storage,
                token_ttl_days=settings.report_access_token_ttl_days,
                signed_url_ttl_seconds=settings.report_evidence_signed_url_ttl_seconds,
            )
    except ReportAccessDeniedError:
        _record_access_denial(throttle, client_key)
        raise
