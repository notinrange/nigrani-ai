"""Provider protocol and shared analysis input validation."""

from typing import Protocol

from app.core.errors import AppError
from app.core.settings import Settings
from app.schemas.analysis import IncidentAnalysisResult
from app.services.image_validation import ValidatedImage, validate_image_bytes


class AnalysisProvider(Protocol):
    """Async boundary shared by mock and ADK/Gemini implementations."""

    async def analyze(
        self,
        *,
        image_bytes: bytes,
        mime_type: str,
        description: str,
        locality: str,
        landmark: str | None = None,
    ) -> IncidentAnalysisResult:
        """Return a validated assessment or raise a safe analysis error."""


def validate_analysis_input(
    *,
    image_bytes: bytes,
    mime_type: str,
    settings: Settings,
) -> ValidatedImage:
    """Revalidate image bytes before any provider receives them."""

    validated_image = validate_image_bytes(image_bytes, settings)
    if validated_image.mime_type != mime_type:
        raise AppError(
            code="IMAGE_MIME_MISMATCH",
            message="The image MIME type does not match its validated contents.",
            status_code=422,
        )
    return validated_image


def default_text_context(
    *,
    description: str,
    locality: str,
    landmark: str | None,
) -> str:
    """Build bounded, non-sensitive resident context for the model."""

    landmark_line = f"\nOptional landmark: {landmark}" if landmark else ""
    return (
        "Analyze only the visible evidence in the attached incident photograph.\n"
        f"Resident description: {description}\n"
        f"Resident-entered locality: {locality}"
        f"{landmark_line}"
    )
