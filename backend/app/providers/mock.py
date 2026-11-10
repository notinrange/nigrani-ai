"""Deterministic, network-free analysis provider."""

from app.core.settings import Settings
from app.providers.analysis import validate_analysis_input
from app.schemas.analysis import ConfidenceLevel, IncidentAnalysisResult


class MockAnalysisProvider:
    """Return a safe placeholder while keeping the analysis contract testable."""

    def __init__(self, settings: Settings) -> None:
        self.settings = settings

    async def analyze(
        self,
        *,
        image_bytes: bytes,
        mime_type: str,
        description: str,
        locality: str,
        landmark: str | None = None,
    ) -> IncidentAnalysisResult:
        validate_analysis_input(
            image_bytes=image_bytes,
            mime_type=mime_type,
            settings=self.settings,
        )
        # Keep all supplied context out of the result. Mock mode must not imply
        # that a model saw or confirmed anything in the photograph.
        return IncidentAnalysisResult(
            incident_category="unclear",
            factual_summary=(
                "Mock analysis is enabled; no automated visual assessment was performed."
            ),
            visual_observations=[
                "No model-generated visual observation is available in mock mode."
            ],
            visible_evidence=[
                "The submitted image was accepted by the backend image validator."
            ],
            uncertainties=[
                "A human must review the photograph before any incident category is confirmed."
            ],
            confidence_level=ConfidenceLevel.unknown,
            requires_human_review=True,
        )
