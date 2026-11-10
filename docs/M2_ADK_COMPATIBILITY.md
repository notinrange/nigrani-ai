# M2.1 — Google ADK compatibility record

**Status:** verified for the M2.1 design milestone  
**Verified:** 2026-11-08  
**Scope:** package/API compatibility only; no model request was made and no AI endpoint was added.

## Environment

The checks were run in `backend/.venv`:

| Component | Verified value |
|---|---|
| Python | 3.14.4 |
| FastAPI | 0.162.2 |
| Pydantic | 2.14.3 |
| Supabase Python SDK | 2.34.1 |
| `google-adk` before M2.1 | Not installed |
| `google-adk` after M2.1 | 2.14.0 |
| `google-genai` before M2.1 | Not installed |
| `google-genai` after M2.1 | 2.34.0 |

The repository has `backend/requirements.txt` but no Python lock file. The two new Google packages are direct exact pins there. ADK 2.14.0 declares `google-genai>=2.30,<3`; pinning 2.34.0 keeps the resolved pair inside that range and avoids an incompatible future major version.

ADK also publishes Python-version constraints generated for its full optional test/documentation matrix. That file is intentionally not vendored into this MVP: it includes unrelated optional integrations and would force versions across the existing FastAPI/Supabase stack. The narrow project requirements use exact direct ADK/GenAI pins now; a deployment-specific full lock/constraints artifact should be generated later from this repository's actual requirements.

## Compatibility findings

- The official ADK Python quickstart requires Python 3.10 or later. Python 3.14.4 is therefore within the documented requirement, and the selected wheel installed successfully in this environment.
- The verified stable package pair is `google-adk==2.14.0` and `google-genai==2.34.0`.
- `google-adk` brings the ADK runtime, Runner, session implementations and the Google GenAI model adapter. No legacy `google-generativeai` package is needed.
- The existing `AI_PROVIDER=mock` setting remains unchanged. Installing the packages does not enable model calls.

## Imports verified locally

These imports and object constructions completed without a network request:

```python
from google.adk import Agent, Runner
from google.adk.sessions import BaseSessionService, InMemorySessionService
from google.genai import types
```

`Agent` is the current public alias for the ADK LLM agent implementation. The runtime signature includes `output_schema`, including a Pydantic model type. `Runner` requires a `BaseSessionService` implementation. `InMemorySessionService` is suitable for unit tests and local verification; a persistent implementation must be selected deliberately for a later production workflow.

The verified Runner shape is:

```python
runner = Runner(
    app_name="nigrani_ai",
    agent=agent,
    session_service=session_service,
)

async for event in runner.run_async(
    user_id="report-scoped-user",
    session_id="report-scoped-session",
    new_message=content,
):
    ...
```

When `auto_create_session` is not enabled, the application must create the session first through the session service with `app_name`, `user_id` and `session_id`. The report access token is not a model user identity and must not be put into the prompt or session state.

## Authentication configuration

ADK's Google AI Studio quickstart uses `GOOGLE_API_KEY`. For a future deliberate Gemini run, set this variable only in the backend process environment or `backend/.env`:

```text
GOOGLE_API_KEY=<backend-only secret>
```

Do not use a `VITE_` variable, do not expose the key to React, and do not print it. This milestone did not require a key, and no key was present in the verification environment. The current application still uses mock mode and does not read or validate this setting yet.

## Multimodal image input

M1 validation already restricts evidence to decoded JPEG, PNG and WebP bytes. The approved M2 handoff is to read those bytes through the backend's private Storage adapter and create an inline GenAI part:

```python
image_part = types.Part.from_bytes(
    data=validated_image_bytes,
    mime_type=validated_mime_type,
)
```

The image part is placed in a `types.Content` message with a text part containing only the resident description, locality and optional landmark. Do not pass a public Storage URL, object path, access token, contact details or exact GPS coordinates to the model. The application-level 8 MB and 20-million-pixel limits remain in force even though the provider supports additional image formats.

## Structured output decision

Use a recursively sanitized dictionary derived from the Pydantic
`IncidentAnalysisResult.model_json_schema()` as the ADK `output_schema`.
Google's response-schema API rejects `additionalProperties`/
`additional_properties`, so only those keys are removed before the dictionary
is handed to ADK. The source Pydantic model remains strict with
`extra="forbid"`; the provider validates the actual generated JSON with
`IncidentAnalysisResult.model_validate_json()` after ADK returns it. Keep this
agent tool-free for structured output: the ADK documentation warns that
`output_schema` has restrictions when tools are also used.

## Official references

- [ADK Python quickstart](https://adk.dev/get-started/python/)
- [ADK LLM agents](https://adk.dev/agents/llm-agents/)
- [ADK context and Runner usage](https://adk.dev/context/)
- [ADK Python repository](https://github.com/google/adk-python)
- [Google ADK package metadata](https://pypi.org/project/google-adk/)
- [Gemini image understanding](https://ai.google.dev/gemini-api/docs/image-understanding)
- [Gemini image input examples](https://ai.google.dev/gemini-api/docs/generate-content/image-understanding)

## Remaining compatibility blockers

- The owner-confirmed direct Gemini smoke test succeeded with structured
  Pydantic output. Keep `AI_PROVIDER=mock` as the application default and use
  `adk_gemini` only for deliberate bounded calls.
- M2.3's Supabase migration and authorized analysis endpoint still require an
  owner-environment verification against the real private bucket/database.
- Resident review UI and downstream complaint workflows remain later milestones.
