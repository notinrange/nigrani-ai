# Nigrani AI — Living Task Board / Context Handoff

**Last updated:** 2026-12-19
**Pack version:** v2 — Supabase + social draft + free deployment plan
**Project state:** M0–M2 done and live-verified; MVP flow implemented; authority contacts moved to a Supabase table with state/city routing and resident social posting (backend done 2026-12-19); migration 0004 live; FE-5 verified; optional Google sign-in backend done (needs migration 0005 + owner Google/Supabase setup); FE-7 next, then owner Delhi live test (section 0.1) (see §0.1). Inspect code before claiming any implementation.
**Target:** Buildathon submission by 2026-11-13 23:59 IST.
**Owners (since 2026-12-19):** Claude Code = project lead + backend/Supabase/AI/integration + verification of frontend work; Antigravity = frontend/UI (prompts written by Claude Code, relayed by Rahul). Codex removed from the plan; older log entries naming Codex are history. Do not have both agents edit the same files concurrently.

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

## 0.1 Current Antigravity task (frontend)

> Maintained by Claude Code (lead). Antigravity: when told "do the current
> Antigravity task", implement exactly the task below. When it is finished,
> Claude Code verifies it and replaces this section with the next task.

**Rules for every Antigravity task**
- Read `AGENTS.md`, `.agents/skills/nigrani-frontend/SKILL.md` and the docs named in the task. Inspect `frontend/` and `git diff` first.
- Touch ONLY files under `frontend/`. Do NOT edit `TASK.md`, root docs, `backend/` or `supabase/`. Claude Code records the handoff here after verifying.
- Use only endpoints and fields documented in `API_CONTRACT.md`. Never invent API fields.
- Strict TypeScript, small components, no new dependencies, mobile-first (360px), labels and `aria-live` on loading/error states.
- Never put the report access token in a URL, log or rendered text.
- Finish by running `npm run typecheck`, `npm test`, `npm run build`. In your final reply list files changed, commands and exact results; say clearly if a command could not run.

**Task ID: FE-11 — "Civic field journal" visual redesign (no behaviour changes)**
**Status:** READY (owner chose the theme 2026-12-19; fonts installed by Claude Code: `@fontsource-variable/fraunces`, `@fontsource-variable/inter`, both OFL, self-hosted). Owner is deploying in parallel (M6); pushing this redesign redeploys automatically.
**Goal:** the app must stop looking like a default template. It should feel like a trustworthy civic record: warm paper, deep ink, one marigold accent, editorial serif headings. Rules below follow the MIT-licensed `jakubkrehel/skills` (better-colors, better-typography, better-ui, better-motion, better-accessibility).

**Hard rules**
- No change to behaviour, API calls, field names, consent logic, routing or test-relied accessible names/labels. If you must change visible copy that a test asserts, update the test in the same change.
- No new dependencies beyond the two fonts. No icons/emoji swaps for meaning, no images of people, no stock illustrations, no fake stats, testimonials, logos or "trusted by" rows. Never imply government affiliation.
- Avoid the generic-AI look: no purple/indigo, no gradient text, no glassmorphism, no sparkle "AI" icons, no glowing blobs, no everything-in-a-rounded-card layouts.

**1. Tokens (one place)** — `src/index.css` `:root` CSS variables, mapped in `tailwind.config.js` to semantic names. Components use semantic classes only (never raw slate/emerald/hex).
| Token | Value | Use |
|---|---|---|
| `--paper` | `#FBF8F1` | page background |
| `--paper-sunken` | `#F3EEE2` | inset panels, table stripes, input background on hover |
| `--surface` | `#FFFFFF` | cards/forms that need lift |
| `--line` | `#E4DCCB` | borders, dividers |
| `--line-strong` | `#CDBFA5` | input borders, focus-adjacent |
| `--ink` | `#14213D` | primary text, headings, dark sections |
| `--ink-2` | `#2B3A5C` | secondary headings, strong UI text |
| `--ink-muted` | `#5B6785` | secondary text (≥4.5:1 on paper) |
| `--accent` | `#E8A317` | marigold: the ONE filled primary action per view, active markers |
| `--accent-strong` | `#C98A0B` | accent hover/pressed |
| `--accent-soft` | `#FDF4DC` | accent tint backgrounds |
| `--on-accent` | `#14213D` | text on marigold (never white) |
| `--success` / `--success-soft` | `#2F7D4F` / `#E6F2EA` | confirmed states |
| `--warning` / `--warning-soft` | `#9A6A06` / `#FBF0D4` | "not confirmed yet" states |
| `--danger` / `--danger-soft` | `#B3412E` / `#F8E7E3` | errors |
Tailwind names: `bg-paper`, `bg-paper-sunken`, `bg-surface`, `border-line`, `border-line-strong`, `text-ink`, `text-ink-2`, `text-ink-muted`, `bg-accent`, `bg-accent-strong`, `bg-accent-soft`, `text-on-accent`, `text-success`/`bg-success-soft`, etc. Remove `brand`/`civic` palettes once unused.

**2. Typography** — import in `src/main.tsx`: `@fontsource-variable/fraunces` and `@fontsource-variable/inter`.
- `font-display`: "Fraunces Variable", Georgia, serif — page titles, section headings, the wordmark. `font-sans`: "Inter Variable", system-ui, sans-serif — everything else.
- Scale (rem): display 2.75 (mobile 2.125) lh 1.1 tracking -0.02em; h1 2 lh 1.15; h2 1.5 lh 1.25; h3 1.125 lh 1.3; body 1 lh 1.6; small 0.875 lh 1.5; caption 0.8125. Never below 0.75rem. Inputs 1rem (iOS zoom).
- Headings `text-wrap: balance`; paragraphs `text-wrap: pretty`; measure ≤ 68ch; uppercase eyebrow labels 0.75rem, 0.06em tracking, `text-ink-muted`. `font-variant-numeric: tabular-nums` on references, dates, counters, character counts.
- Weights: Inter 400/500/600 only; Fraunces 500–600 with `font-optical-sizing: auto`. Body never below 400.

