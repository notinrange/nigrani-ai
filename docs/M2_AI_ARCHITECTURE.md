# M2 — AI environmental intelligence architecture

**Status:** one-agent provider, authorized analysis endpoint and persistence implementation verified with mock tests; live Supabase endpoint verification remains pending.  
**Agent:** `IncidentAnalysisAgent`

## Boundary

Nigrani AI will use one ADK root agent backed by Gemini behind the existing backend provider boundary. The frontend, Supabase and report access-token flows do not call ADK or Gemini directly.

The future analysis flow is:

```text
authorized backend report
  -> read bytes from private incident-evidence storage
  -> construct one multimodal ADK user message
  -> run IncidentAnalysisAgent with a report-scoped session
  -> validate the schema-bound result
  -> require resident/human confirmation before downstream drafting
```

M2.2 adds the schema, provider boundary and one ADK agent. M2.3 adds
`POST /api/v1/reports/{report_id}/analysis`, private evidence retrieval,
strict result persistence and completed-result replay. It does not add
complaint generation or frontend AI screens.

## Agent input

The agent receives only:

- The already validated incident photograph as bytes and its validated MIME type.
- The resident's description.
- The resident-entered locality.
- The optional landmark.

The backend must not send contact information, the raw report access token, the token hash, private Storage paths, signed URLs or exact GPS coordinates to the model. The photograph is supplied inline using `google.genai.types.Part.from_bytes`; it is never made public for AI access.

## Proposed output contract

The backend implements this as a strict Pydantic model. Unknown fields and unsupported category values fail validation.

| Field | Meaning |
|---|---|
| `incident_category` | One of the controlled categories below |
| `factual_summary` | Short, cautious description of the submitted evidence |
| `visual_observations` | Concrete visible observations only |
| `visible_evidence` | Specific visual evidence supporting the observations |
| `uncertainties` | Missing, ambiguous or non-verifiable information |
| `confidence_level` | One of `low`, `medium`, `high` or `unknown`; never a probability claim |
| `requires_human_review` | Always true until the human-confirmation workflow is implemented and completed |

Allowed `incident_category` values:

- `garbage_accumulation`
- `suspected_open_waste_burning`
- `visible_smoke_or_haze`
- `sewage_or_stagnant_water`
- `construction_dust_or_debris`
- `other`
- `unclear`

The result is an assessment of visible evidence, not a verified finding. `suggested_route`, government recipients and complaint text are intentionally outside this agent's output.

## Safety and prompt policy

The agent instruction and post-validation rules must enforce:

- Never infer AQI, PM2.5, chemical composition, toxicity or health harm from a photograph.
- Never state a specific pollution source, culprit or legal violation unless independently verified; the image-analysis agent must not make those claims.
- Describe smoke or haze as visible/possible smoke-like material when appropriate, not as proof of burning or a chemical identity.
- Do not identify people, faces, number plates, sensitive traits or intent.
- Do not infer exact location from the image. Use resident-entered location only for later workflow steps.
- State uncertainty when the evidence is ambiguous and retain `requires_human_review=true`.
- Do not generate or send a government complaint, email, social post or portal submission.
- Do not return chain-of-thought or hidden reasoning; return only the schema fields.

## Approved ADK construction pattern

This is the verified construction pattern used by the M2.2 provider:

```python
from google.adk import Agent, Runner
from google.adk.sessions import InMemorySessionService
from google.genai import types
from app.agents.incident_analysis import build_gemini_output_schema

agent = Agent(
    name="incident_analysis_agent",
    model=model_name_from_backend_settings,
    instruction=approved_safety_instruction,
    output_schema=build_gemini_output_schema(),
)

session_service = InMemorySessionService()  # test/local baseline
runner = Runner(
    app_name="nigrani_ai",
    agent=agent,
    session_service=session_service,
)

content = types.Content(
    role="user",
    parts=[
        types.Part.from_bytes(data=image_bytes, mime_type=image_mime),
        types.Part.from_text(text=resident_context),
    ],
)

async for event in runner.run_async(
    user_id=report_scoped_user_id,
    session_id=report_scoped_session_id,
    new_message=content,
):
    handle_event_without_logging_image_or_prompt(event)

# The provider extracts the final generated JSON and validates it with
# IncidentAnalysisResult.model_validate_json(); the dictionary above is only
# the Gemini-compatible generation constraint.
```

The final event extraction and Pydantic validation belong in the provider service. It must not treat the presence of an intermediate event as a successful analysis. A later milestone must choose how sessions are created, expire them, and ensure they contain no raw token or unnecessary PII.

## Provider and rollout rules

- Keep `AI_PROVIDER=mock` as the default for local development and automated tests.
- Use the single `AnalysisProvider` boundary with `MockAnalysisProvider` as the default and `GeminiADKProvider` as the explicit opt-in.
- Use a bounded timeout and one bounded retry for transient provider failures; never retry indefinitely or on validation failures.
- Store only the validated assessment and safe metadata. Do not store raw prompts, image bytes in logs, chain-of-thought or access tokens.
- Require human confirmation before analysis is used for complaint drafting or any later handoff.
- Keep complaint routing deterministic in backend rules, not model-generated recipients.

## M2.3 persistence boundary

The analysis endpoint reuses the existing report authorization service and
requires stored AI consent. It creates one database claim per report before
calling the provider, so a completed assessment is replayed and a concurrent
request cannot start a second provider call. A failed claim is marked retryable
without storing a fabricated result. The persisted canonical result is the
strict `IncidentAnalysisResult` JSON plus provider, model, prompt-version,
schema-version and completion timestamp. Raw prompts, tokens, contact fields,
storage paths and image bytes are never persisted.

## Explicitly out of scope

No complaint generation, government integration, Jev integration, social
publishing, email sending or frontend AI client is part of M2.3. Live Gemini
and live Supabase endpoint checks remain explicit manual operations.
