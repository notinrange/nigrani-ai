"""Configured analysis provider selection."""

from app.core.errors import AnalysisConfigurationError
from app.core.settings import Settings
from app.providers.analysis import AnalysisProvider
from app.providers.gemini_adk import GeminiADKProvider
from app.providers.mock import MockAnalysisProvider


def create_analysis_provider(settings: Settings) -> AnalysisProvider:
    """Build the explicitly configured provider without making a model call."""

    if settings.ai_provider == "mock":
        return MockAnalysisProvider(settings)
    if settings.ai_provider == "adk_gemini":
        return GeminiADKProvider(settings)
    raise AnalysisConfigurationError()
