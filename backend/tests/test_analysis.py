"""M2.2 analysis schema, provider and ADK boundary tests."""

import asyncio
import json
from io import BytesIO
from typing import Any

import pytest
from google.adk.sessions import InMemorySessionService
from google.genai import types
from PIL import Image
from pydantic import ValidationError

from app.agents.incident_analysis import (
    build_gemini_output_schema,
    build_incident_analysis_agent,
    sanitize_gemini_schema,
)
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
from app.providers.factory import create_analysis_provider
from app.providers.gemini_adk import GeminiADKProvider
from app.providers.mock import MockAnalysisProvider
from app.schemas.analysis import IncidentAnalysisResult


def make_image() -> bytes:
    output = BytesIO()
    Image.new("RGB", (16, 16), color=(18, 96, 76)).save(output, format="PNG")
    return output.getvalue()


def make_settings(**overrides: Any) -> Settings:
    return Settings(_env_file=None, **overrides)


def make_result_payload(**overrides: Any) -> dict[str, Any]:
    payload: dict[str, Any] = {
        "incident_category": "garbage_accumulation",
        "factual_summary": "Visible waste is accumulated beside a roadside area.",
        "visual_observations": ["Several discarded items are visible on the ground."],
        "visible_evidence": ["The image visibly contains a pile of mixed waste."],
        "uncertainties": ["The image does not establish the source or cause of the waste."],
        "confidence_level": "medium",
        "requires_human_review": True,
    }
    payload.update(overrides)
    return payload


def run(coroutine):
    return asyncio.run(coroutine)


class FakeEvent:
    def __init__(self, text: str | None = None, *, error_code: str | None = None) -> None:
        self.content = (
            types.Content(role="model", parts=[types.Part.from_text(text=text)])
            if text is not None
            else None
        )
        self.error_code = error_code

    def is_final_response(self) -> bool:
        return True


class FakeRunner:
    def __init__(self, *, event: FakeEvent | None = None, error: Exception | None = None, hang: bool = False) -> None:
        self.event = event
        self.error = error
        self.hang = hang
        self.message: types.Content | None = None

    def run_async(self, *, user_id: str, session_id: str, new_message: types.Content):
        self.message = new_message

        async def events():
            if self.hang:
                await asyncio.sleep(10)
            if self.error is not None:
                raise self.error
            if self.event is not None:
                yield self.event

        return events()


def make_gemini_provider(*, runner: FakeRunner, timeout: int = 1) -> GeminiADKProvider:
    return GeminiADKProvider(
        make_settings(
            ai_provider="adk_gemini",
            google_api_key="test-key-not-real",
            ai_request_timeout_seconds=timeout,
        ),
        session_service=InMemorySessionService(),
        runner=runner,
    )


def test_valid_incident_analysis_result_is_strict_and_human_reviewable() -> None:
    result = IncidentAnalysisResult.model_validate(make_result_payload())

    assert result.incident_category.value == "garbage_accumulation"
    assert result.confidence_level.value == "medium"
    assert result.requires_human_review is True


def test_schema_rejects_missing_observations() -> None:
    payload = make_result_payload()
    del payload["visual_observations"]

    with pytest.raises(ValidationError):
        IncidentAnalysisResult.model_validate(payload)


def test_schema_rejects_invalid_category() -> None:
    with pytest.raises(ValidationError):
        IncidentAnalysisResult.model_validate(
            make_result_payload(incident_category="chemical_pollution")
        )


def test_schema_rejects_extra_fields_and_false_human_review() -> None:
    with pytest.raises(ValidationError):
        IncidentAnalysisResult.model_validate(make_result_payload(unexpected="value"))
    with pytest.raises(ValidationError):
        IncidentAnalysisResult.model_validate(make_result_payload(requires_human_review=False))


def test_gemini_schema_sanitizer_removes_unsupported_keys_recursively() -> None:
    source = {
        "additionalProperties": False,
        "properties": {
            "nested": {
                "additional_properties": True,
                "items": [
                    {"additionalProperties": False, "type": "object"},
                ],
            }
        },
    }

    sanitized = sanitize_gemini_schema(source)

    assert sanitized == {
        "properties": {
            "nested": {
                "items": [{"type": "object"}],
            }
        }
    }
    assert source["additionalProperties"] is False