**3. Surfaces & components** (`components/common/*` first, then every screen)
- Radius: controls 8px, cards 12px, outer = inner + padding rule for nested corners. Borders for structure (`1px var(--line)`); shadows only for true elevation (dropdowns/sheets): `0 1px 2px rgb(20 33 61 / .06), 0 8px 24px rgb(20 33 61 / .08)`.
- Button: primary = marigold fill + ink text, 44px min height, 500 weight; secondary = surface + `line-strong` border + ink text; tertiary = text button with underline on hover. Exactly one primary per view; everything else secondary/tertiary. Disabled: 50% opacity, no scale, `cursor-not-allowed`.
- Inputs: surface background, `line-strong` border, 8px radius, 44px height, focus ring `2px var(--ink)` + 2px offset; error = danger border + message below with icon + text (never colour alone).
- Badges/status: soft background + strong text + a word ("Opened — not sent yet"); never colour alone.
- Photo/evidence images: 1px inset outline `rgb(0 0 0 / .1)`, 8px radius.
- Header: paper background, bottom `line` border, wordmark "Nigrani" in Fraunces 600 + small "AI" in Inter 500 caps, a simple inline SVG mark (open eye inside a circle, stroke `currentColor`, 1.75px). Nav as text links with an accent underline for the active screen.
- Footer: ink background, paper text, the independent-tool disclaimer, OSM attribution where relevant, GitHub link optional.
- Hover styles only inside `@media (hover: hover)`; `-webkit-tap-highlight-color: transparent` on custom pressables; `overscroll-behavior: contain` on dialogs/menus.

