# Nigrani AI — Living Task Board / Context Handoff

**Last updated:** 2026-11-08
**Pack version:** v2 — Supabase + social draft + free deployment plan
**Project state:** documentation complete; application code must be inspected before claiming any implementation.
**Target:** Buildathon submission by 2026-11-13 23:59 IST.
**Owners:** Codex = backend/Supabase/AI/integration; Antigravity = frontend/UI. Work sequentially or on separate branches; do not have both agents edit the same files concurrently.

## 0. Context recovery (always)

1. Read `AGENTS.md` and `TASK.md`.
2. Inspect Git status/tree and verify actual code.
3. Read the relevant skill and only supporting docs for the next task.
4. Continue first verified unchecked task.
5. Run tests and update this file with changed files, commands, results, blockers and next task.

Resume prompt:

```text
Read AGENTS.md and TASK.md first. Inspect the actual repository and Git diff. Read the relevant skill and only supporting docs for the next incomplete task. Implement one task ID only. Do not invent provider APIs or government integrations. Run relevant tests and update TASK.md with evidence and the exact next task.
```

## 1. Locked product decisions

- [x] Product: Nigrani AI, independent environmental/civic incident reporting assistant.
- [x] First target: Delhi neighbourhoods; pilot can focus on Bhalswa/nearby but do not assume location from an image.
- [x] Incidents: suspected open waste burning/smoke, garbage accumulation, overflowing bins, other waste incidents.
- [x] Frontend: React + TS + Vite.
- [x] Backend: FastAPI + Pydantic.
- [x] Data: Supabase PostgreSQL + private Supabase Storage.
- [x] AI: one Google ADK root agent + Gemini; mock default.
- [x] Jev/TypeSafe optional and disabled until exact documentation supplied.
- [x] Email: prefilled Gmail compose; user manually sends; photo attached manually.
- [x] MCD/CM Jan Sunwai: guided portal handoff; user manually completes OTP/CAPTCHA/submission.
- [x] Social: separate consent, draft-only, human manually posts from Nigrani AI's own X/Facebook accounts.
- [x] No government API, no auto-email, no auto-post, no portal automation.
- [x] Deployment plan: Cloudflare Pages + Render Free + Supabase Free. Cloud Run optional after owner approval.

## 2. Owner setup tasks (Rahul)

- [ ] U0.1 Create private GitHub repo and copy this pack to repository root.
- [ ] U0.2 Create Supabase Free project in Mumbai `ap-south-1`.
- [ ] U0.3 Save Supabase Project URL and `sb_secret_...` key in a password manager/local `.env`; never paste into chat.
- [ ] U0.4 Run `supabase/migrations/0001_init.sql` in Supabase SQL Editor after Codex creates it.
- [ ] U0.5 Create private Storage bucket `incident-evidence` (JPEG/PNG/WebP, app cap 8 MB).
- [ ] U0.6 Confirm Gemini API key and check AI Studio usage/billing. Use mock mode first.
- [ ] U0.7 Provide official TypeSafe/Jev docs only if wanting to revisit integration; do not share key.
- [ ] U0.8 Optional: create Nigrani AI X and Facebook brand accounts with 2FA; share public profile URLs only.

## 3. Implementation milestones

### M0 — Foundation
- [x] M0.1 Codex: inspect repo and create backend FastAPI skeleton.
- [x] M0.2 Codex: typed settings, health/readiness endpoint, error envelope.
- [x] M0.3 Codex: Supabase client adapter + config; keep secret key backend-only.
- [x] M0.4 Codex: SQL migration `supabase/migrations/0001_init.sql`, RLS closed, indexes and private bucket setup/instructions.
- [x] M0.5 Antigravity: React/Vite shell, routing, mobile-first global layout.
- [ ] M0.6 Both: verify local backend/frontend start; update API contract.

Acceptance: frontend runs, backend health responds, Supabase migration applied and verified; no secret committed.

### M1 — Report intake and private evidence
- [x] M1.1 Codex: report create endpoint, multipart schemas, coordinate/consent validation, and secure JPEG/PNG/WebP signature, size, decode and pixel-limit validation. Persistence intentionally deferred to M1.2.
- [x] M1.2 Codex: private Supabase Storage upload; metadata persistence; random key. Implemented with rollback cleanup after database failure; live bucket verification remains an owner setup check.
- [x] M1.3 Codex: generate one-time report access token, store strong hash only. Raw token is returned only in the creation response and is never included in the database record.
- [x] M1.4 Antigravity: mobile report form, image preview, description, locality, optional pin and consent.
- [x] M1.5 Antigravity: connect report form to API and success/error states.
- [x] M1.6 Codex: get-own-report endpoint requiring report access token; no public global list. Implemented `GET /api/v1/reports/{report_id}` with header-only token verification, expiry checks, safe response fields, short-lived private evidence URLs, event timeline, generic unauthorized errors and process-local failed-attempt throttling.
- [x] M1.7 Codex: idempotent report creation using optional validated `Idempotency-Key`; database uniqueness, same-payload replay without token replay, same-key conflict handling, concurrent request safety, and failed-attempt recovery.
- [x] M1.8 Codex: reference-based report lookup at `GET /api/v1/reports/lookup/{reference}`, reusing M1.6 authorization, expiry, throttling and safe response logic.

Acceptance: safe demo photo uploaded; metadata stored; no public evidence URL; only token holder reads report.