def test_gemini_output_schema_preserves_required_fields_and_enums() -> None:
    source = IncidentAnalysisResult.model_json_schema()
    sanitized = build_gemini_output_schema()

    assert source["additionalProperties"] is False
    assert "additionalProperties" not in sanitized
    assert "additional_properties" not in json.dumps(sanitized)
    assert sanitized["required"] == source["required"]
    assert sanitized["properties"].keys() == source["properties"].keys()
    assert sanitized["$defs"]["IncidentCategory"]["enum"] == [
        "garbage_accumulation",
        "suspected_open_waste_burning",
        "visible_smoke_or_haze",
        "sewage_or_stagnant_water",
        "construction_dust_or_debris",
        "other",
        "unclear",
    ]

    def assert_supported_schema_keys(value: Any) -> None:
        if isinstance(value, dict):
            assert "additionalProperties" not in value
            assert "additional_properties" not in value
            for child in value.values():
                assert_supported_schema_keys(child)
        elif isinstance(value, list):
            for child in value:
                assert_supported_schema_keys(child)

    assert_supported_schema_keys(sanitized)


def test_gemini_output_schema_is_accepted_as_dictionary_by_genai_config() -> None:
    config = types.GenerateContentConfig(
        response_mime_type="application/json",
        response_schema=build_gemini_output_schema(),
    )

    assert isinstance(config.response_schema, dict)
    assert "additionalProperties" not in json.dumps(config.response_schema)


def test_mock_provider_returns_deterministic_safe_result_without_network(monkeypatch: pytest.MonkeyPatch) -> None:
    def fail_if_client_created(**kwargs: Any):
        raise AssertionError("mock provider must not create a GenAI client")

    monkeypatch.setattr("google.genai.Client", fail_if_client_created)
    provider = MockAnalysisProvider(make_settings())

    result = run(
        provider.analyze(
            image_bytes=make_image(),
            mime_type="image/png",
            description="A visible accumulation of waste is beside the road.",
            locality="Bhalswa Dairy",
        )
    )

    assert result.incident_category.value == "unclear"
    assert result.confidence_level.value == "unknown"
    assert result.requires_human_review is True


@pytest.mark.parametrize(
    ("image_bytes", "mime_type", "error_code"),
    [
        (b"not-an-image", "image/png", "IMAGE_TYPE_NOT_ALLOWED"),
        (b"\x89PNG\r\n\x1a\ncorrupt", "image/png", "INVALID_IMAGE"),
        (make_image(), "image/jpeg", "IMAGE_MIME_MISMATCH"),
    ],
)
def test_mock_provider_rejects_invalid_images_and_mime(
    image_bytes: bytes,
    mime_type: str,
    error_code: str,
) -> None:
    provider = MockAnalysisProvider(make_settings())

    with pytest.raises(AppError) as error:
        run(
            provider.analyze(
                image_bytes=image_bytes,
                mime_type=mime_type,
                description="A visible accumulation of waste is beside the road.",
                locality="Bhalswa Dairy",
            )
        )

    assert error.value.code == error_code


def test_factory_defaults_to_mock_and_accepts_explicit_adk_mode() -> None:
    assert isinstance(create_analysis_provider(make_settings()), MockAnalysisProvider)

    with pytest.raises(AnalysisConfigurationError):
        create_analysis_provider(make_settings(ai_provider="adk_gemini"))


def test_factory_builds_adk_provider_without_network_activity() -> None:
    provider = create_analysis_provider(
        make_settings(
            ai_provider="adk_gemini",
            google_api_key="test-key-not-real",
        )
    )

    assert isinstance(provider, GeminiADKProvider)
    assert provider.runner.agent.name == "incident_analysis_agent"


def test_adk_settings_are_explicit_and_default_model_is_stable() -> None:
    settings = make_settings(
        ai_provider="adk_gemini",
        google_api_key="test-key-not-real",
        gemini_model="",
    )

    assert settings.ai_provider == "adk_gemini"
    assert settings.gemini_model == "gemini-3.5-flash-lite"
    assert settings.google_api_key is not None
    assert "test-key-not-real" not in repr(settings)