**4. Landing page** (`components/landing/LandingPage.tsx`) — editorial, honest:
- Hero on paper: eyebrow "Independent citizen reporting · Delhi pilot"; Fraunces headline e.g. "Saw garbage, smoke or sewage? Report it properly in two minutes."; one-sentence subhead about photo → AI description you review → complaint to the right authority that *you* send; primary "Report an incident" (marigold), secondary "Open my report". Right/below: a static, CSS-built "report card" preview (reference chip, category, locality, status "Email opened — not sent yet") using sample text clearly marked "Example".
- "How it works" as a numbered 4-step row (Photo & place → AI describes what's visible → You review & pick the authority → You send / share). Large Fraunces numerals, thin `line` dividers, no cards.
- "What Nigrani won't do" short list: never sends or posts for you, never claims a violation or culprit from a photo, never shows your contact details publicly.
- Section rhythm: 96px desktop / 64px mobile vertical spacing; max content width 1120px; 8px spacing grid.

**5. Apply everywhere** — report form (group fields with Fraunces section titles + step numbers, not boxes inside boxes), success card, dashboard, analysis section (keep the review banner prominent: `warning-soft` + text), complaint preview, handoff, social share (also update `shareCard.ts` canvas colours to paper/ink/marigold), My reports, PDF/key buttons. Replace every `slate-*`/`emerald-*`/hex with tokens.

**6. Motion** (CSS only) — buttons: press `scale(.97)` 150ms ease-out; panels/sections appearing after an action: opacity + `translateY(8px)` 250ms ease-out; exits shorter (150ms). Name transition properties (never `transition: all`); animate only transform/opacity. `prefers-reduced-motion: reduce` → opacity-only fades.

**7. Accessibility** — every text/background pair ≥ 4.5:1 (large text ≥ 3:1); visible focus on all controls; 44px touch targets; 360px layout with no horizontal scroll; keep all existing aria-live regions and labels.

**Done when:** `npm run typecheck`, `npm test`, `npm run build` pass; no `slate-`/`emerald-`/`brand-` classes remain (`grep` shows none); report the exact results and list screens changed.

**Owner Delhi live checklist (run now):** report with State = Delhi → look up → analyse → draft (MCD email preselected for garbage) → Gmail compose filled (don't press Send unless intended) → status list → repeat with "sewage" (CM Jan Sunwai recommended) → social X tags @MCD_Delhi (don't press Post unless intended) → Facebook/Instagram: "Share to …" copies text + opens MCD page (paste works) → on a phone: "Share…" opens the share sheet with the card image → GPS: "Fetch Current GPS Pin" fills State/City/Locality (check and edit) → success screen: Download report (PDF) and, signed out, Download access key (.txt) — key must not appear in the PDF → sign in with Google → My reports shows the report → 360px layout check.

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
- [x] U0.4 Run `supabase/migrations/0001_init.sql` in Supabase SQL Editor (0001–0003 verified applied 2026-12-19).
- [x] U0.5 Create private Storage bucket `incident-evidence` (JPEG/PNG/WebP, app cap 8 MB).
- [x] U0.6 Confirm Gemini API key and check AI Studio usage/billing. Use mock mode first. Live Gemini analysis verified 2026-12-19; mock remains default.
- [ ] U0.7 Provide official TypeSafe/Jev docs only if wanting to revisit integration; do not share key.
- [ ] U0.8 Optional: create Nigrani AI X and Facebook brand accounts with 2FA; share public profile URLs only.

## 3. Implementation milestones

### M0 — Foundation
- [x] M0.1 Codex: inspect repo and create backend FastAPI skeleton.
- [x] M0.2 Codex: typed settings, health/readiness endpoint, error envelope.
- [x] M0.3 Codex: Supabase client adapter + config; keep secret key backend-only.
- [x] M0.4 Codex: SQL migration `supabase/migrations/0001_init.sql`, RLS closed, indexes and private bucket setup/instructions.
- [x] M0.5 Antigravity: React/Vite shell, routing, mobile-first global layout.
- [x] M0.6 Both: verify local backend/frontend start; update API contract. Owner verified on Windows 2026-12-19 (see handoff log).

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
- [x] M2.4 Antigravity: frontend AI review UI with uncertainty, correction and human confirmation. Correction/confirmation completed in FE-2 (2026-12-19).

Acceptance: schema-valid result; user can correct; no causal/health/legal claims; tests use mocks.

### M3 — Complaint, routing and handoff
- [x] M3.1 Claude Code: deterministic route rules with verified recipients from environment/config. Done 2026-12-19 (`services/routing.py`).
- [x] M3.2 Claude Code: complaint draft service from resident-reviewed data. Done 2026-12-19 (`POST /reports/{id}/complaint-draft`).
- [x] M3.3 Antigravity: complaint preview/edit screen and destination selection. FE-2, verified by Claude Code 2026-12-19.
- [x] M3.4 Claude Code: Gmail compose URL + `mailto` fallback; no SMTP or Gmail OAuth. Done 2026-12-19 (`POST /handoff`).
- [x] M3.5 Claude Code: guided MCD/CM portal handoff; no automation. Done 2026-12-19 (`POST /handoff` portal channels).
- [x] M3.6 Both: truthful statuses; compose/portal opened != sent/submitted. FE-3 verified 2026-12-19. Backend done 2026-12-19 (`/submission-confirmation`, `/submissions`); frontend = FE-3.

Acceptance: resident reviews and manually sends/submits; image attachment instructions shown.

### M4 — Social reporting draft
- [x] M4.1 Claude Code: social draft service for X and Facebook; no publishing API.
- [x] M4.2 Claude Code: require separate public-sharing consent and enforce privacy filters.
- [x] M4.3 Antigravity: exact social post preview, consent checkbox unchecked by default, copy/download actions.
- [x] M4.6 Claude Code: authority_contacts table (migration 0004), state/city routing, MCD by email, resident posts social from own account (D-004 revised, D-008, D-009, D-010). 2026-12-19.
- [x] M4.7 Antigravity: FE-5 (state/city form, contact-based channels, resident social posting). Verified 2026-12-19.
- [ ] M4.8 Owner: run migration 0004 (DONE 2026-12-19, /jurisdictions returns Delhi); confirm support-mcd@mcd.nic.in accepts complaints; add verified rows for other states/cities.
- [x] M4.9 Claude Code: optional Google sign-in via Supabase Auth (D-011): bearer verification, owner access to own reports, /me/reports, migration 0005. 2026-12-19.
- [ ] M4.10 Owner: run migration 0005; set up Google OAuth client + Supabase Google provider + redirect URLs; fill frontend/.env.local.
- [x] M4.11 Antigravity: FE-7 sign-in UI and My reports. Verified 2026-12-19.
- [x] M4.12 Antigravity: FE-8 one-tap social sharing (auto-copy + open, phone share sheet, safe share card). Verified 2026-12-19.
- [x] M4.13 Claude Code: GET /geo/reverse (OpenStreetMap Nominatim, D-012) for GPS → state/city/locality. 2026-12-19.
- [x] M4.14 Antigravity: FE-9 fill State/City/Locality from GPS. Verified 2026-12-19.
- [x] M4.15 Claude Code: GET /reports/{id}/pdf resident PDF copy (fpdf2, D-013). 2026-12-19.
- [x] M4.16 Antigravity: FE-10 PDF download + anonymous access-key .txt. Verified 2026-12-19.
- [ ] M4.17 Antigravity: FE-11 "Civic field journal" visual redesign (owner-chosen theme; fonts installed by Claude Code).
- [ ] M4.4 Owner: manually publish from Nigrani AI account outside the app; no in-app publish endpoint in MVP.
- [ ] M4.5 Owner: verify CPCB official handles and Nigrani AI accounts before manually posting.

Acceptance: no public post without explicit consent and operator approval; no resident PII or exact coordinates.

### M5 — Dashboard, tests and packaging
- [x] M5.1 Antigravity: report detail/timeline lookup via GET /api/v1/reports/lookup/{reference}; dashboard never exposes other residents' reports.
- [ ] M5.2 Claude Code: backend tests for auth token, upload, routing, consent and statuses.
- [ ] M5.3 Both: E2E run with mock mode; inspect mobile/desktop and error states.
- [ ] M5.4 Owner: use non-sensitive demo photo/data; capture screenshots.
- [ ] M5.5 Owner/Claude Code: update README and demo walkthrough.

Acceptance: full local demo from upload to complaint and social draft; no fake outcomes.

### M6 — Deployment (only after local demo works)
- [x] M6.0 Claude Code: deployment config — `render.yaml` Blueprint (API + static web), `backend/.python-version`, proxy headers, security headers, secret scan of bundle and git history (clean). 2026-12-19.
- [ ] M6.1 Owner: create the Render Blueprint (frontend static site; D-014 replaces Cloudflare Pages for the demo).
- [ ] M6.2 Owner: same Blueprint deploys the backend to Render Free.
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
| Supabase migration | `0001`, `0002` and `0003` verified applied on 2026-12-19 (read-only column check); private bucket `incident-evidence` verified `public: false` | None |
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

Date/time: 2026-11-10T20:35:00Z
Agent/tool: Antigravity
Task ID: M2.4 — Frontend AI Analysis Integration
Files changed:
  - frontend/src/types/analysis.ts (created)
  - frontend/src/types/report.ts
  - frontend/src/services/api.ts
  - frontend/src/components/analysis/IncidentAnalysisSection.tsx (created)
  - frontend/src/components/dashboard/DashboardShell.tsx
  - frontend/src/tests/IncidentAnalysisSection.test.tsx (created)
  - frontend/src/tests/DashboardShell.test.tsx
  - TASK.md
  - TEST_REPORT.md
Implementation summary:
  - Created `IncidentAnalysisResponse` and `IncidentAnalysisResult` TypeScript schemas, formatting helpers, and badges matching `app/schemas/analysis.py`.
  - Added `analyzeReport(reportId, accessToken)` API client function calling `POST /api/v1/reports/{report_id}/analysis` with `X-Report-Access-Token` header and empty body. Handled 401, 403, 404, 409, 502, 503, 504 and network errors.
  - Implemented `IncidentAnalysisSection` component with all 7 UI states: idle, loading (with duplicate click prevention), success, failed (retryable), unauthorized, consent required, and unavailable.
  - Formatted assessment card displaying Incident Category, Factual Summary, Visual Observations, Visible Evidence, Uncertainties, Confidence Level, and Mandatory Human Review Banner with exact wording: "AI findings are preliminary and must be reviewed before being used in an official complaint."
  - Connected `IncidentAnalysisSection` into `DashboardShell` between the report details and the truthful event timeline, and linked Step 2 to reflect assessment completion.
  - Ensured zero token exposure in URLs, console, or DOM text; preserved report immutability.
Commands run:
  - `npm --prefix frontend run typecheck` (`tsc -b`)
  - `npm --prefix frontend test -- --run`
  - `npm --prefix frontend run build` (`tsc -b && vite build`)
  - `backend/.venv/bin/pytest backend`
Tests/build results:
  - Frontend typecheck: 0 errors.
  - Frontend vitest: 4 files, 34 passed (34/34 tests passing).
  - Frontend build: built in 35.69s (dist generated successfully).
  - Backend pytest: 94 passed in 26.94s (zero backend regressions).
Blockers/assumptions:
  - Owner migration `0003_incident_analysis_m23.sql` should be executed in Supabase for live DB testing.
  - Frontend relies on existing `AI_PROVIDER=mock` default for tests and dev unless Gemini is enabled.
TASK.md updated: yes
Next exact task: M3.1 — Codex: deterministic route rules with verified recipients from environment/config.

Date/time: 2026-12-19T12:45:00+05:30
Agent/tool: Claude Code (with owner)
Task ID: M0.6 — local backend/frontend verification
Files changed:
  - TASK.md
Implementation summary:
  - No application code changed.
  - Created `backend/.venv` on Windows (Python 3.13.14; earlier runs used 3.14) and installed requirements; frontend `npm install` on Node v24.
  - Found `SUPABASE_SECRET_KEY` initially held a `sb_publishable_` key, so health showed `unavailable` (`permission denied for table reports`). Owner replaced it with the `sb_secret_` key; did NOT grant anon privileges.
Commands run:
  - `python -m venv .venv`; `pip install -r requirements.txt` (backend)
  - `uvicorn app.main:app --reload --port 8000`; `npm run dev` (frontend)
  - GET `/api/v1/health` → `status: ok`, `ready: true`, supabase `ready`
  - Read-only scripts (no secrets printed) checking migration columns and bucket
Verified behavior:
  - Migrations 0001, 0002, 0003 applied; bucket `incident-evidence` private.
  - Owner ran upload → report lookup → analysis with mock, then one live `adk_gemini` (`gemini-3.5-flash-lite`) analysis: schema-valid result, cautious wording, `requires_human_review: true`, persisted. Switched back to `AI_PROVIDER=mock`.
Blockers/assumptions:
  - Backend/frontend automated test suites were not re-run in this session.
  - M2.4 resident edit/confirm of AI result is not implemented in `IncidentAnalysisSection.tsx`, and API_CONTRACT has no field/endpoint for reviewed analysis; M3.2 must define it.
  - `CPCB_*`, `MCD_*`, `CM_JANSUNWAI_*` env values are not yet read by `settings.py` (M3.1).
TASK.md updated: yes
Next exact task: M3.1 + M3.2 (Codex) — routing config and complaint-draft endpoint, including reviewed-analysis request fields.

Date/time: 2026-12-19T07:16:13Z
Agent/tool: Antigravity
Task ID: FE-1 — Frontend hardening (no new API calls, no backend changes)
Files changed:
  - frontend/src/services/api.ts
  - frontend/src/components/common/Alert.tsx
  - frontend/src/components/analysis/IncidentAnalysisSection.tsx
  - frontend/src/components/dashboard/DashboardShell.tsx
  - frontend/src/components/dashboard/EvidencePhoto.tsx (created)
  - frontend/src/components/dashboard/ReportDetailsCard.tsx (created)
  - frontend/src/components/dashboard/ReportTimeline.tsx (created)
  - frontend/src/components/dashboard/ReportLookupForm.tsx (created)
  - frontend/src/components/report/ReportForm.tsx
  - frontend/src/components/report/ReportSuccessCard.tsx (created)
  - frontend/src/components/report/ReportContactFieldset.tsx (created)
  - frontend/src/components/report/ReportConsentFieldset.tsx (created)
  - frontend/src/tests/IncidentAnalysisSection.test.tsx
  - frontend/src/tests/DashboardShell.test.tsx
  - frontend/src/tests/ReportForm.test.tsx
  - TASK.md
Implementation summary:
  - Updated token expiry copy from hard-coded 7 days to "Access tokens expire after a limited period (30 days by default)" / "(Access tokens expire after a limited period; 30 days by default.)" in api.ts, IncidentAnalysisSection.tsx, and ReportLookupForm.tsx (moved from DashboardShell.tsx).
  - Updated IncidentAnalysisSection.tsx loading copy to "Reviewing the photo and your description. This can take up to 30 seconds." and renamed "Re-check" button to "Reload saved result".
  - Split DashboardShell.tsx into EvidencePhoto.tsx, ReportDetailsCard.tsx, ReportTimeline.tsx, and ReportLookupForm.tsx (leaving DashboardShell as composer with a comment slot after IncidentAnalysisSection for future M3.3 complaint section, no placeholder UI text).
  - Split ReportForm.tsx into ReportSuccessCard.tsx, ReportContactFieldset.tsx, and ReportConsentFieldset.tsx (leaving ReportForm as composer).
  - Accessibility & 360px mobile pass: Alert.tsx role/aria-live semantics (alert/assertive for error & warning, status/polite for info & success), aria-busy + polite aria-live loading states, motion-reduce on analysis spinner, aria-required/aria-invalid/aria-describedby/role="alert" on form fields, fieldset/legend and aria-controls on contact & consent sections, focus management on inline remove confirmation and success screen, focus-visible rings, and responsive wrapping (min-w-0, break-words, flex-wrap).
  - Updated tests in IncidentAnalysisSection.test.tsx, DashboardShell.test.tsx, and ReportForm.test.tsx for changed copy and accessibility attributes.
Commands run:
  - None succeeded (`run_command` blocked by `fork/exec /snap/antigravity-cli/29/bin/bash: permission denied`).
  - Commands to run locally from `frontend/`: `npm run typecheck`, `npm test`, `npm run build`.
Tests/build results:
  - Not executed in this environment due to shell permission block; static review completed for imports, strict TS types, props, JSX, and test assertions.
Blockers/assumptions:
  - Local verification of typecheck, Vitest suite, Vite production build, and 360px visual rendering is still required.
  - Newly created component files use LF line endings; original ReportForm.tsx and DashboardShell.tsx had CRLF.
TASK.md updated: yes
Next exact task: Run frontend typecheck/test/build locally; then M3.3 (complaint preview/edit screen and destination selection) once Codex completes M3.1 + M3.2.

Date/time: 2026-12-19T12:50:00+05:30
Agent/tool: Claude Code (lead)
Task ID: FE-1 verification + test fixes; ownership change
Files changed:
  - frontend/src/tests/ReportForm.test.tsx
  - backend/tests/test_report_access.py
  - backend/tests/test_report_analysis.py
  - TOOLING_GUIDE.md
  - TASK.md
Implementation summary:
  - Owner removed Codex from the plan; Claude Code is lead and backend owner. Updated owners line, open task labels and TOOLING_GUIDE.md. Historical entries untouched.
  - Verified Antigravity FE-1. One test failed: the new sr-only status text "Registering incident report, please wait." also matched the loose regex `/Registering Incident Report.../i`. Test now targets the button by role and asserts the status region. No component change.
  - Fixed two pre-existing backend test defects (no app code change):
    - `test_retrieval_route_wires_header_authorization_and_private_storage` used a fixed 2026-11-08 `created_at` with the real clock; it expired once 30-day TTL passed. Row now uses current time.
    - `test_downloaded_image_is_revalidated_for_signature_and_size` had a ~1 MB parametrize id; pytest's PYTEST_CURRENT_TEST env var exceeded the Windows 32767-char limit. Added short `ids`.
Commands run:
  - `npm run typecheck`; `npm test`; `npm run build` (frontend)
  - `AI_PROVIDER=mock python -m pytest -q` (backend, Windows, Python 3.13.14)
Tests/build results:
  - Frontend typecheck: 0 errors. Vitest: 4 files, 34/34 passed. Build: passed (JS 257.23 kB).
  - Backend pytest: 94 passed.
Blockers/assumptions:
  - 360px visual check of FE-1 split components not yet done by owner.
  - `frontend/tsconfig.tsbuildinfo` is a tracked build artifact; should be gitignored and untracked (pending owner OK).
TASK.md updated: yes
Next exact task: M3.1 + M3.2 (Claude Code) — routing config and complaint-draft endpoint with reviewed-analysis fields.

Date/time: 2026-12-19T13:10:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M3.1 + M3.2
Files changed:
  - backend/app/core/settings.py (CPCB_COMPLAINT_EMAIL, MCD_OFFICIAL_COMPLAINT_URL, CM_JANSUNWAI_COMPLAINT_URL; blank = disabled; email/https validation)
  - backend/app/core/errors.py (ANALYSIS_NOT_READY, HUMAN_REVIEW_REQUIRED, COMPLAINT_DRAFT_PERSISTENCE_FAILED)
  - backend/app/schemas/complaint.py (new)
  - backend/app/services/routing.py (new)
  - backend/app/services/complaint_draft.py (new)
  - backend/app/repositories/reports.py (get_complaint_contact, record_complaint_draft)
  - backend/app/api/routes/reports.py (POST /reports/{report_id}/complaint-draft)
  - backend/tests/test_routing.py, backend/tests/test_complaint_draft.py (new)
  - backend/.env.example, API_CONTRACT.md, ROUTING_AND_SUBMISSION.md, DATA_MODEL.md, TEST_REPORT.md, TASK.md
Implementation summary:
  - Deterministic rule table keyed on the resident-confirmed category; only channels with verified configured destinations are offered; unclear/unconfigured → NEEDS_MANUAL_REVIEW.
  - Complaint draft is a template (no model call) from reviewed category/summary + stored observation/locality/landmark; contact only if opted in at report creation; coordinates only if requested.
  - Requires token, COMPLETED analysis and human_confirmed=true. Stores reviewed summary in reports.resident_description, status DRAFT_READY, appends safe COMPLAINT_DRAFT_READY event. No migration needed.
Commands run:
  - `AI_PROVIDER=mock python -m pytest -q tests/test_routing.py tests/test_complaint_draft.py` → 39 passed
  - `AI_PROVIDER=mock python -m pytest -q` → 133 passed
  - Real-.env settings load + OpenAPI route check
Blockers/assumptions:
  - CPCB_COMPLAINT_EMAIL intentionally empty until owner verifies from an official CPCB source; burning/smoke reports therefore get NEEDS_MANUAL_REVIEW for now.
  - Live endpoint call against Supabase not yet run (owner can test via /docs after a report is analyzed).
  - Locality is free text; Delhi/NCR eligibility is not verified automatically.
TASK.md updated: yes
Next exact task: FE-2 (Antigravity) — M2.4 remaining review/confirm + M3.3 complaint preview/edit and destination selection. Then M3.4/M3.5 (Claude Code) handoff.

Date/time: 2026-12-19T13:30:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified/fixed)
Task ID: FE-2 — M2.4 remaining + M3.3
Files changed (Antigravity):
  - frontend/src/types/complaint.ts (new), frontend/src/services/api.ts (createComplaintDraft)
  - frontend/src/components/complaint/AssessmentReviewForm.tsx (new), ComplaintPreview.tsx (new)
  - frontend/src/components/dashboard/DashboardShell.tsx, frontend/src/tests/ComplaintFlow.test.tsx (new)