### M2 — Gemini + ADK analysis
- [x] M2.1 Codex: verify current ADK Python APIs against official docs and installed version. `google-adk==2.14.0` and `google-genai==2.34.0` installed and import-verified on Python 3.14.4.
- [x] M2.2 Codex: strict `IncidentAnalysisResult` schema, `AnalysisProvider` abstraction, deterministic mock provider and one ADK/Gemini `IncidentAnalysisAgent`; no HTTP endpoint or persistence. The ADK output schema is a recursively sanitized dictionary while local Pydantic validation remains strict. Verified with the full backend suite.
- [x] M2.2 verification gate Owner/Codex: owner-confirmed real Gemini smoke test succeeded with structured Pydantic output; normal tests remain mock-only.
- [x] M2.3 Codex: authorized analysis HTTP API and persistence, including stored-consent checks, private evidence revalidation, strict result validation, bounded provider failure handling, completed-result replay and concurrent-call protection. Full backend suite verified; owner migration/live endpoint verification remains pending.
- [ ] M2.4 Antigravity: frontend AI review UI with uncertainty, correction and human confirmation.

Acceptance: schema-valid result; user can correct; no causal/health/legal claims; tests use mocks.

### M3 — Complaint, routing and handoff
- [ ] M3.1 Codex: deterministic route rules with verified recipients from environment/config.
- [ ] M3.2 Codex: complaint draft service from resident-reviewed data.
- [ ] M3.3 Antigravity: complaint preview/edit screen and destination selection.
- [ ] M3.4 Codex: Gmail compose URL + `mailto` fallback; no SMTP or Gmail OAuth.
- [ ] M3.5 Codex: guided MCD/CM portal handoff; no automation.
- [ ] M3.6 Both: truthful statuses; compose/portal opened != sent/submitted.

Acceptance: resident reviews and manually sends/submits; image attachment instructions shown.

### M4 — Social reporting draft
- [ ] M4.1 Codex: social draft service for X and Facebook; no publishing API.
- [ ] M4.2 Codex: require separate public-sharing consent and enforce privacy filters.
- [ ] M4.3 Antigravity: exact social post preview, consent checkbox unchecked by default, copy/download actions.
- [ ] M4.4 Owner: manually publish from Nigrani AI account outside the app; no in-app publish endpoint in MVP.
- [ ] M4.5 Owner: verify CPCB official handles and Nigrani AI accounts before manually posting.

Acceptance: no public post without explicit consent and operator approval; no resident PII or exact coordinates.

### M5 — Dashboard, tests and packaging
- [x] M5.1 Antigravity: report detail/timeline lookup via GET /api/v1/reports/lookup/{reference}; dashboard never exposes other residents' reports.
- [ ] M5.2 Codex: backend tests for auth token, upload, routing, consent and statuses.
- [ ] M5.3 Both: E2E run with mock mode; inspect mobile/desktop and error states.
- [ ] M5.4 Owner: use non-sensitive demo photo/data; capture screenshots.
- [ ] M5.5 Owner/Codex: update README and demo walkthrough.

Acceptance: full local demo from upload to complaint and social draft; no fake outcomes.

### M6 — Deployment (only after local demo works)
- [ ] M6.1 Owner: deploy frontend to Cloudflare Pages.
- [ ] M6.2 Owner/Codex: deploy backend to Render Free (or Cloud Run only with approved billing).
- [ ] M6.3 Owner: add hosted secrets and exact CORS origin.
- [ ] M6.4 Both: test deployed health, upload, private image access and handoff.
- [ ] M6.5 Owner: verify usage dashboards and spend limits.

Acceptance: demo URLs work; no secret in frontend; no persistent Render disk assumptions.

## 4. Explicitly postponed

- [ ] Gmail OAuth / save directly to user's Gmail Drafts.
- [ ] Nigrani AI SMTP/email sending from own domain.
- [ ] CPCB/MCD/CM Jan Sunwai official API integration.
- [ ] X API and Meta Graph API auto publishing.
- [ ] Jev/TypeSafe integration until exact API docs are reviewed.
- [ ] User accounts, social login, WhatsApp, IoT, AQI predictions, maps/heatmaps, RAG/vector DB, Redis/Kafka, payments.
- [ ] Public open registration until rate-limiting/Turnstile, operator auth, privacy/retention policy and deletion process are implemented.

## 5. Current blockers

| Item | State | Required next action |
|---|---|---|
| Supabase project | Owner-confirmed ready; backend readiness is healthy | Keep secret server-side and recheck before deployment |
| Supabase migration | `0001_init.sql` and `0002_report_idempotency.sql` are owner-confirmed; M2.3 migration `0003_incident_analysis_m23.sql` is not yet owner-confirmed | Run `0003_incident_analysis_m23.sql` in Supabase SQL Editor and verify the new analysis columns/constraints |
| Gemini API | M2.1 compatibility, M2.2 implementation, schema compatibility fix and owner-confirmed real smoke test are complete | Keep mock mode by default; enable Gemini only for deliberate bounded calls |
| Jev/TypeSafe | API unclear | Obtain official docs; not required |
| CPCB recipient/handles | Must re-verify before use | Store verified values in config, not code |
| Social accounts | Optional owner action | Create own brand accounts with 2FA |
| Deployment | Not started | After local E2E passes |

M1.6 note: live Supabase retrieval, signed URL generation and private-bucket behavior remain owner-environment verification items; automated tests use mocked repository/storage adapters.

M1.7 note: migration `supabase/migrations/0002_report_idempotency.sql` must be run by the owner after `0001_init.sql`; live migration execution was not performed by automated tests.

M2.3 note: migration `supabase/migrations/0003_incident_analysis_m23.sql` must
be run by the owner after the M0/M1 migrations. Automated tests use mocked
repositories/storage and do not claim that the migration or live endpoint ran.

