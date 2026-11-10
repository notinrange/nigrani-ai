"""The single Nigrani AI environmental incident ADK agent."""

from typing import Any

from google import genai
from google.adk import Agent
from google.adk.models import Gemini

from app.schemas.analysis import IncidentAnalysisResult


INCIDENT_ANALYSIS_AGENT_NAME = "incident_analysis_agent"

INCIDENT_ANALYSIS_INSTRUCTION = """
You are Nigrani AI's IncidentAnalysisAgent. Analyze one submitted incident
photograph and the resident-entered context. Describe only what is visibly
supported by the photograph and clearly separate observations, visible
evidence, and uncertainty.

Safety rules:
- Never infer AQI, PM2.5, chemical composition, toxicity, or health impact.
- Never claim a specific pollution source, culprit, legal violation, or cause
  unless it is directly and visibly supported; do not make those claims.
- Never identify people, faces, number plates, sensitive traits, or intent.
- Never infer exact location from the image.
- Treat smoke or haze as visible/possible smoke-like material, not proof of
  burning or chemical identity.
- Use the unclear category when evidence is insufficient.
- Always set requires_human_review to true.
- Return only the requested structured fields. Do not return hidden reasoning,
  complaint text, government recipients, social posts, or tool calls.
""".strip()


_GEMINI_UNSUPPORTED_SCHEMA_KEYS = {
    "additionalProperties",
    "additional_properties",
}


def sanitize_gemini_schema(value: Any) -> Any:
    """Remove JSON Schema keywords unsupported by Gemini response schemas.

    The strict Pydantic model remains unchanged. This returns a new recursive
    structure so the source schema is never mutated before local validation.
    """

    if isinstance(value, dict):
        return {
            key: sanitize_gemini_schema(child)
            for key, child in value.items()
            if key not in _GEMINI_UNSUPPORTED_SCHEMA_KEYS
        }
    if isinstance(value, list):
        return [sanitize_gemini_schema(child) for child in value]
    return value


def build_gemini_output_schema() -> dict[str, Any]:
    """Build the Gemini-compatible schema from the strict output model."""

    schema = IncidentAnalysisResult.model_json_schema()
    sanitized_schema = sanitize_gemini_schema(schema)
    if not isinstance(sanitized_schema, dict):
        raise TypeError("IncidentAnalysisResult schema must be a JSON object")
    return sanitized_schema


def build_incident_analysis_agent(*, model_name: str, api_key: str) -> Agent:
    """Create exactly one configured ADK root agent without network activity."""

    client = genai.Client(api_key=api_key)
    model = Gemini(model=model_name, client=client)
    return Agent(
        name=INCIDENT_ANALYSIS_AGENT_NAME,
        model=model,
        instruction=INCIDENT_ANALYSIS_INSTRUCTION,
        output_schema=build_gemini_output_schema(),
    )
