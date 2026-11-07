# AI Behaviour and Guardrails

## Purpose

Use one ADK root agent backed by a configurable Gemini model to assist with visible image/text analysis and factual complaint drafting. ADK is the orchestration framework; Gemini is the model. Do not add a multi-agent swarm.

## Model output schema

Strict Pydantic model fields:
- `incident_type`: fixed enum: `OPEN_WASTE_BURNING_SUSPECTED`, `VISIBLE_SMOKE_UNCLEAR_SOURCE`, `GARBAGE_ACCUMULATION`, `OVERFLOWING_BIN`, `OTHER_WASTE_INCIDENT`, `UNCERTAIN`.
- `observations`: list of concise visible facts only.
- `uncertainties`: list of limitations/missing evidence.
- `confidence_band`: `LOW`, `MEDIUM`, `HIGH`, `UNKNOWN`.
- `suggested_route`: enum-like suggestion only; backend validates.
- `requires_human_review`: boolean.
- `resident_questions`: optional clarifying questions.

No numeric confidence percentage unless it is a calibrated and documented metric (not expected in MVP).

## Hard restrictions

- A photograph cannot prove AQI, PM2.5, methane, chemical composition, health impact, source/causation or legal violation.
- Do not identify people or infer identity, sensitive traits or intent.
- Never say a particular landfill caused a neighbourhood AQI reading without corroborating scientific evidence.
- Do not infer exact location from image; use resident-entered location/GPS only.
- Treat visible smoke as “possible smoke-like plume” unless human verifies.
- Do not generate accusations against named people/businesses.
- If unclear, output `UNCERTAIN` and ask for human review.
- Do not include contact info or sensitive details in model prompts unless indispensable and consented.
- Do not return chain-of-thought; provide concise observations and uncertainty only.

## Workflow

1. Backend supplies only image bytes and resident observation after consent.
2. Agent returns schema-bound object.
3. Pydantic validation rejects unknown categories/fields.
4. Backend normalises and saves output.
5. Resident sees assessment and can correct it before complaint generation.
6. Complaint/social draft uses resident-reviewed data, not raw model speculation.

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