## 6. Session handoff log

Append after every work session:

```text
Date/time: 2026-11-08T10:50:00+05:30
Agent/tool: Antigravity
Task ID: M1.5
Files changed:
  - frontend/vite.config.ts
  - frontend/src/services/api.ts
  - frontend/src/components/report/ReportForm.tsx
  - frontend/src/tests/ReportForm.test.tsx
  - TASK.md
Implementation summary:
  - Removed all simulated submission success logic from frontend/src/services/api.ts.
  - Configured Vite development proxy to seamlessly route /api to FastAPI backend (http://127.0.0.1:8000).
  - Integrated report form with real POST /api/v1/reports endpoint using FormData (image, description, locality, optional landmark, paired coordinates, contact details, and mandatory consent_ai_processing=true).
  - Display report reference strictly upon genuine HTTP 2xx response; network and server errors (e.g., HTTP 501 / 422) display backend error envelopes and never show RECEIVED.
  - Guarded against duplicate submissions in ReportForm during in-flight network requests.
  - Stored access token securely in sessionStorage only; never placed in URL.
  - Added unit and integration tests verifying actual FormData submission, error envelope display, network failure handling, and duplicate submit guards.
Commands run:
  - npm run typecheck
  - npm test
  - npm run build
Tests/build results:
  - Typecheck: 0 errors
  - Vitest test suite: 3 test files, 10 tests passed (100%)
  - Production build: built successfully in dist/ (index.html, CSS 29.13 kB, JS 216.10 kB)
Verified behavior:
  - Multipart FormData submission to /api/v1/reports
  - Real backend error handling and safe message extraction
  - No mock/fake RECEIVED states on error or failure
  - Duplicate submission blocking
Blockers/assumptions:
  - Backend M1.1 returns 501 REPORT_PERSISTENCE_NOT_IMPLEMENTED by design until Codex completes M1.2/M1.3 storage and token hash persistence.
TASK.md updated: yes
Next exact task: M1.2 (Codex private Supabase Storage upload & metadata persistence) or M0.6 (verify local backend/frontend start together)
```

Date/time: 2026-11-08T06:10:49Z
Agent/tool: Codex
Task ID: M1.6
Files changed:
  - API_CONTRACT.md
  - backend/.env.example
  - backend/app/api/deps.py
  - backend/app/api/routes/reports.py
  - backend/app/core/errors.py
  - backend/app/core/settings.py
  - backend/app/core/throttle.py
  - backend/app/main.py
  - backend/app/repositories/reports.py
  - backend/app/schemas/report.py
  - backend/app/services/report_access.py
  - backend/app/storage/evidence.py
  - backend/tests/test_report_access.py
  - TASK.md
  - TEST_REPORT.md
Implementation summary:
  - Added `GET /api/v1/reports/{report_id}` with `X-Report-Access-Token` header-only authorization.
  - Verifies the stored token hash with constant-time comparison and derives expiry from the existing report timestamp plus configured TTL; no migration was required.
  - Returns safe report metadata, coordinates, status, short-lived signed evidence URL metadata and safe report events without storage paths, token hashes or contacts.
  - Added generic unauthorized handling for missing, invalid, expired, malformed and unknown report references, plus process-local failed-access throttling.
  - Added Supabase repository reads and private Storage signed URL generation using the official SDK adapter.
Commands run:
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
  - `git diff --check`
Tests/build results:
  - Backend pytest: 42 passed in 7.70s.
  - Diff whitespace check: passed.
  - M1.6 focused tests cover authorization, expiry, throttling, private evidence access, header-only transport and response leakage.
Blockers/assumptions:
  - Live Supabase report retrieval and signed URL generation were not executed in this environment; mocked adapters were used for unit tests.
  - Failed-access throttling is process-local and must be replaced or supplemented with shared infrastructure before multi-instance public deployment.
  - Frontend dashboard wiring is intentionally outside M1.6.
TASK.md updated: yes
Next exact task: M2.1 (verify current ADK Python APIs against official docs and installed version), after owner confirms live private retrieval.

Date/time: 2026-11-08T06:21:17Z
Agent/tool: Codex
Task ID: M1.7
Files changed:
  - API_CONTRACT.md
  - DATA_MODEL.md
  - TASK.md
  - TEST_REPORT.md
  - backend/app/api/routes/reports.py
  - backend/app/core/errors.py
  - backend/app/core/idempotency.py
  - backend/app/main.py
  - backend/app/repositories/reports.py
  - backend/app/schemas/report.py
  - backend/app/services/report_persistence.py
  - backend/tests/test_idempotency.py
  - backend/tests/test_supabase.py
  - supabase/migrations/0002_report_idempotency.sql
Implementation summary:
  - Added optional validated `Idempotency-Key` header support to report creation.
  - Stores only SHA-256 idempotency-key and payload fingerprints; the payload hash covers validated fields and exact image bytes.
  - Added database uniqueness migration and race handling for concurrent inserts.
  - Same-key/same-payload retries replay safe report metadata with `access_token: null`; same-key/different-payload requests return 409.
  - Preserved one-time raw access-token behavior and cleanup of losing/failed uploads.
Commands run:
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
  - `AI_PROVIDER=mock .venv/bin/python -c 'from app.main import app; openapi = app.openapi(); print(openapi["paths"]["/api/v1/reports"]["post"].get("parameters"))'` (OpenAPI/import verification)
  - `git diff --check`
Tests/build results:
  - Backend pytest: 52 passed.
  - OpenAPI confirms `Idempotency-Key` is a POST header.
  - Diff whitespace check passed.