Claude Code review fixes:
  - ComplaintPreview copy action showed "Copied" even when the clipboard write failed; now shows a failure message and never claims a copy that did not happen.
  - "Edit review" kept the confirmation checkbox ticked; it now resets so the resident must re-confirm edited values.
  - Copy "Changes stay in your browser session only" was inaccurate (component state only); reworded.
  - Added/updated tests for both behaviours.
Commands run: `npm run typecheck`; `npm test`; `npm run build` (frontend)
Results: typecheck 0 errors; Vitest 5 files, 50/50 passed; build passed (JS 276.35 kB).
Contract check: request/response types and error mapping match API_CONTRACT.md; no send/submit/handoff buttons; token only in header.
Blockers/assumptions: 360px visual check by owner pending.

Date/time: 2026-12-19T13:45:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M3.4 + M3.5 + M3.6 (backend)
Files changed:
  - backend/app/schemas/handoff.py (new), backend/app/services/handoff.py (new)
  - backend/app/core/errors.py, backend/app/repositories/reports.py, backend/app/api/routes/reports.py
  - backend/tests/test_handoff.py (new)
  - API_CONTRACT.md, TASK.md
Implementation summary:
  - `POST /reports/{id}/handoff`: requires token, status DRAFT_READY, user_approved=true and a configured channel. Email → Gmail compose URL + RFC 6068 mailto fallback; portals → official URL. Returns copy_text, attachment instruction and truthful next step. Stores report_submissions row (destination from settings only), sets consent_private_handoff_at once, appends HANDOFF_* event without body/recipient.
  - `POST /reports/{id}/submission-confirmation`: resident self-report → USER_CONFIRMED_SENT / USER_CONFIRMED_SUBMITTED by channel; optional resident acknowledgement number labelled RESIDENT; re-confirm only updates the number; never sets ACKNOWLEDGED/RESOLVED.
  - `GET /reports/{id}/submissions`: safe per-channel statuses (no recipient/subject/body).
  - Contract fix: `*_OPENED_PENDING` → `COMPOSE_OPENED`/`PORTAL_OPENED` to match the existing DB check constraint (no migration).
