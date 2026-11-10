"""Google ADK/Gemini implementation of the analysis provider boundary."""

import asyncio
from typing import Any
from uuid import uuid4

from google.adk import Runner
from google.adk.sessions import BaseSessionService, InMemorySessionService
from google.genai import types
from pydantic import ValidationError

from app.agents.incident_analysis import build_incident_analysis_agent
from app.core.errors import (
    AnalysisAuthenticationError,
    AnalysisConfigurationError,
    AnalysisExecutionError,
    AnalysisInvalidResponseError,
    AnalysisQuotaError,
    AnalysisRateLimitError,
    AnalysisTimeoutError,
    AppError,
)
from app.core.settings import Settings
from app.providers.analysis import default_text_context, validate_analysis_input
from app.schemas.analysis import IncidentAnalysisResult


class GeminiADKProvider:
    """Run the one IncidentAnalysisAgent with safe, bounded execution."""

    app_name = "nigrani_ai"
    user_id = "incident_analysis"
    max_transient_retries = 1

    def __init__(
        self,
        settings: Settings,
        *,
        session_service: BaseSessionService | None = None,
        runner: Runner | Any | None = None,
    ) -> None:
        self.settings = settings
        if settings.ai_provider != "adk_gemini":
            raise AnalysisConfigurationError()
        if settings.google_api_key is None or not settings.google_api_key.get_secret_value():
            raise AnalysisConfigurationError()

        self.session_service = session_service or InMemorySessionService()
        if runner is None:
            agent = build_incident_analysis_agent(
                model_name=settings.gemini_model,
                api_key=settings.google_api_key.get_secret_value(),
            )
            self.runner = Runner(
                app_name=self.app_name,
                agent=agent,
                session_service=self.session_service,
            )
        else:
            self.runner = runner

    async def analyze(
        self,
        *,
        image_bytes: bytes,
        mime_type: str,
        description: str,
        locality: str,
        landmark: str | None = None,
    ) -> IncidentAnalysisResult:
        validated_image = validate_analysis_input(
            image_bytes=image_bytes,
            mime_type=mime_type,
            settings=self.settings,
        )
        session_id = str(uuid4())
        try:
            await self.session_service.create_session(
                app_name=self.app_name,
                user_id=self.user_id,
                session_id=session_id,
            )
            content = types.Content(
                role="user",
                parts=[
                    types.Part.from_bytes(
                        data=image_bytes,
                        mime_type=validated_image.mime_type,
                    ),
                    types.Part.from_text(
                        text=default_text_context(
                            description=description,
                            locality=locality,
                            landmark=landmark,
                        )
                    ),
                ],
            )
            return await self._run_with_bounded_retry(
                session_id=session_id,
                content=content,
            )
        except (
            AnalysisAuthenticationError,
            AnalysisExecutionError,
            AnalysisInvalidResponseError,
            AnalysisQuotaError,
            AnalysisRateLimitError,
            AnalysisTimeoutError,
        ):
            raise
        except asyncio.TimeoutError:
            raise AnalysisTimeoutError() from None
        except Exception as error:
            raise self._map_provider_error(error) from None

    async def _run_with_bounded_retry(
        self,
        *,
        session_id: str,
        content: types.Content,
    ) -> IncidentAnalysisResult:
        """Retry only transient provider failures once, without logging details."""

        for attempt in range(self.max_transient_retries + 1):
            try:
                return await asyncio.wait_for(
                    self._run_and_extract(
                        session_id=session_id,
                        content=content,
                    ),
                    timeout=self.settings.ai_request_timeout_seconds,
                )
            except asyncio.TimeoutError:
                error: AppError = AnalysisTimeoutError()
            except (
                AnalysisAuthenticationError,
                AnalysisExecutionError,
                AnalysisInvalidResponseError,
                AnalysisQuotaError,
                AnalysisRateLimitError,
                AnalysisTimeoutError,
            ) as provider_error:
                error = provider_error
            except Exception as raw_error:
                error = self._map_provider_error(raw_error)

            retryable = isinstance(
                error,
                (AnalysisExecutionError, AnalysisRateLimitError, AnalysisTimeoutError),
            )
            if retryable and attempt < self.max_transient_retries:
                continue
            raise error

        raise AnalysisExecutionError()

    async def _run_and_extract(
        self,
        *,
        session_id: str,
        content: types.Content,
    ) -> IncidentAnalysisResult:
        final_event: Any | None = None
        async for event in self.runner.run_async(
            user_id=self.user_id,
            session_id=session_id,
            new_message=content,
        ):
            if event.is_final_response():
                final_event = event

        if final_event is None or getattr(final_event, "error_code", None):
            raise AnalysisExecutionError()

        response_text = "".join(
            part.text
            for part in (getattr(final_event.content, "parts", None) or [])
            if getattr(part, "text", None) and not getattr(part, "thought", False)
        ).strip()
        if not response_text:
            raise AnalysisInvalidResponseError()

        try:
            return IncidentAnalysisResult.model_validate_json(response_text)
        except (ValidationError, ValueError):
            raise AnalysisInvalidResponseError() from None

    @staticmethod
    def _map_provider_error(error: Exception) -> AppError:
        """Map third-party failures to safe, stable application errors."""

        error_name = type(error).__name__.lower()
        status_code = getattr(error, "status_code", None)
        if status_code is None:
            status_code = getattr(error, "code", None)

        if "quota" in error_name or "resourceexhausted" in error_name:
            return AnalysisQuotaError()
        if status_code == 429 or "rate" in error_name:
            return AnalysisRateLimitError()
        if status_code in {401, 403} or any(
            marker in error_name
            for marker in ("authentication", "unauthorized", "permission", "forbidden")
        ):
            return AnalysisAuthenticationError()
        return AnalysisExecutionError()