Blockers/assumptions:
  - `0002_report_idempotency.sql` still requires owner execution in Supabase.
  - The header is optional for backward compatibility; requests without it do not receive idempotency guarantees.
  - Live concurrent behavior against Supabase was not run; database uniqueness plus mocked race tests verify the design.
TASK.md updated: yes
Next exact task: M2.1 (verify current ADK Python APIs against official docs and installed version).

Date/time: 2026-11-08T06:32:42Z
Agent/tool: Codex
Task ID: M1.8
Files changed:
  - API_CONTRACT.md
  - TASK.md
  - TEST_REPORT.md
  - backend/app/api/routes/reports.py
  - backend/app/repositories/reports.py
  - backend/app/services/report_access.py
  - backend/tests/test_report_access.py
Implementation summary:
  - Added `GET /api/v1/reports/lookup/{reference}` with the existing `X-Report-Access-Token` header.
  - Added reference validation and repository lookup while keeping the UUID endpoint unchanged.
  - Shared token verification, expiry checks, throttling, signed evidence and safe response assembly between both endpoints.
Commands run:
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
  - `git diff --check`
Tests/build results:
  - Backend pytest: 58 passed in 8.00s.
  - Reference lookup tests cover valid access, invalid reference, wrong token, expiry and unauthorized report access.
  - Application import and route/OpenAPI verification passed.
Blockers/assumptions:
  - Live Supabase reference lookup remains an owner-environment verification item.
TASK.md updated: yes
Next exact task: M2.1 (verify current ADK Python APIs against official docs and installed version).

Date/time: 2026-11-08T04:41:49Z
Agent/tool: Codex
Task ID: M1.1
Files changed:
  - backend/requirements.txt
  - backend/app/api/deps.py
  - backend/app/api/routes/reports.py
  - backend/app/core/errors.py
  - backend/app/main.py
  - backend/app/schemas/report.py
  - backend/app/services/__init__.py
  - backend/app/services/image_validation.py
  - backend/tests/test_health.py
  - backend/tests/test_report_validation.py
  - TASK.md
Implementation summary:
  Added validation-only POST /api/v1/reports multipart handling. The request validates description, locality, optional landmark/contact fields, paired/ranged coordinates, and required true AI-processing consent. Image bytes are limited to 8 MB, checked against JPEG/PNG/WebP signatures, decoded with Pillow, verified for corruption, and limited to 20 million pixels. Valid requests stop with REPORT_PERSISTENCE_NOT_IMPLEMENTED; no metadata, image, URL or Supabase write is performed before M1.2.
Commands run:
  - backend/.venv/bin/python -m pip install -r requirements.txt
  - AI_PROVIDER=mock backend/.venv/bin/python -m pytest -q
Tests/build results:
  - Full backend pytest: 24 passed in 10.95s
  - Added M1.1 valid-image and failure-path coverage.
Verified behavior:
  - Multipart OpenAPI request body is declared as multipart/form-data.
  - JPEG, PNG and WebP decode successfully.
  - Invalid signatures, GIF, oversized bytes, corrupt images, oversized dimensions, invalid coordinates and missing/false consent are rejected.
  - Owner confirmed FastAPI startup, Supabase readiness and initial migration execution.
Blockers/assumptions:
  - Report persistence, private Storage upload, opaque object keys and report response tokens remain intentionally unimplemented until M1.2.
TASK.md updated: yes
Next exact task: M1.2 — private Supabase Storage upload and report metadata persistence.
```

Date/time: 2026-11-08T05:45:44Z
Agent/tool: Codex
Task ID: M1.2, M1.3
Files changed:
  - backend/app/api/routes/reports.py
  - backend/app/core/errors.py
  - backend/app/core/tokens.py
  - backend/app/main.py
  - backend/app/repositories/__init__.py
  - backend/app/repositories/reports.py
  - backend/app/schemas/report.py
  - backend/app/services/report_persistence.py
  - backend/app/storage/__init__.py
  - backend/app/storage/evidence.py
  - backend/tests/test_report_validation.py
  - backend/tests/test_supabase.py
  - TASK.md
Implementation summary:
  - Replaced validation-only report creation with a 201 response after private evidence upload and database insertion both succeed.
  - Generates a UUID report ID, `NG-YYYY-XXXXXX` reference, UUID-scoped random storage path, and high-entropy access token.
  - Stores only the SHA-256 token hash and opaque storage key in `reports`; no public URL is generated.
  - Uploads with Supabase Storage `upsert=false` and attempts object deletion if metadata insertion fails.
  - Maps storage failures, persistence failures and unique conflicts to safe error envelopes without SDK details, tokens, PII or secrets.
  - Existing `0001_init.sql` already contains all required columns and constraints; no new migration was needed.
  - Added POST to the existing CORS allowlist so the connected frontend can submit cross-origin in configured environments.
Commands run:
  - `backend/.venv/bin/python -m pytest -q`
  - `AI_PROVIDER=mock backend/.venv/bin/python -c "from app.main import app; print(app.openapi()['paths'].keys())"`
  - `AI_PROVIDER=mock timeout 5 backend/.venv/bin/uvicorn app.main:app --port 8003`
  - `git diff --check`
Tests/build results:
  - Full backend pytest: 31 passed in 7.13s.
  - Startup process remained running for the five-second timeout and exited only when the verification timeout elapsed.
  - OpenAPI import verification includes `/api/v1/reports`.
  - Diff whitespace check passed.
Verified behavior:
  - Successful mocked storage upload plus database insert returns `RECEIVED`, reference, one-time token and database timestamp.
  - Storage failure prevents database insertion.
  - Database failure and duplicate conflict attempt storage cleanup and never return `RECEIVED`.
  - Token hash verification succeeds only for the issued token; raw token is absent from the persistence record.
  - Storage upload uses the private bucket adapter and disables overwrite.
Blockers/assumptions:
  - Live Supabase Storage upload and a real demo insert were not run during automated tests; the owner must confirm the private `incident-evidence` bucket exists after the already-applied migration.
  - The current API contract has no idempotency-key field, so identical client retries are not deduplicated; unique references, UUID-scoped object paths and `upsert=false` prevent accidental overwrite/collision.
TASK.md updated: yes
Next exact task: M1.6 — get-own-report endpoint requiring `X-Report-Access-Token`; no public global list.
```

