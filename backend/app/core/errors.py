"""Safe, centralized API error handling."""

from uuid import uuid4

from fastapi import FastAPI, Request
from fastapi.exceptions import RequestValidationError
from fastapi.responses import JSONResponse
from pydantic import BaseModel
from starlette.exceptions import HTTPException as StarletteHTTPException


class ErrorDetails(BaseModel):
    code: str
    message: str
    request_id: str


class ErrorResponse(BaseModel):
    error: ErrorDetails


class AppError(Exception):
    """Expected application failure that can be safely returned to a client."""

    def __init__(self, code: str, message: str, status_code: int = 400) -> None:
        super().__init__(message)
        self.code = code
        self.message = message
        self.status_code = status_code


class SupabaseConfigurationError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="SUPABASE_NOT_CONFIGURED",
            message="Supabase is not configured.",
            status_code=503,
        )


class SupabaseConnectionError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="SUPABASE_UNAVAILABLE",
            message="Supabase is temporarily unavailable.",
            status_code=503,
        )


class EvidenceUploadError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="EVIDENCE_UPLOAD_FAILED",
            message="Incident evidence could not be stored.",
            status_code=503,
        )


class ReportPersistenceError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="REPORT_PERSISTENCE_FAILED",
            message="The incident report could not be saved.",
            status_code=503,
        )


class DuplicateReportError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="DUPLICATE_REPORT",
            message="This incident report could not be created because it conflicts with an existing report.",
            status_code=409,
        )


class InvalidIdempotencyKeyError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="INVALID_IDEMPOTENCY_KEY",
            message="The Idempotency-Key header has an invalid format.",
            status_code=400,
        )


class IdempotencyConflictError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="IDEMPOTENCY_KEY_REUSED",
            message="This Idempotency-Key was already used with a different report payload.",
            status_code=409,
        )


class IdempotencyKeyDatabaseConflict(Exception):
    """Internal signal for the database uniqueness race on an idempotency key."""


class ReportAccessTokenRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="REPORT_ACCESS_TOKEN_REQUIRED",
            message="A report access token is required.",
            status_code=401,
        )


class ReportAccessDeniedError(AppError):
    """Deliberately generic authorization failure for report retrieval."""

    def __init__(self) -> None:
        super().__init__(
            code="REPORT_ACCESS_DENIED",
            message="Report access could not be authorized.",
            status_code=404,
        )


class ReportRetrievalError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="REPORT_RETRIEVAL_FAILED",
            message="The incident report could not be retrieved.",
            status_code=503,
        )


class ReportEvidenceUnavailableError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="REPORT_EVIDENCE_UNAVAILABLE",
            message="Incident evidence is temporarily unavailable.",
            status_code=503,
        )


class AnalysisConfigurationError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_PROVIDER_NOT_CONFIGURED",
            message="The configured AI provider is not ready.",
            status_code=503,
        )


class AnalysisAuthenticationError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_AUTHENTICATION_FAILED",
            message="The AI provider could not authenticate the analysis request.",
            status_code=503,
        )


class AnalysisRateLimitError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_RATE_LIMITED",
            message="The AI provider temporarily limited analysis requests.",
            status_code=503,
        )


class AnalysisQuotaError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_QUOTA_EXHAUSTED",
            message="The AI provider quota is unavailable for analysis.",
            status_code=503,
        )


class AnalysisTimeoutError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_ANALYSIS_TIMEOUT",
            message="The incident analysis timed out.",
            status_code=504,
        )


class AnalysisInvalidResponseError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_INVALID_RESPONSE",
            message="The AI provider returned an invalid analysis.",
            status_code=502,
        )


class AnalysisExecutionError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_ANALYSIS_FAILED",
            message="The incident analysis could not be completed.",
            status_code=503,
        )


class AnalysisConsentRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_CONSENT_REQUIRED",
            message="AI processing consent is required for this report.",
            status_code=403,
        )


class AnalysisEvidenceUnavailableError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_EVIDENCE_UNAVAILABLE",
            message="The incident evidence is temporarily unavailable for analysis.",
            status_code=503,
        )


class AnalysisPersistenceError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_ANALYSIS_PERSISTENCE_FAILED",
            message="The incident analysis could not be saved.",
            status_code=503,
        )