Commands run:
  - `AI_PROVIDER=mock python -m pytest -q tests/test_handoff.py` → 33 passed (+2 after test cleanup)
  - `AI_PROVIDER=mock python -m pytest -q` → 167 passed
  - OpenAPI route check (5 report sub-routes present)
Blockers/assumptions:
  - Live Supabase insert into report_submissions not yet exercised (table/constraints exist from 0001).
  - CPCB email still unconfigured, so only portal handoffs work live until owner verifies the address.
TASK.md updated: yes (§0.1 now FE-3)
Next exact task: FE-3 (Antigravity) per §0.1. Then M4.1/M4.2 (Claude Code) social drafts.

Date/time: 2026-12-19T14:15:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified/fixed)
Task ID: FE-3 — M3.6 frontend
Files changed (Antigravity):
  - frontend/src/types/handoff.ts (new); frontend/src/services/api.ts (createHandoff, confirmSubmission, listSubmissions)
  - frontend/src/components/complaint/HandoffActions.tsx (new), SubmissionStatusList.tsx (new), ComplaintPreview.tsx
  - frontend/src/components/dashboard/DashboardShell.tsx; tests HandoffFlow.test.tsx (new), ComplaintFlow.test.tsx, DashboardShell.test.tsx
Claude Code review fixes:
  - `window.open(url, '_blank', 'noopener,noreferrer')` always returns null per the HTML spec, so every successful open was reported as "browser blocked the new tab". Now opens with `'_blank'` and sets `opener = null`; blocked message only when open truly fails. Tests updated to assert both.
  - API client 503 branches used `errorMessage || friendly`, but errorMessage always had a "Server error (503)" placeholder, so friendly text was unreachable (one failing test). Added `friendlyMessage()` and applied to analysis, complaint-draft, handoff and submissions clients.