Date/time: 2026-11-08T05:53:12Z
Agent/tool: Codex
Task ID: QA audit
Files changed:
  - TEST_REPORT.md
  - TASK.md
Implementation summary:
  - Audited the current backend report intake/persistence flow, frontend report form, security configuration and responsive screenshots without changing application code.
  - Confirmed backend validation, mocked storage/database persistence, rollback cleanup, token hashing, JPEG/PNG/WebP handling, size/pixel limits, corrupt/spoofed file rejection and consent validation.
  - Confirmed frontend request construction, validation, loading/error states, duplicate-submit guard, session-scoped token storage and responsive mobile/desktop layout.
  - Confirmed no frontend Supabase client or secret-bearing frontend bundle content.
Commands run:
  - `cd backend && ./.venv/bin/python -m pytest -q`
  - `cd frontend && npm run typecheck`
  - `cd frontend && npm test`
  - `cd frontend && npm run build`
  - `cd frontend && npm run dev -- --host 127.0.0.1`
  - Backend OpenAPI route inspection and five-second Uvicorn startup check.
  - Frontend source/bundle secret scan and `git diff --check`.
Tests/build results:
  - Backend: 31 passed.
  - Frontend: typecheck passed; 3 test files and 10 tests passed; production build passed.
  - Vite startup passed on port 5174 because port 5173 was occupied; sandboxed startup initially reported EPERM on 5173.
Verified behavior:
  - Current report creation endpoint is `POST /api/v1/reports`.
  - Current API has no `GET /api/v1/reports/{report_id}` route.
  - No application code fix was warranted during this audit.
Blockers/assumptions:
  - M1.6 report retrieval and token authorization are not implemented, so wrong-token/wrong-report-ID HTTP tests are blocked.
  - Idempotency is not defined by the current API contract; identical retries are not deduplicated.
  - Live Supabase storage/database upload was not performed; unit tests use mocked Supabase adapters.
TASK.md updated: yes
Next exact task: M1.6 — implement token-authenticated own-report retrieval and wrong-token/wrong-report-ID tests.
```

```text
Date/time: 2026-11-08T12:45:00+05:30
Agent/tool: Antigravity
Task ID: M5.1 / M1.8 Frontend Report Lookup Integration & Error States
Files changed:
  - frontend/src/types/report.ts
  - frontend/src/services/api.ts
  - frontend/src/components/dashboard/DashboardShell.tsx
  - frontend/src/tests/DashboardShell.test.tsx
  - TASK.md
Implementation summary:
  - Integrated "Look Up Report" button on My Report page directly with `GET /api/v1/reports/lookup/{reference}` using `VITE_API_BASE_URL`.
  - Normalized `VITE_API_BASE_URL` with automatic `/api/v1` path resolution and trailing slash sanitization.
  - Provided `X-Report-Access-Token` request header with the resident's token. Access tokens are never logged or exposed in URLs.
  - Removed all mock lookup logic and delays.
  - Implemented the complete error state suite:
    - Invalid reference format validation (`NG-YYYY-XXXXXX`) client-side and server-side.
    - Incorrect access token handling (404 `REPORT_ACCESS_DENIED`).
    - Expired token handling with 7-day TTL disclosure.
    - Network error handling with backend connectivity guidance.
    - Expired signed image URL detection (evaluates `signed_url_expires_at` and `img.onError`) with an inline "Refresh Image Link" action to fetch fresh signed URLs.
  - Rendered truthful backend report data: reference, status, description, locality, landmark, coordinates, evidence photograph (with MIME type and file size), timestamp, recorded server events, and lifecycle timeline.
Commands run:
  - `cd frontend && npm run typecheck`
  - `cd frontend && npm test -- --run`
  - `cd frontend && npm run build`
  - `cd backend && ./.venv/bin/python -m pytest -q`
Tests/build results:
  - Frontend typecheck: 0 errors.
  - Frontend tests: 3 test files, 16 passed (100% pass rate).
  - Frontend production build: `vite build` completed cleanly; assets generated in `frontend/dist`.
  - Backend tests: 58 passed in 14.41s.
Verified behavior:
  - Valid report reference + matching token loads actual incident data, private photograph signed URL, and event log.
  - Invalid reference formats trigger explicit validation errors without firing network requests.
  - Missing token prompts 401 Unauthorized.
  - Invalid/expired token prompts 404 Access Denied / Expired.
  - Network disconnection or backend unreachable renders clear network failure error.
  - Expired signed photograph links display an expiration badge and a refresh button to request a fresh signed URL.
  - No direct Supabase client calls made from the browser; no secrets exposed.
Blockers/assumptions:
  - Evidence images rely on backend-generated signed Supabase Storage URLs (`signed_url`), which expire after 15 minutes.
