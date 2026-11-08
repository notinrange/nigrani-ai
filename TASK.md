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
- [ ] M1.2 Codex: private Supabase Storage upload; metadata persistence; random key.
- [ ] M1.3 Codex: generate one-time report access token, store strong hash only.
- [x] M1.4 Antigravity: mobile report form, image preview, description, locality, optional pin and consent.
- [ ] M1.5 Antigravity: connect report form to API and success/error states.
- [ ] M1.6 Codex: get-own-report endpoint requiring report access token; no public global list.

Acceptance: safe demo photo uploaded; metadata stored; no public evidence URL; only token holder reads report.

### M2 — Gemini + ADK analysis
- [ ] M2.1 Codex: verify current ADK Python APIs against official docs and installed version.
- [ ] M2.2 Codex: define strict `IncidentAnalysis` Pydantic schema.
- [ ] M2.3 Codex: mock provider and deterministic test fixtures.
- [ ] M2.4 Codex: one ADK root agent with Gemini model configurable from env.
- [ ] M2.5 Codex: analyze endpoint, schema validation, one bounded retry, provider failure state.
- [ ] M2.6 Antigravity: analysis review screen; uncertainty, correction and confirmation.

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
- [ ] M5.1 Antigravity: report detail/timeline; dashboard never exposes other residents' reports.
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
| Supabase migration | Owner-confirmed executed; readiness query succeeds | Verify storage/private-bucket state during M1.2 |
| Gemini API | Must verify user's key and usage | Keep mock mode until checked |
| Jev/TypeSafe | API unclear | Obtain official docs; not required |
| CPCB recipient/handles | Must re-verify before use | Store verified values in config, not code |
| Social accounts | Optional owner action | Create own brand accounts with 2FA |
| Deployment | Not started | After local E2E passes |

## 6. Session handoff log

Append after every work session:

```text
Date/time: 2026-11-08T03:40:00+05:30
Agent/tool: Antigravity
Task ID: M0.5, M1.4
Files changed:
  - frontend/package.json
  - frontend/tsconfig.json
  - frontend/vite.config.ts
  - frontend/tailwind.config.js
  - frontend/postcss.config.js
  - frontend/index.html
  - frontend/public/favicon.svg
  - frontend/src/main.tsx
  - frontend/src/App.tsx
  - frontend/src/index.css
  - frontend/src/setupTests.ts
  - frontend/src/types/report.ts
  - frontend/src/services/api.ts
  - frontend/src/components/common/Header.tsx
  - frontend/src/components/common/Footer.tsx
  - frontend/src/components/common/Button.tsx
  - frontend/src/components/common/Card.tsx
  - frontend/src/components/common/Badge.tsx
  - frontend/src/components/common/Alert.tsx
  - frontend/src/components/landing/LandingPage.tsx
  - frontend/src/components/report/ImageUpload.tsx
  - frontend/src/components/report/LocationPicker.tsx
  - frontend/src/components/report/ReportForm.tsx
  - frontend/src/components/dashboard/DashboardShell.tsx
  - frontend/src/tests/ReportForm.test.tsx
  - frontend/src/tests/LandingPage.test.tsx
  - frontend/src/tests/DashboardShell.test.tsx
  - TASK.md
Implementation summary:
  Implemented M0.5 (React/Vite frontend shell, routing, mobile-first global layout, accessible components, footer/header with non-government disclaimer) and M1.4 (mobile report intake form with drag/drop image upload, preview, 10-2000 chars description counter/validation, locality, optional landmark, user-action geolocation GPS pin with privacy disclosure, mandatory AI consent checkbox, optional contact info, and default-off include_contact_in_complaint toggle). Included realistic mock service simulating API_CONTRACT.md responses and private session tracking in DashboardShell.
Commands run:
  - npm install
  - npm run typecheck
  - npm test
  - npm run build
  - /home/rahul/.cache/ms-playwright/chromium-1248/chrome-linux64/chrome (captured 6 desktop and mobile screenshots)
Tests/build results:
  - Typecheck: 0 errors
  - Vitest test suite: 3 test files, 8 tests passed (100%)
  - Production build: built successfully in dist/ (index.html, CSS 28.51 kB, JS 211.16 kB)
Verified behavior:
  - Landing page navigation to report form and dashboard shell
  - Form validation for required image, description (10-2000 chars), locality, AI consent
  - Contact fields collapse/expand and include-contact toggle is unchecked by default
  - Mock report creation returns NG-2026-XXXXXX reference, status RECEIVED, and persists to sessionStorage
  - Dashboard shell tracks truthful lifecycle steps without public report leaks
Blockers/assumptions:
  - Backend M1.1-M1.3 create endpoint is pending on Codex side; frontend currently uses realistic mock service following API_CONTRACT.md.
TASK.md updated: yes
Next exact task: M1.1 (Codex report create endpoint & storage validation) or M0.6 (verify local backend/frontend start together)
```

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

## 7. Changelog

- 2026-11-08 v1: initial doc pack.
- 2026-11-08 v2: Supabase Free DB/private storage, public social draft workflow, Cloudflare Pages + Render Free demo, optional Cloud Run, owner spoon-fed setup guide and context recovery updates.
