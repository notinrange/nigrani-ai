---
name: nigrani-backend
description: Build and maintain the Nigrani AI FastAPI backend, Supabase PostgreSQL/storage integration, Google ADK/Gemini analysis, deterministic routing, complaint/social drafts, security and tests.
---

# Nigrani AI Backend Engineering Skill

## 1. Read first

1. `AGENTS.md` and `TASK.md`.
2. Relevant `START_HERE.md` section.
3. `ARCHITECTURE.md`, `API_CONTRACT.md`.
4. `DATA_MODEL.md` before DB work.
5. `AI_BEHAVIOUR.md` before model work.
6. `ROUTING_AND_SUBMISSION.md` + `SECURITY_PRIVACY.md` before handoff/social work.

Inspect repository, Git diff, installed packages and environment names before editing. Never print secret values.

## 2. Stack

- Python 3.11+ unless current ADK requires another version; verify.
- FastAPI, Pydantic v2, `pydantic-settings`.
- Supabase Python SDK for Postgres Data API and Storage in the MVP. Keep adapter boundary so direct Postgres/SQLAlchemy can be added later if needed.
- SQL migration files under `supabase/migrations/`; owner executes via Supabase SQL Editor.
- Google ADK + Gemini through one root agent.
- pytest and provider/repository/storage mocks.

Do not add Alembic/SQLAlchemy unless implementation proves the Supabase SDK is unsuitable; avoid duplicate DB access patterns.

## 3. Architecture

Keep route handlers thin. Suggested modules:

```text
backend/app/
  api/             # FastAPI routers
  core/            # settings, auth, errors, logging
  schemas/          # Pydantic request/response models
  repositories/     # Supabase repository adapters
  storage/          # private evidence storage adapter
  providers/        # mock and ADK/Gemini analysis providers
  agents/           # ADK root agent only
  services/         # report, routing, complaint, social services
  main.py
```

Do not split into microservices.

## 4. Supabase rules

- Use Supabase project URL + new `SUPABASE_SECRET_KEY` (`sb_secret_...`) only on server. Legacy `service_role` may temporarily exist but is also server-only.
- Secret key bypasses RLS. Enable RLS on application tables and do not add permissive public policies. Backend must validate report access token and operator permissions on every operation.
- Frontend must not initialise Supabase client in MVP. All reads/writes go through FastAPI.
- Private bucket: `incident-evidence`. Never make it public.
- Upload through backend; use opaque random object key. Never use original file name in object path.
- No local persistent filesystem for cloud uploads. Render Free disk is ephemeral.
- Store object key, not public URL, in `reports`.

## 5. Report access

- Generate high-entropy access token with `secrets.token_urlsafe` or equivalent cryptographic generator.
- Return it once to client; persist only a strong hash (SHA-256/HMAC with server secret or Argon2/PBKDF2 as appropriate). Compare safely.
- Require token for report detail, analysis, draft and resident handoff endpoints.
- Do not create a public list-all endpoint.
- Operator actions must use a separate protected auth/session; do not reuse resident token.

## 6. Upload validation

- JPEG/PNG/WebP only.
- Default 8 MB max; configurable.
- Validate bytes/signature and decode image, dimension/pixel limit.
- Reject decompression bombs/corrupt images.
- Generate random UUID-based key under report UUID.
- Keep private, no public object URL.
- Avoid logging images, bytes, original names, PII or signed URLs.

## 7. AI provider and ADK

- Define `IncidentAnalysisProvider` interface and mock provider first.
- Default `AI_PROVIDER=mock`.
- Before using ADK imports/classes/runners, verify official current docs and installed package version. Never hallucinate an API.
- One root ADK agent only; Gemini model configurable.
- Strict Pydantic output schema from `AI_BEHAVIOUR.md`.
- One bounded retry for transient errors; explicit timeout.
- Cache one analysis by report/evidence version; no repeated calls on UI refresh.
- Never return chain-of-thought; concise observations/uncertainties only.
- Never assert cause, identity, AQI, health impact or legal guilt.

## 8. Routing and private complaint

- Backend deterministic allowlist selects route. Model output is suggestion only.
- Never accept arbitrary email/URL from model or user as official destination.
- Verified recipient/channel config only; if missing, return `NEEDS_MANUAL_REVIEW`.
- Gmail compose URL is handoff, not send. No SMTP or Gmail OAuth in MVP.
- User manually attaches image and clicks Send.
- Portal handoff opens official URL and provides copy text; no OTP/CAPTCHA automation.
- Store `COMPOSE_OPENED` / `PORTAL_OPENED`, never silently set submitted.

## 9. Social post generation

- Require separate explicit `consent_public_sharing_at`; no inferred/combined consent.
- Generate draft only. No X API or Meta Graph API calls.
- Remove contact name/email/phone, exact coordinates/address and identifying third-party details.
- Avoid allegations and causal certainty. Include broad locality only.
- Public photo may reveal faces/plates/address; if not safely redacted, do not include it.
- Human operator auth required for mark-published endpoint; record post URL only after manual verification.
- Social post != government complaint acknowledgement.

## 10. Tests

Use mocks for Supabase, Storage and AI provider. Test access tokens, RLS assumptions, upload validation, schema validation, route allowlist, PII stripping, separate consent, manual state transitions and no auto-submit/no auto-post.

## 11. Finish every task

Report task ID, changed files, endpoints/schemas/migrations, commands/tests, exact results and blockers. Update `TASK.md`; do not mark unverified owner actions complete.