TASK.md updated: yes
Next exact task: M2.1 — Verify current ADK Python APIs against official docs and installed version.
```

```text
Date/time: 2026-11-08T14:05:00+05:30
Agent/tool: Antigravity
Task ID: M5.1 / M1.8 Frontend Report Lookup Debugging & Hardening
Files changed:
  - frontend/src/services/api.ts
  - frontend/src/components/dashboard/DashboardShell.tsx
  - frontend/src/tests/DashboardShell.test.tsx
  - TEST_REPORT.md
  - TASK.md
Implementation summary:
  - Root Cause Analysis & Fixes:
    1. Token Retrieval: Fixed token retrieval so `handleLookup` seamlessly falls back to `sessionStorage` (`session?.access_token`) when not manually typed into the input field. Added mount/change sync effect.
    2. Endpoint Path Construction: Implemented `buildApiUrl` ensuring `{API_BASE_URL}/api/v1/reports/lookup/{reference}` is cleanly constructed regardless of whether `VITE_API_BASE_URL` contains `/api/v1`, is root-only, or is undefined.
    3. Reference Sanitization & Encoding: Stripped all whitespace from reference inputs before regex validation and path parameter encoding.
    4. Verified `X-Report-Access-Token` request header transmission and CORS proxying.
    5. Enhanced loading state (disabled inputs + loading spinner).
Commands run:
  - `cd frontend && npm run typecheck`
  - `cd frontend && npm test -- --run`
  - `cd frontend && npm run build`
Tests/build results:
  - TypeScript check: 0 errors.
  - Vitest: 3 test files, 18 tests passed (100% pass rate).
  - Production build: `vite build` completed cleanly in 47.33s.
Verified behavior:
  - Correct reference + token lookup returns and renders real backend data.
  - Automatic retrieval of access token from browser session state verified.
  - Loading state during lookup verified with disabled inputs and button spinner.
  - Wrong token (404), invalid reference format, network failure, and expired private image URL states verified.
TASK.md updated: yes
Next exact task: M2.1 — Verify current ADK Python APIs against official docs and installed version.
```

```text
Date/time: 2026-11-08T16:15:00+05:30
Agent/tool: Antigravity
Task ID: M5.2 / Frontend Device Removal & Credential Management
Files changed:
  - frontend/src/components/dashboard/DashboardShell.tsx
  - frontend/src/components/report/ReportForm.tsx
  - frontend/src/tests/DashboardShell.test.tsx
  - frontend/src/tests/ReportForm.test.tsx
  - TEST_REPORT.md
  - TASK.md
Implementation summary:
  - Removed misleading destructive Delete (Trash2) action from My Report tracking.
  - Replaced with explicit "Remove from this device" action with confirmation warning explaining that local removal only clears browser session memory and does not delete report data or evidence from the server.
  - Added device session cleared notification banner with reminder on how to access report using reference and token.
  - Updated empty state copy to eliminate any assumption that Redux or local storage contains a multi-report list on this device.
  - Displayed actual Reference and raw Access Token on report submission success screen (`ReportForm.tsx`).
  - Added "Copy Credentials" action with feedback and "Download Receipt (.txt)" action generating a text file receipt.
  - Enforced zero localStorage usage, zero credential logging, and strict session-scoping.
  - Added test coverage for device removal confirmation/cancellation, lookup, receipt download, and simulated application refresh.
Commands run:
  - `cd frontend && npm run typecheck`
  - `cd frontend && npm test -- --run`
  - `cd frontend && npm run build`
  - `cd backend && .venv/bin/pytest backend`
Tests/build results:
  - TypeScript check (`tsc -b`): 0 errors.
  - Frontend vitest: 3 test files, 24 passed (100% pass rate).
  - Production build: `vite build` completed in 44.37s.
  - Backend pytest: 58 passed in 13.82s.
Verified behavior:
  - Report creation displays actual reference code and raw access token.
  - "Copy Credentials" button copies credentials to clipboard and provides confirmation state.
  - "Download Receipt" generates and downloads `.txt` receipt file with security guidance.
  - "Remove from this device" displays warning confirmation, removes local session, and alerts that server record remains safe.
  - Application refresh rehydrates report from `sessionStorage` with zero `localStorage` use.
  - Backend tests unaffected and passing.