class AnalysisInProgressError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="AI_ANALYSIS_IN_PROGRESS",
            message="An analysis for this report is already in progress.",
            status_code=409,
        )


class AnalysisClaimConflict(Exception):
    """Internal signal for the unique report-analysis claim race."""


class ComplaintAnalysisNotReadyError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="ANALYSIS_NOT_READY",
            message="A completed incident analysis is required before drafting a complaint.",
            status_code=409,
        )


class HumanReviewRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="HUMAN_REVIEW_REQUIRED",
            message="Please review and confirm the assessment before drafting a complaint.",
            status_code=422,
        )


class ComplaintDraftPersistenceError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="COMPLAINT_DRAFT_PERSISTENCE_FAILED",
            message="The complaint draft could not be recorded.",
            status_code=503,
        )


class ComplaintDraftRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="COMPLAINT_DRAFT_REQUIRED",
            message="Prepare and review a complaint draft before opening a handoff.",
            status_code=409,
        )


class UserApprovalRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="USER_APPROVAL_REQUIRED",
            message="Please approve the complaint text and destination before continuing.",
            status_code=422,
        )


class ChannelNotAvailableError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="CHANNEL_NOT_AVAILABLE",
            message="This destination is not configured.",
            status_code=409,
        )


class SubmissionNotFoundError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="SUBMISSION_NOT_FOUND",
            message="The handoff record could not be found for this report.",
            status_code=404,
        )


class SubmissionNotConfirmableError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="SUBMISSION_NOT_CONFIRMABLE",
            message="This handoff cannot be confirmed in its current state.",
            status_code=409,
        )


class HandoffPersistenceError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="HANDOFF_PERSISTENCE_FAILED",
            message="The handoff could not be recorded.",
            status_code=503,
        )


class PublicSharingConsentRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="PUBLIC_SHARING_CONSENT_REQUIRED",
            message="Separate consent to public sharing is required before a social post draft is prepared.",
            status_code=422,
        )


class ReviewRequiredError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="REVIEW_REQUIRED",
            message="Review the assessment and prepare a complaint draft before preparing a social post.",
            status_code=409,
        )


class SocialDraftPersistenceError(AppError):
    def __init__(self) -> None:
        super().__init__(
            code="SOCIAL_DRAFT_PERSISTENCE_FAILED",
            message="The social post draft could not be recorded.",
            status_code=503,
        )


def request_id_for(request: Request) -> str:
    return getattr(request.state, "request_id", "unknown")


def error_response(
    request: Request,
    *,
    code: str,
    message: str,
    status_code: int,
) -> JSONResponse:
    payload = ErrorResponse(
        error=ErrorDetails(
            code=code,
            message=message,
            request_id=request_id_for(request),
        )
    )
    return JSONResponse(status_code=status_code, content=payload.model_dump(mode="json"))


async def app_error_handler(request: Request, exc: AppError) -> JSONResponse:
    return error_response(
        request,
        code=exc.code,
        message=exc.message,
        status_code=exc.status_code,
    )


async def validation_error_handler(request: Request, exc: RequestValidationError) -> JSONResponse:
    # Validation locations and input values may contain user data; keep the public envelope generic.
    return error_response(
        request,
        code="VALIDATION_ERROR",
        message="Request validation failed.",
        status_code=422,
    )


async def http_error_handler(request: Request, exc: StarletteHTTPException) -> JSONResponse:
    message = exc.detail if isinstance(exc.detail, str) else "Request failed."
    return error_response(
        request,
        code="HTTP_ERROR",
        message=message,
        status_code=exc.status_code,
    )


async def unhandled_error_handler(request: Request, exc: Exception) -> JSONResponse:
    # Do not log the exception object: third-party errors can contain URLs, headers or secrets.
    return error_response(
        request,
        code="INTERNAL_ERROR",
        message="An unexpected server error occurred.",
        status_code=500,
    )


def install_exception_handlers(app: FastAPI) -> None:
    app.add_exception_handler(AppError, app_error_handler)
    app.add_exception_handler(RequestValidationError, validation_error_handler)
    app.add_exception_handler(StarletteHTTPException, http_error_handler)
    app.add_exception_handler(Exception, unhandled_error_handler)


def new_request_id() -> str:
    return uuid4().hex