Commands run: `npm run typecheck`; `npm test`; `npm run build`
Results: typecheck 0 errors; Vitest 6 files, 68/68 passed; build passed (JS 297.41 kB).
Contract check: request bodies match; truthful statuses ("Compose opened — not sent yet", "You reported: sent", "Self-reported by you — not an official acknowledgement"); no token or compose URL in DOM.

Date/time: 2026-12-19T14:30:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M4.1 + M4.2 (backend)
Files changed:
  - backend/app/schemas/social.py (new), backend/app/services/social_draft.py (new)
  - backend/app/core/errors.py, backend/app/repositories/reports.py, backend/app/api/routes/reports.py
  - backend/tests/test_social_draft.py (new); API_CONTRACT.md, TASK.md, TEST_REPORT.md
Implementation summary:
  - `POST /reports/{id}/social-drafts` (X | FACEBOOK): separate `consent_public_sharing=true` required; needs a prior resident-reviewed summary/category (from complaint-draft). Template text, no model call, X ≤ 280 chars.
  - Privacy: contact values, landmark, emails, 7+ digit numbers, links and coordinates → `[removed]`; locality reduced to digit-free parts (fallback "Delhi"); reference never included; `image_included` always false.
  - Stores SOCIAL_READY submission, sets consent_public_sharing_at once, appends SOCIAL_DRAFT_READY event without post text. No publish endpoint; operator posts manually (M4.4/M4.5).
Commands run:
  - `AI_PROVIDER=mock python -m pytest -q tests/test_social_draft.py` → 20 passed
  - `AI_PROVIDER=mock python -m pytest -q` → 187 passed
Blockers/assumptions:
  - Name scrubbing only covers the resident's own stored contact name; other people's names in free text cannot be detected reliably — operator review (M4.4) is the control.
  - Live Supabase run of the endpoint not yet exercised.
TASK.md updated: yes (§0.1 now FE-4)
Next exact task: FE-4 (Antigravity) per §0.1. Then M5.2 backend test review and M5.3 end-to-end mock run.

Date/time: 2026-12-19T14:50:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified)
Task ID: FE-4 — M4.3 social post draft preview
Files changed (Antigravity):
  - frontend/src/types/social.ts (new); frontend/src/services/api.ts (createSocialDraft)
  - frontend/src/components/social/SocialShareSection.tsx (new); frontend/src/components/dashboard/DashboardShell.tsx
  - frontend/src/tests/SocialShareSection.test.tsx (new)
Claude Code review:
  - One failing test was a test bug: the forbidden-button regex matched the required "Copy post text" button. Tightened to action-verb buttons and added a "was posted/published" text check. No component change needed.
  - Verified: public consent unchecked by default and reset on platform change; request body exactly {platform, consent_public_sharing}; server text only; no image, no publish/post buttons, no social links; section only after a complaint draft; token only in header.
Commands run: npm run typecheck; npm test; npm run build
Results: typecheck 0 errors; Vitest 7 files, 81/81 passed; build passed (JS 308.92 kB).
Known UX gap: after a page refresh the analysis/draft are not restored automatically (lookup does not return them); resident clicks Analyse again (returns the saved result, no new model call) and re-prepares the draft. To be judged in the owner live test.
TASK.md updated: yes (section 0.1 now FE-5, waiting on owner live test)
Next exact task: owner live end-to-end checklist in section 0.1; then FE-5 fixes and M6 deployment prep.

Date/time: 2026-12-19T16:30:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M4.6 — authority contacts table, state/city routing, resident social posting
Owner decisions (2026-12-19): resident posts from own account (D-004 revised); Delhi coverage first, other states added as verified rows; CM Jan Sunwai kept as Delhi fallback; MCD portal dropped because complaints cannot be submitted there; MCD email/X/Facebook/Instagram supplied by owner from mcdonline.nic.in/portal.
Files changed:
  - supabase/migrations/0004_authority_contacts.sql (new: table + RLS, reports.state_code/city, submission contact columns, generic channels, Delhi seed)
  - backend/app/core/jurisdictions.py (new), backend/app/schemas/authority.py (new), backend/app/api/routes/jurisdictions.py (new)
  - backend/app/services/routing.py (rewritten), complaint_draft.py, handoff.py, social_draft.py (rewritten)
  - backend/app/schemas/complaint.py, handoff.py, social.py, report.py; backend/app/repositories/reports.py; backend/app/services/report_persistence.py, report_access.py
  - backend/app/api/routes/reports.py, backend/app/main.py, backend/app/core/settings.py (routing env vars removed), backend/.env.example
  - tests: contacts_fixture.py (new), test_routing.py (rewritten), test_jurisdictions_route.py (new), test_complaint_draft.py, test_handoff.py, test_social_draft.py, test_report_validation.py
  - API_CONTRACT.md, DECISIONS.md (D-004 revised, D-008, D-009, D-010), ROUTING_AND_SUBMISSION.md, DATA_MODEL.md, TASK.md, TEST_REPORT.md
Commands run: `AI_PROVIDER=mock python -m pytest -q` -> 193 passed
Breaking changes: complaint/handoff/submission/social payloads now use contact_id/authority_name/kind instead of channel enums. Frontend is out of date until FE-5; the backend needs migration 0004 before it starts (report reads select state_code/city).
Unverified: support-mcd@mcd.nic.in may be portal support rather than a complaints inbox (owner to confirm; set active=false if so). Live Supabase run not yet done. No contacts outside Delhi; none added from memory.
Next exact task: owner runs migration 0004 and restarts backend; Antigravity FE-5 per section 0.1.