TASK.md updated: yes
Next exact task: M2.1 — Verify current ADK Python APIs against official docs and installed version.
```

Date/time: 2026-11-08T11:32:42Z
Agent/tool: Codex
Task ID: M2.1
Files changed:
  - backend/requirements.txt
  - backend/.env.example
  - docs/M2_ADK_COMPATIBILITY.md
  - docs/M2_AI_ARCHITECTURE.md
  - AI_BEHAVIOUR.md
  - DEVELOPMENT.md
  - START_HERE.md
  - SECURITY_PRIVACY.md
  - TASK.md
Implementation summary:
  - Verified Python 3.14.4, current backend dependency versions and the absence of an existing ADK/provider implementation before M2.1.
  - Installed and pinned `google-adk==2.14.0` with compatible `google-genai==2.34.0`.
  - Verified public Agent, Runner, session-service and GenAI multimodal-part imports and constructed a Pydantic output-schema agent without making a model request.
  - Documented the one-agent IncidentAnalysisAgent boundary, safe output fields/categories, human-review requirement, `GOOGLE_API_KEY` backend-only authentication and image-input recommendation.
  - Kept `AI_PROVIDER=mock` and did not modify M1 application behavior or add an AI endpoint.
Commands run:
  - `backend/.venv/bin/python -m pip index versions google-adk`
  - `backend/.venv/bin/python -m pip index versions google-genai`
  - `backend/.venv/bin/python -m pip install google-adk==2.14.0 google-genai==2.34.0`
  - `backend/.venv/bin/python -m pip install -r backend/requirements.txt`
  - `backend/.venv/bin/python -m pip check`
  - ADK/GenAI import, signature, Pydantic output-schema construction and FastAPI OpenAPI verification commands
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
  - `git diff --check`
Tests/build results:
  - Requirements install: passed.
  - `pip check`: passed with no broken requirements.
  - Import/API verification: passed for `Agent`, `Runner`, `BaseSessionService`, `InMemorySessionService`, `types.Part.from_bytes`, Pydantic `output_schema`, `Runner.run_async` and the existing FastAPI app.
  - Backend pytest: 58 passed in 6.43s.
  - Diff whitespace check: passed.
  - No paid Gemini request or API-key-bearing command was run.
Blockers/assumptions:
  - Owner must verify `GOOGLE_API_KEY`, model access, quotas and billing before any deliberate live call.
  - M2.2 still needs to implement the strict `IncidentAnalysis` Pydantic schema.
  - M2.4 still needs to implement the provider and choose the production session lifecycle; no AI endpoint exists yet.
TASK.md updated: yes
Next exact task: M2.2 — implement the strict `IncidentAnalysis` Pydantic schema and mock fixtures.

Date/time: 2026-11-08T12:29:45Z
Agent/tool: Codex
Task ID: M2.2
Files changed:
  - backend/app/core/settings.py
  - backend/app/core/errors.py
  - backend/app/schemas/analysis.py
  - backend/app/providers/__init__.py
  - backend/app/providers/analysis.py
  - backend/app/providers/factory.py
  - backend/app/providers/mock.py
  - backend/app/providers/gemini_adk.py
  - backend/app/agents/__init__.py
  - backend/app/agents/incident_analysis.py
  - backend/tests/test_analysis.py
  - backend/.env.example
  - AI_BEHAVIOUR.md
  - DEVELOPMENT.md
  - docs/M2_ADK_COMPATIBILITY.md
  - docs/M2_AI_ARCHITECTURE.md
  - TEST_REPORT.md
  - TASK.md
Implementation summary:
  - Added `AI_PROVIDER=mock|adk_gemini`, backend-only `GOOGLE_API_KEY`, the `gemini-3.5-flash-lite` default and a bounded AI execution timeout.
  - Added strict `IncidentAnalysisResult` validation with enumerated categories/confidence levels, non-empty evidence/observation lists and mandatory human review.
  - Added `AnalysisProvider`, `MockAnalysisProvider`, `GeminiADKProvider` and a provider factory.
  - Added exactly one ADK root agent using `Agent`, `Gemini`, `Runner.run_async`, `InMemorySessionService`, `Part.from_bytes` and Pydantic `output_schema`.
  - Added safe error mapping for invalid images, missing authentication, rate limits, quota exhaustion, timeouts, malformed responses and ADK execution failures. No raw third-party details are exposed.
  - Kept the mock provider network-free and did not add an HTTP analysis endpoint, assessment persistence, frontend AI code or downstream integrations.
Commands run:
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q tests/test_analysis.py` (from `backend`)
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q tests/test_analysis.py tests/test_settings.py` (from `backend`)
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
Tests/build results:
  - Focused analysis suite: 18 passed in 12.08s.
  - Analysis plus settings suite: 21 passed in 9.92s.
  - Full backend suite: 76 passed in 15.17s.
  - No real Gemini request was made; normal tests run in mock mode and use fake ADK runners.
Blockers/assumptions:
  - Owner must verify that `gemini-3.5-flash-lite` is available for the selected Gemini API account, and must verify key/quota/billing before enabling `adk_gemini`.
  - The provider uses an in-memory session service until a later endpoint/session-lifecycle decision; no analysis is persisted.
  - The older task-board decomposition lists mock/provider work under M2.3/M2.4, but the current M2.2 brief explicitly included those requirements; those labels should not be duplicated.
TASK.md updated: yes
Next exact task: M2.3 — add the HTTP analysis endpoint only after the owner confirms this task-board numbering reconciliation.

Date/time: 2026-11-08T15:27:46Z
Agent/tool: Codex
Task ID: M2.2 verification gate
Files changed:
  - backend/scripts/__init__.py
  - backend/scripts/gemini_smoke_test.py
  - DEVELOPMENT.md
  - TASK.md
  - TEST_REPORT.md
Implementation summary:
  - Added an explicitly gated manual smoke-test script that reuses `GeminiADKProvider`, which constructs the single `IncidentAnalysisAgent`.
  - The script reads settings from `backend/.env`, requires `AI_PROVIDER=adk_gemini` and `--confirm-live`, validates a local JPEG/PNG/WebP, invokes one provider analysis call, and prints only the validated `IncidentAnalysisResult`.
  - The script never prints API keys or image bytes and never persists the real response into a report or output file.
  - Reconciled the active M2 checklist: M2.1 and M2.2 are complete, the real smoke test is pending, M2.3 is API plus persistence, and M2.4 is the frontend AI UI. Historical handoffs were preserved.
Commands run:
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
  - `.venv/bin/python -m pip check` (from `backend`)
  - `AI_PROVIDER=mock .venv/bin/python -c '...'` import/scope verification (from `backend`)
  - `.venv/bin/python -m scripts.gemini_smoke_test --help` (from `backend`)
Tests/build results:
  - Full backend suite: 76 passed in 23.62s.
  - Dependency check: no broken requirements.
  - Real Gemini smoke test: attempted with the local image and backend `.env` key; blocked before a model response by `Temporary failure in name resolution` while resolving the Google API host.
Blockers/assumptions:
  - The key is now detected and the image is valid, but this environment cannot resolve the Google API hostname. The owner should rerun the documented PowerShell command from a network-enabled local terminal after checking DNS/VPN/firewall settings.
  - The smoke script prints the validated result for manual inspection only; M2.3 must define API/persistence behavior separately.
TASK.md updated: yes
Next exact task: M2.3 — implement the analysis HTTP API and persistence after the smoke-test gate is completed.

Date/time: 2026-11-08T20:22:11Z
Agent/tool: Codex
Task ID: M2.2 ADK response-schema compatibility fix
Files changed:
  - backend/app/agents/incident_analysis.py
  - backend/tests/test_analysis.py
  - AI_BEHAVIOUR.md
  - docs/M2_ADK_COMPATIBILITY.md
  - docs/M2_AI_ARCHITECTURE.md
  - TEST_REPORT.md
  - TASK.md
Implementation summary:
  - Added a recursive sanitizer that removes only `additionalProperties` and `additional_properties` from the generated Gemini response schema.
  - Kept `IncidentAnalysisResult` strict with `extra="forbid"`; ADK receives the sanitized dictionary, and the returned JSON is still validated with `IncidentAnalysisResult.model_validate_json()`.
  - Added tests for recursive sanitization, required fields, enums, GenAI dictionary configuration, strict unexpected/missing field rejection and unchanged mock behavior.
  - Documented the exact schema before and after sanitization in `TEST_REPORT.md`.
Commands run:
  - `AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
  - `.venv/bin/python -m pip check` (from `backend`)
  - `git diff --check`