def test_incident_analysis_agent_uses_one_sanitized_output_schema() -> None:
    agent = build_incident_analysis_agent(
        model_name="gemini-3.5-flash-lite",
        api_key="test-key-not-real",
    )

    assert agent.name == "incident_analysis_agent"
    assert isinstance(agent.output_schema, dict)
    assert agent.output_schema == build_gemini_output_schema()
    assert "additionalProperties" not in json.dumps(agent.output_schema)
    assert set(agent.output_schema["required"]) == {
        "incident_category",
        "factual_summary",
        "visual_observations",
        "visible_evidence",
        "uncertainties",
        "confidence_level",
        "requires_human_review",
    }
    assert agent.sub_agents == []
    assert agent.model.model == "gemini-3.5-flash-lite"


def test_gemini_provider_uses_multimodal_part_and_validates_final_output() -> None:
    runner = FakeRunner(event=FakeEvent(json.dumps(make_result_payload())))
    provider = make_gemini_provider(runner=runner)

    result = run(
        provider.analyze(
            image_bytes=make_image(),
            mime_type="image/png",
            description="Garbage is visible beside the roadside.",
            locality="Bhalswa Dairy",
            landmark="Near the market",
        )
    )

    assert result.incident_category.value == "garbage_accumulation"
    assert runner.message is not None
    assert runner.message.parts[0].inline_data.mime_type == "image/png"
    assert runner.message.parts[0].inline_data.data == make_image()
    assert "Bhalswa Dairy" in runner.message.parts[1].text
    assert "Near the market" in runner.message.parts[1].text


def test_gemini_provider_rejects_invalid_image_before_runner() -> None:
    runner = FakeRunner(event=FakeEvent(json.dumps(make_result_payload())))
    provider = make_gemini_provider(runner=runner)

    with pytest.raises(AppError) as error:
        run(
            provider.analyze(
                image_bytes=b"invalid",
                mime_type="image/png",
                description="A visible accumulation of waste is beside the road.",
                locality="Bhalswa Dairy",
            )
        )

    assert error.value.code == "IMAGE_TYPE_NOT_ALLOWED"
    assert runner.message is None


def test_gemini_provider_maps_malformed_response() -> None:
    provider = make_gemini_provider(runner=FakeRunner(event=FakeEvent('{"incident_category":"unclear"}')))

    with pytest.raises(AnalysisInvalidResponseError):
        run(
            provider.analyze(
                image_bytes=make_image(),
                mime_type="image/png",
                description="A visible accumulation of waste is beside the road.",
                locality="Bhalswa Dairy",
            )
        )


def test_gemini_provider_maps_timeout() -> None:
    provider = make_gemini_provider(runner=FakeRunner(hang=True), timeout=1)

    with pytest.raises(AnalysisTimeoutError):
        run(
            provider.analyze(
                image_bytes=make_image(),
                mime_type="image/png",
                description="A visible accumulation of waste is beside the road.",
                locality="Bhalswa Dairy",
            )
        )


class AuthenticationFailure(Exception):
    status_code = 401


class RateLimitFailure(Exception):
    status_code = 429


class QuotaResourceExhaustedError(Exception):
    status_code = 429


def test_gemini_provider_maps_authentication_rate_and_quota_errors() -> None:
    for failure, expected in (
        (AuthenticationFailure(), AnalysisAuthenticationError),
        (RateLimitFailure(), AnalysisRateLimitError),
        (QuotaResourceExhaustedError(), AnalysisQuotaError),
    ):
        provider = make_gemini_provider(
            runner=FakeRunner(error=failure)
        )
        with pytest.raises(expected):
            run(
                provider.analyze(
                    image_bytes=make_image(),
                    mime_type="image/png",
                    description="A visible accumulation of waste is beside the road.",
                    locality="Bhalswa Dairy",
                )
            )


def test_gemini_provider_maps_adk_execution_errors_without_fabricating_result() -> None:
    provider = make_gemini_provider(runner=FakeRunner(error=RuntimeError("provider failure")))

    with pytest.raises(AnalysisExecutionError):
        run(
            provider.analyze(
                image_bytes=make_image(),
                mime_type="image/png",
                description="A visible accumulation of waste is beside the road.",
                locality="Bhalswa Dairy",
            )
        )