Date/time: 2026-12-19T18:10:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified)
Task ID: FE-5 — state/city form, contact-based channels, resident social posting
Live check: migration 0004 applied by owner; `GET /api/v1/jurisdictions` -> {"states":[{"code":"DL","name":"Delhi","cities":[]}]}; health ready.
Review: no stale channel enums/operator wording; state list matches backend STATE_NAMES (36 codes); state_code/city sent only when filled; handoff body {contact_id, subject, body, user_approved}; X share opens one tab with opener severed + blocked fallback; FB/IG profile links from response only; status "Draft ready — you post it yourself". No fixes needed.
Commands run: npm run typecheck; npm test; npm run build
Results: typecheck 0 errors; Vitest 7 files, 82/82 passed; build passed (JS 315.67 kB).
Next exact task: owner Delhi live checklist (section 0.1, FE-6 WAITING).

Date/time: 2026-12-19T19:30:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M4.9 — optional Google sign-in (D-011)
Owner decisions (2026-12-19): Google sign-in via Supabase Auth; X keeps the free prefilled link. Social account OAuth rejected: Facebook API cannot post to personal profiles (publish_actions removed 2018), Instagram publishing needs a professional account and media (no text-only), X posting is pay-per-use (~$0.015/post per third-party sources, unverified on X's own page).
Files changed:
  - supabase/migrations/0005_user_accounts.sql (new: reports.user_id + index)
  - backend/app/core/auth.py (new), backend/app/api/routes/me.py (new)
  - backend/app/services/report_access.py (owner bypass of token/TTL only for the linked user), report_persistence.py (user_id), backend/app/repositories/reports.py (user_id column, list_by_user)
  - backend/app/api/routes/reports.py (optional bearer on create + all 8 report routes), backend/app/main.py (router, CORS Authorization header)
  - tests: test_auth.py (new), test_report_access.py, test_report_validation.py
  - frontend/.env.example (new), API_CONTRACT.md, DECISIONS.md (D-011), DATA_MODEL.md, TASK.md, TEST_REPORT.md
Commands run: `AI_PROVIDER=mock python -m pytest -q` -> 201 passed
Security notes: bearer verified per request via Supabase Auth `get_user` (no local JWT secret); token never logged/stored/returned; other users and anonymous reports stay denied with the generic 404; browser gets only the publishable key.
Unverified: live Google sign-in (needs owner setup and migration 0005).
Next exact task: owner runs migration 0005 and Google/Supabase setup; Antigravity FE-7 per section 0.1.

Date/time: 2026-12-19T20:15:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified/fixed)
Task ID: FE-7 — optional Google sign-in and My reports
Files changed (Antigravity): frontend/src/services/auth.ts (new), components/dashboard/MyReportsList.tsx (new), tests/AuthFlow.test.tsx (new); App.tsx, Header.tsx, DashboardShell.tsx, ReportSuccessCard.tsx, IncidentAnalysisSection.tsx, AssessmentReviewForm.tsx, ComplaintPreview.tsx, HandoffActions.tsx, SubmissionStatusList.tsx, SocialShareSection.tsx, services/api.ts, types/report.ts
Claude Code fixes:
  - Installed the approved `@supabase/supabase-js` (^2) — Antigravity could not run npm, so typecheck/build failed (package.json + package-lock.json updated).
  - AuthFlow test: sign-out was clicked while the button was still busy from the sign-in promise (test race) → wait until enabled.
  - AuthFlow test: description is rendered inside quotes in ReportDetailsCard → regex match instead of exact text.
Review: Supabase client used for sign-in only (no .from/.storage); bearer added only in services/api.ts to our API base; no token logging; AUTH_INVALID/AUTH_UNAVAILABLE mapped; token-or-signed-in guards in all report sections.
Commands run: npm install @supabase/supabase-js@^2; npm run typecheck; npm test; npm run build
Results: typecheck 0 errors; Vitest 8 files, 90/90 passed; build passed (Vite chunk-size warning only).
Not verified: live Google sign-in in the browser (owner).
Next exact task: Antigravity FE-8 (section 0.1); owner live Delhi + sign-in check.

Date/time: 2026-12-19T20:45:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified/fixed)
Task ID: FE-8 — one-tap social sharing
Files changed (Antigravity): frontend/src/components/social/shareCard.ts (new), SocialShareSection.tsx, DashboardShell.tsx, tests/SocialShareSection.test.tsx
Claude Code fixes (real-browser timing, not caught by mocked tests):
  - Facebook/Instagram: clipboard write started after window.open; Chrome rejects writes once the new tab takes focus ("Document is not focused"). Now the write starts first, the tab opens in the same tick, and the result is awaited after. Test asserts call order.
  - Phone share sheet: navigator.share was called after awaiting clipboard + canvas toBlob; Safari requires share directly in the tap. The card file is now pre-generated when the draft is ready, and share is called without prior awaits.
Review: share card draws only category, broad locality, verified handles and attribution (no photo/contact/reference/landmark/coordinates); one tab per click; AbortError silent; no posted/published claims.
Commands run: npm run typecheck; npm test; npm run build
Results: typecheck 0 errors; Vitest 8 files, 93/93 passed; build passed.
Not verified: real phone share sheet (Android Chrome / iPhone Safari) — owner.
Next exact task: owner live Delhi + sign-in + phone sharing check (section 0.1).

Date/time: 2026-12-19T21:15:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M4.13 — reverse geocoding for GPS autofill (D-012)
Owner decision (2026-12-19): OpenStreetMap Nominatim via the backend.
Files changed:
  - backend/app/services/geocoding.py (new), backend/app/schemas/geo.py (new), backend/app/api/routes/geo.py (new)
  - backend/app/core/settings.py (GEOCODER_USER_AGENT), backend/app/main.py, backend/requirements.txt (httpx now a runtime dependency), backend/.env.example
  - backend/tests/test_geocoding.py (new); API_CONTRACT.md, DECISIONS.md (D-012), TASK.md, TEST_REPORT.md
Behaviour: coordinates rounded to 3 decimals before leaving the server; in-memory LRU cache (1000); 1 request/second limiter; identifying User-Agent without personal email; postcode/road never returned; outside India -> nulls; upstream failure -> 503 GEOCODING_UNAVAILABLE.
Commands run: `AI_PROVIDER=mock python -m pytest -q` -> 216 passed
Not verified: live Nominatim call (tests use a fake fetch).
Next exact task: Antigravity FE-9 per section 0.1; owner live checklist still pending.