Tests/build results:
  - Full backend pytest: 79 passed in 14.59s.
  - Dependency check: no broken requirements.
  - Diff whitespace check: passed.
  - No live Gemini request was made.
Blockers/assumptions:
  - The owner must rerun the explicitly gated live smoke test after this fix to verify the account's model access, quota and billing. The real smoke test remains pending and must not run during pytest.
  - M2.3 analysis HTTP API and persistence remain unimplemented by scope.
TASK.md updated: yes
Next exact task: M2.2 verification gate — owner-run live smoke test, then M2.3 analysis HTTP API and persistence.

Date/time: 2026-11-10T18:30:00Z
Agent/tool: Codex
Task ID: M2.3
Files changed:
  - backend/app/api/deps.py
  - backend/app/api/routes/reports.py
  - backend/app/core/analysis_concurrency.py
  - backend/app/core/errors.py
  - backend/app/main.py
  - backend/app/repositories/reports.py
  - backend/app/schemas/analysis.py
  - backend/app/services/report_access.py
  - backend/app/services/report_analysis.py
  - backend/app/storage/evidence.py
  - backend/scripts/analysis_api_smoke_test.py
  - backend/tests/test_report_analysis.py
  - supabase/migrations/0003_incident_analysis_m23.sql
  - API_CONTRACT.md
  - DATA_MODEL.md
  - AI_BEHAVIOUR.md
  - DEVELOPMENT.md
  - docs/M2_ADK_COMPATIBILITY.md
  - docs/M2_AI_ARCHITECTURE.md
  - TEST_REPORT.md
  - TASK.md
Implementation summary:
  - Added `POST /api/v1/reports/{report_id}/analysis` using the existing report access authorization and expiry service.
  - Added stored AI-consent verification, private Storage download, MIME/signature/size/pixel revalidation and safe provider input boundaries.
  - Added strict `IncidentAnalysisResult` persistence with provider/model, prompt version, schema version and completion timestamp.
  - Added one completed assessment per report, cached repeat responses, same-process serialization, database claim conflict handling, retryable failed claims and no fabricated output.
  - Added a manual, confirmation-gated endpoint smoke script that never prints credentials or image data.
Commands run:
  - `TMPDIR=/tmp AI_PROVIDER=mock .venv/bin/python -m pytest -q tests/test_report_analysis.py tests/test_report_access.py tests/test_analysis.py` (from `backend`)
  - `TMPDIR=/tmp AI_PROVIDER=mock .venv/bin/python -m pytest -q` (from `backend`)
  - `.venv/bin/python -m pip check` (from `backend`)
  - `AI_PROVIDER=mock .venv/bin/python -m scripts.analysis_api_smoke_test --help` (from `backend`)
  - OpenAPI/import verification for the analysis route and header-only token
  - `git diff --check`
Tests/build results:
  - M2.3 focused tests: 53 passed in 12.58s.
  - Full backend pytest: 94 passed in 13.86s.
  - Dependency check: no broken requirements.
  - Manual script help/import, OpenAPI route and diff checks passed.
  - No live Gemini or Supabase endpoint request was executed by this task.
Blockers/assumptions:
  - Owner must execute `supabase/migrations/0003_incident_analysis_m23.sql` before using M2.3 against the real database.
  - Owner must run the documented manual API smoke test with a real report ID/token; this is not part of pytest.
  - Live multi-worker database-claim behavior remains an owner-environment verification item.
TASK.md updated: yes
Next exact task: M2.4 — frontend AI review UI after the owner runs the M2.3 migration and manual endpoint smoke test.

## 7. Changelog

- 2026-11-08 v1: initial doc pack.
- 2026-11-08 v2: Supabase Free DB/private storage, public social draft workflow, Cloudflare Pages + Render Free demo, optional Cloud Run, owner spoon-fed setup guide and context recovery updates.
