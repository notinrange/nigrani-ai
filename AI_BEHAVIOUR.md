# AI Behaviour and Guardrails

## Purpose

Use one ADK root agent backed by a configurable Gemini model to assist with visible image/text analysis and factual complaint drafting. ADK is the orchestration framework; Gemini is the model. Do not add a multi-agent swarm.

## M2.2 implemented model boundary

The first AI milestone uses exactly one root agent, `IncidentAnalysisAgent`. It receives a validated incident photograph, the resident description, locality and optional landmark. It does not receive the access token, contact information, private Storage path, signed URL or exact GPS coordinates.

The backend now implements this as the strict `IncidentAnalysisResult` Pydantic model with only these output fields:

- `incident_category`: one of `garbage_accumulation`, `suspected_open_waste_burning`, `visible_smoke_or_haze`, `sewage_or_stagnant_water`, `construction_dust_or_debris`, `other`, `unclear`.
- `factual_summary`: short, cautious description of the visible submission.
- `visual_observations`: concise visible observations only.
- `visible_evidence`: concrete evidence supporting those observations.
- `uncertainties`: limitations, ambiguity and missing evidence.
- `confidence_level`: one of `low`, `medium`, `high` or `unknown`; never a numeric probability.
- `requires_human_review`: boolean that must be `true`; model validation rejects `false`.

`suggested_route`, government recipients, complaint text and resident questions are not part of this agent output. Routing and later drafting remain deterministic backend workflows after human review.

## Hard restrictions

- A photograph cannot prove AQI, PM2.5, methane, chemical composition, health impact, source/causation or legal violation.
- Do not identify people or infer identity, sensitive traits or intent.
- Never say a particular landfill caused a neighbourhood AQI reading without corroborating scientific evidence.
- Do not infer exact location from image; use resident-entered location/GPS only.
- Treat visible smoke as “possible smoke-like plume” unless human verifies.
- Do not generate accusations against named people/businesses.
- If unclear, output `unclear` and ask for human review.
- Do not include contact info or sensitive details in model prompts unless indispensable and consented.
- Do not return chain-of-thought; provide concise observations and uncertainty only.

## Workflow

1. Backend supplies only the validated image bytes and resident-entered context after consent.
2. The one agent returns a schema-bound object.
3. Pydantic validation rejects unknown categories and fields.
4. Backend stores only the validated assessment and safe metadata.
5. Resident sees the assessment and can correct it before complaint generation.
6. Complaint/social drafts use resident-reviewed data, not raw model speculation.

M2.2 implements the schema, provider abstraction, deterministic mock provider and one ADK/Gemini `IncidentAnalysisAgent`. M2.3 adds the authorized `POST /api/v1/reports/{report_id}/analysis` endpoint and persists only the validated result plus safe version metadata. Normal tests remain mock-only.

For Gemini structured output, ADK receives a recursively sanitized dictionary
derived from `IncidentAnalysisResult.model_json_schema()`. The sanitizer removes
only `additionalProperties` and `additional_properties`, which are rejected by
the Gemini response-schema API. The original model remains `extra="forbid"`,
and every returned JSON response is validated again with
`IncidentAnalysisResult.model_validate_json()` before it can be used.

## Provider modes

- `AI_PROVIDER=mock` remains the default. It validates the image and returns an explicit `unclear`/`unknown` result without network access.
- `AI_PROVIDER=adk_gemini` is an explicit backend-only opt-in. It requires `GOOGLE_API_KEY`, uses model `gemini-3.5-flash-lite` by default, applies a bounded timeout and returns a safe provider error on failure.
- Neither provider may fabricate an assessment when the image is invalid, the provider fails, the response is malformed or execution times out.

## M2.3 analysis execution and persistence

- The endpoint authorizes the report through the existing constant-time access-token and expiry service before reading private evidence.
- Stored `consent_ai_processing_at` is required. Contact fields, access tokens, token hashes, signed URLs and exact coordinates are not sent to the provider.
- The backend downloads the opaque object path through the private Storage adapter and revalidates signature, MIME type, byte size, decodeability and pixel limits before analysis.
- One unique database claim exists per report. A completed claim is returned on repeat requests without another provider call. Same-process concurrent requests are serialized; another process seeing `PROCESSING` receives a safe in-progress response.
- Provider failures release the claim as retryable `FAILED` without storing fabricated output. A later request may retry.
- Persisted output is the strict `IncidentAnalysisResult` plus provider, model, prompt-version, schema-version and completion timestamp. Raw prompts, image bytes, contacts and third-party responses are not persisted.
- Every assessment remains human-reviewable. `requires_human_review` must remain `true`.

## Cost controls

- `AI_PROVIDER=mock` by default.
- No repeated automatic model calls on page refresh.
- Cache one analysis per report/version; re-run only after resident updates evidence or explicitly asks.
- One bounded retry on transient timeout/server error; no infinite retry loop.
- Keep images compressed and under configured size.
- Do not call web search/grounding for the basic image-analysis workflow.
- Track per-request model, latency, token usage if available, but not raw prompts or PII.

## Jev/TypeSafe

Do not assume it is an LLM/classifier. Wait for official documentation and a sample request/response. It is not required for MVP.