Date/time: 2026-12-19T21:45:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified/fixed)
Task ID: FE-9 — fill State / City / Locality from GPS
Files changed (Antigravity): frontend/src/components/report/LocationPicker.tsx, ReportForm.tsx, services/api.ts, types/jurisdiction.ts, tests/LocationGeocode.test.tsx (new)
Claude Code fix: two tests used getByRole('status') but ReportForm already has a submitting status region → gave the lookup region aria-label "Location lookup status" and queried by name.
Review: lookup only after GPS success; stale responses ignored via sequence ref; fills only empty fields, otherwise "Use this" suggestion; unknown state code ignored; outside-India and 503 messages; OSM disclosure + attribution shown.
Commands run: npm run typecheck; npm test; npm run build
Results: typecheck 0 errors; Vitest 9 files, 102/102 passed; build passed.
Next exact task: owner live Delhi checklist (section 0.1), then M6 deployment prep.

Date/time: 2026-12-19T22:30:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M4.15 — resident PDF copy of a report (D-013)
Owner decisions (2026-12-19): backend fpdf2; full report with photo; token never in the PDF; anonymous users get the key as a separate .txt.
Owner live result: FE-9 GPS autofill works.
Files changed: backend/app/services/report_pdf.py (new), backend/app/api/routes/reports.py (GET /{report_id}/pdf), backend/app/main.py (CORS exposes Content-Disposition), backend/requirements.txt (fpdf2>=2.8,<3), backend/tests/test_report_pdf.py (new); API_CONTRACT.md, DECISIONS.md, TASK.md, TEST_REPORT.md
Commands run: pip install "fpdf2>=2.8,<3" (2.9.0); `AI_PROVIDER=mock python -m pytest -q` -> 223 passed; rendered a sample PDF and checked it visually.
Not verified: live download against real Supabase storage.
Next exact task: Antigravity FE-10 (section 0.1).

Date/time: 2026-12-19T23:15:00+05:30
Agent/tool: Antigravity (implemented) + Claude Code (verified/fixed)
Task ID: FE-10 — PDF download + anonymous access-key .txt
Files changed (Antigravity): frontend/src/services/api.ts, components/report/ReportSuccessCard.tsx, components/dashboard/ReportDetailsCard.tsx, DashboardShell.tsx, tests/ReportForm.test.tsx, tests/ReportPdfAndKey.test.tsx (new)
Claude Code fixes:
  - Typecheck/build failed: CreateReportResponse.access_token was typed `string` but the backend returns null on replay → `string | null`; session stores '' for replays.
  - Object URLs were revoked in the same tick as click(), which can cancel downloads in Firefox/Safari → shared `triggerBlobDownload` helper revokes after 1 s; tests wait for revoke.
Review: token header or bearer only, never in URLs; .txt only when signed out with a token; key text says it expires 30 days after submission (matches backend); PDF content comes from the backend.
Commands run: npm run typecheck; npm test; npm run build
Results: typecheck 0 errors; Vitest 10 files, 108/108 passed; build passed.
Not verified: live PDF download in the browser (owner).
Next exact task: owner live check; then M6 deployment prep.

Date/time: 2026-12-19T23:45:00+05:30
Agent/tool: Claude Code (lead)
Task ID: M6.0 — deployment preparation (D-014)
Files changed: render.yaml (new), backend/.python-version (new), DEPLOYMENT.md, DECISIONS.md (D-014), TASK.md
Checks: uvicorn supports --proxy-headers/--forwarded-allow-ips; render.yaml parses (2 services); production build has no secret values (only the supabase-js "sb_secret_" prefix literal); git history contains only placeholders (sb_secret_REPLACE_ME, sb_secret_test-only); no real .env ever committed.
Not verified: Render build/runtime (owner deploys); free-plan memory headroom with ADK imported at startup.
Next exact task: owner M6.1–M6.4.

Date/time: 2026-12-20T00:15:00+05:30
Agent/tool: Claude Code (lead)
Task ID: FE-11 preparation — visual redesign brief
Owner decision (2026-12-19): "Civic field journal" theme (paper/ink/marigold, Fraunces + Inter), guided by MIT-licensed jakubkrehel/skills rules.
Files changed: frontend/package.json + package-lock.json (@fontsource-variable/fraunces, @fontsource-variable/inter; OFL-1.1, self-hosted so no Google Fonts requests); TASK.md (FE-11 in section 0.1).
Next exact task: Antigravity FE-11; owner continues M6 deployment.

## 7. Changelog

- 2026-12-20: FE-11 redesign brief READY; fonts installed.

- 2026-12-19: M6.0 deployment config ready (Render Blueprint, D-014).

- 2026-12-19: FE-10 verified (PDF + access-key .txt); section 0.1 waiting on owner.

- 2026-12-19: M4.15 PDF backend (D-013); section 0.1 -> FE-10 READY.

- 2026-12-19: FE-9 verified (GPS autofill); section 0.1 waiting on owner live check.

- 2026-12-19: M4.13 reverse geocoding backend (D-012); section 0.1 -> FE-9 READY.

- 2026-12-19: FE-8 verified with two timing fixes; section 0.1 waiting on owner live check.

- 2026-12-19: FE-7 verified (sign-in UI + My reports); FE-8 READY.

- 2026-12-19: FE-8 (one-tap social sharing) queued in section 0.1 after FE-7.

- 2026-12-19: M4.9 optional Google sign-in backend (D-011); section 0.1 -> FE-7 READY.

- 2026-12-19: FE-5 verified; migration 0004 live; section 0.1 -> FE-6 (waiting on Delhi live test).

- 2026-12-19: M4.6 authority contacts table + state/city routing + resident social posting (backend); section 0.1 -> FE-5 READY.

- 2026-12-19: FE-4 verified (M4.3); MVP flow code-complete; section 0.1 -> FE-5 (waiting on owner live test).

- 2026-12-19: FE-3 verified (M3 complete); M4.1/M4.2 backend done; §0.1 → FE-4.
- 2026-12-19: M3.3 (FE-2), M3.4, M3.5 and M3.6 backend done; §0.1 → FE-3.
- 2026-12-19: Codex removed; Claude Code is lead/backend. M0.6, M3.1, M3.2 done.
- 2026-11-08 v1: initial doc pack.
- 2026-11-08 v2: Supabase Free DB/private storage, public social draft workflow, Cloudflare Pages + Render Free demo, optional Cloud Run, owner spoon-fed setup guide and context recovery updates.
