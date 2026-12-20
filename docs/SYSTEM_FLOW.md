# Nigrani AI — end-to-end system flow

This document explains how every part of Nigrani AI works, from the moment a resident opens the site to the PDF they download. File paths point to where each step happens in the code. Diagrams use Mermaid, which GitHub renders.

---

## 0. The big picture

```mermaid
flowchart LR
  R[Resident's browser] -->|loads static files| WEB[nigrani-ai-web<br/>Render static site]
  R -->|REST calls /api/v1| API[nigrani-ai-api<br/>FastAPI on Render]
  R -->|Google sign-in only| AUTH[Supabase Auth]
  API --> DB[(Supabase Postgres)]
  API --> BUCKET[(Private bucket<br/>incident-evidence)]
  API --> ADK[ADK IncidentAnalysisAgent] --> GEM[Gemini 3.5 Flash-Lite]
  API --> OSM[OpenStreetMap Nominatim]
  R -.->|resident presses Send/Post| EXT[Gmail / official portal / X / Facebook / Instagram]
```

**Rules that hold in every flow**
- The browser talks only to our API, plus Supabase Auth for sign-in. It never reads the database or storage directly.
- The API uses the backend-only Supabase **secret** key. The browser holds only the **publishable** key.
- The AI **describes**; rules **decide**. The model never chooses a recipient.
- Nigrani never sends an email, submits a portal form or publishes a post. The resident always presses the final button.

**Where things live**
| Layer | Folder |
|---|---|
| Routes (HTTP) | `backend/app/api/routes/` (`reports.py`, `geo.py`, `jurisdictions.py`, `me.py`, `health.py`) |
| Business logic | `backend/app/services/` |
| Database access | `backend/app/repositories/reports.py` |
| Storage access | `backend/app/storage/evidence.py` |
| AI | `backend/app/agents/incident_analysis.py`, `backend/app/providers/` |
| Request/response models | `backend/app/schemas/` |
| Frontend API client | `frontend/src/services/api.ts` |
| Frontend screens | `frontend/src/components/{landing,report,dashboard,analysis,complaint,social}` |
| Database schema | `supabase/migrations/0001`–`0005` |

---

## 1. Report status lifecycle

```mermaid
stateDiagram-v2
  [*] --> RECEIVED: POST /reports
  RECEIVED --> NEEDS_REVIEW: AI analysis completed
  NEEDS_REVIEW --> DRAFT_READY: resident confirms → complaint draft
  DRAFT_READY --> DRAFT_READY: handoff opened / resident confirms sent
```

Handoff (Gmail or portal) is only allowed when the report is `DRAFT_READY`. Each complaint channel has its own status, tracked separately in `report_submissions`:

```text
COMPOSE_OPENED (email)  ──resident says "I sent it"──▶ USER_CONFIRMED_SENT
PORTAL_OPENED  (portal) ──resident says "I submitted"─▶ USER_CONFIRMED_SUBMITTED
```

"Opened" never means "sent". "Confirmed" means the resident *reported* it, not that the authority acknowledged it.

---

## 2. Report intake: `POST /api/v1/reports`

```mermaid
sequenceDiagram
  participant B as Browser (ReportForm)
  participant A as FastAPI
  participant S as Private bucket
  participant D as Postgres
  B->>A: multipart form + photo + Idempotency-Key (+ Bearer if signed in)
  A->>A: validate fields (Pydantic) and image bytes (Pillow)
  A->>D: same Idempotency-Key seen before?
  alt replay with same payload
    D-->>A: existing report
    A-->>B: same reference, access_token = null (never repeated)
  else new
    A->>S: upload photo under an unguessable key
    A->>D: insert report (token stored as SHA-256 hash only)
    A-->>B: report_id, reference, access_token (shown once)
  end
```

**Inputs** (`backend/app/api/routes/reports.py`, `backend/app/schemas/report.py`)
- Required: photo, `description` (at least 10 characters), `locality`, `consent_ai_processing=true` (rejected otherwise).
- Optional: `landmark`, `latitude`/`longitude`, `state_code` (one of 36 states/UTs), `city`, contact name/email/phone, `include_contact_in_complaint` (default false).

**Image validation** (`backend/app/services/image_validation.py`)
- Checks the file's actual content, ignoring the browser-supplied type and name. Accepts only JPEG, PNG and WebP.
- Limited to 8 MB and 20 megapixels. Oversized "decompression bomb" images are rejected. `verify()` runs, then the image is fully decoded before it's accepted.

**Access token** (`backend/app/core/tokens.py`)
- `secrets.token_urlsafe(32)` (256 bits) is returned once. Only its SHA-256 hash is stored.
- If the resident is signed in, the report also stores `user_id` and appears under **My reports**.

**Idempotency** (`backend/app/services/report_persistence.py`)
- The same key and the same payload replay the original report. The same key with a different payload is a conflict. A retry never creates a duplicate or reveals the token again.

---

## 3. Opening a report: token or sign-in

Every report route accepts **either**:
1. `X-Report-Access-Token: <token>` (anonymous residents), or
2. `Authorization: Bearer <Supabase token>` (a signed-in owner).

```text
request → throttle check (per client address) → token or user present?
        → load report → token hash matches and isn't expired (30 days)
                         OR the signed-in user owns the report
        → otherwise a generic 404 (doesn't reveal whether the report exists) + failure recorded
```

- `backend/app/services/report_access.py` (`_authorize_report_row`) is the single authorization check used by every service.
- `backend/app/core/auth.py` verifies the Supabase token on each request (`client.auth.get_user`) and keeps track of the signed-in owner for that request (`acting_as`).
- Behind Render's proxy, uvicorn runs with `--proxy-headers`, so the throttle sees each visitor's real address.
- Photos are returned as **signed URLs that expire after 5 minutes**, never as public links.

**Frontend:** tokens and the login are sent only in request headers, never in URLs, logs or the PDF. The client is in `frontend/src/services/api.ts`.

---

## 4. GPS autofill: `GET /api/v1/geo/reverse`

```mermaid
sequenceDiagram
  participant B as Browser (LocationPicker)
  participant A as FastAPI
  participant O as OpenStreetMap Nominatim
  B->>B: resident taps "Fetch Current GPS Pin" (browser asks permission)
  B->>A: lat, lon
  A->>A: round to 3 decimals (~110 m), check cache
  A->>O: one request/second max, identifying User-Agent
  O-->>A: address
  A-->>B: state_code, city, locality (no postcode/road) + attribution
  B->>B: fill ONLY empty fields; otherwise offer "Use this"
```

- `backend/app/services/geocoding.py`. Coordinates are never logged or stored by this lookup. Outside India, all fields come back empty. If OpenStreetMap is down, the API returns `503 GEOCODING_UNAVAILABLE` and the resident types the location in.
- The frontend ignores late answers if the resident taps again or removes the location.

---

## 5. AI analysis with Google ADK: `POST /api/v1/reports/{id}/analysis`

```mermaid
sequenceDiagram
  participant B as Browser
  participant A as FastAPI (report_analysis.py)
  participant L as In-flight lock + DB claim
  participant S as Private bucket
  participant P as Provider (mock | adk_gemini)
  participant G as Gemini via ADK Runner
  B->>A: analyse (token or Bearer)
  A->>A: authorize
  A->>L: already analysed or in progress?
  alt completed before
    L-->>A: saved result
    A-->>B: saved result (no model call)
  else first time
    A->>S: download photo bytes
    A->>P: photo + description + locality + landmark only
    P->>G: Runner.run_async (session per report, 30 s timeout, 1 retry)
    G-->>P: JSON shaped by output_schema
    P-->>A: strict Pydantic validation (extra fields forbidden)
    A->>A: save result + provider, model, prompt_version, schema_version
    A->>A: report status → NEEDS_REVIEW
    A-->>B: assessment (requires_human_review = true)
  end
```

**The agent** (`backend/app/agents/incident_analysis.py`)
- One ADK `Agent` named `IncidentAnalysisAgent`, using ADK's `Gemini` model wrapper (`gemini-3.5-flash-lite`).
- Its fixed instruction says: describe only visible evidence; never claim a pollutant, source, culprit, legal violation, AQI or health effect.
- An `output_schema` forces structured JSON.

**Running it** (`backend/app/providers/gemini_adk.py`)
- ADK `Runner` + `InMemorySessionService`; a new session per report.
- The photo is sent inline with `types.Part.from_bytes`. It's never made public for the model.
- `asyncio.wait_for(..., timeout=30)`, with one retry on temporary errors only.

**Choosing the provider** (`backend/app/providers/factory.py`): `AI_PROVIDER=mock` uses a fixed sample result (the default, and the only provider used in tests). `AI_PROVIDER=adk_gemini` uses the real ADK agent.

**The result** (`backend/app/schemas/analysis.py`)
| Field | Rule |
|---|---|
| `incident_category` | garbage_accumulation, suspected_open_waste_burning, visible_smoke_or_haze, sewage_or_stagnant_water, construction_dust_or_debris, other, unclear |
| `factual_summary` | Short, cautious description |
| `visual_observations`, `visible_evidence`, `uncertainties` | 1–20 items each |
| `confidence_level` | low / medium / high / unknown (never a percentage) |
| `requires_human_review` | Always true |

**What the model never receives:** contact details, tokens or their hashes, storage paths, signed URLs or exact GPS.

**At most one model call per report:** a lock per report inside the API process, plus a claim row in the database across processes. A failed run is marked failed and can be retried.

---

## 6. Human review, routing and the complaint draft: `POST /api/v1/reports/{id}/complaint-draft`

```mermaid
flowchart TD
  A[Resident edits AI result<br/>AssessmentReviewForm] -->|reviewed_category, reviewed_summary,<br/>human_confirmed=true, include_coordinates| B[complaint_draft.py]
  B --> C{human_confirmed?}
  C -- no --> X[422 rejected]
  C -- yes --> D[load contacts for report's state + national]
  D --> E[routing.py: filter by category,<br/>active + verified rows only]
  E --> F[most local wins: city > state > national<br/>then priority, then email before portal]
  F --> G[editable subject + body<br/>+ channel options + recommended one]
  G --> H[status → DRAFT_READY, timeline event]
```

**Contacts table** (`authority_contacts`, migration `0004`)
- Each row holds: state, optional city, authority name, channel (EMAIL / PORTAL / X / FACEBOOK / INSTAGRAM), value, handle, categories handled, priority, `source_url` (the official website it came from), `verified_at` and `active`.
- Only active rows with a verification date are used, and contacts are never added from memory.
- Delhi today: **MCD** handles garbage (by email, plus X/Facebook/Instagram handles). **CM Jan Sunwai** is the portal for sewage, construction and other categories.

**Routing** (`backend/app/services/routing.py`): this step is purely rule-based. If nothing matches, or the category is unclear, the route is `NEEDS_MANUAL_REVIEW` with no suggested destination, and the resident picks one.

**The draft** contains the resident's reviewed summary, locality, city and state, and coordinates only if `include_coordinates=true`. Contact details are included only if the resident chose that at intake.

---

## 7. Handoff and confirmation

**Handoff:** `POST /reports/{id}/handoff` with `contact_id`, the edited `subject`/`body` and `user_approved=true`.
- The contact must belong to the report's area and be an EMAIL or PORTAL row.
- **Email:** returns a Gmail compose URL (`mail.google.com/...view=cm&to=&su=&body=`) plus a `mailto:` fallback. Status `COMPOSE_OPENED`.
- **Portal:** returns the official URL plus copy-ready text. Status `PORTAL_OPENED`.
- Response fields: `compose_url`, `fallback_url`, `official_url`, `copy_text`, `attachment_instruction` (the resident attaches the photo themselves) and `next_step`.

**Confirmation:** `POST /reports/{id}/submission-confirmation` with `submission_id` and an optional `acknowledgement_reference` (the complaint number the portal gave the resident).
- This sets `USER_CONFIRMED_SENT` / `USER_CONFIRMED_SUBMITTED`, labelled as **self-reported**.

**Status list:** `GET /reports/{id}/submissions` returns safe per-channel statuses, without recipient or complaint text.

`backend/app/services/handoff.py`; frontend `components/complaint/HandoffActions.tsx`, `SubmissionStatusList.tsx`.

---

## 8. Public awareness post: `POST /api/v1/reports/{id}/social-drafts`

```text
resident picks X / Facebook / Instagram + ticks separate public consent
  → backend builds text from the reviewed category + a broad area only
  → removes: resident's name/phone/email, landmark, links, coordinates, long numbers
  → tags at most 2 verified, category-matching authority handles (e.g. @MCD_Delhi)
  → returns text + share_url (X only) + privacy notes; status SOCIAL_READY
```

**Frontend** (`components/social/SocialShareSection.tsx`, `shareCard.ts`)
- **X:** opens `x.com/intent/tweet?text=...` in one new tab, and the resident presses Post.
- **Facebook/Instagram:** copies the text first, then opens the authority's page, and the resident pastes.
- **Phone share sheet:** `navigator.share` with a 1080×1080 card drawn in the browser. The card shows the category, broad area, handles and "via Nigrani AI", **never the resident's photo**.
- No API posting and no auto-posting. The consent box starts unticked and resets when the platform changes.

---

## 9. PDF copy and access key

**PDF:** `GET /reports/{id}/pdf` (`backend/app/services/report_pdf.py`, using fpdf2).
- Authorization comes first, then assembly.
- Contents: reference, submission time (IST), status, area, description, the photo **re-saved without metadata (EXIF/GPS removed)**, the AI assessment with its caution note, truthful handoff statuses and the disclaimer.
- It never contains the access token, the report UUID, contact details or storage paths.
- Served with `Content-Disposition: attachment` and `Cache-Control: no-store`.

**Access key `.txt`:** created entirely in the browser, only for anonymous residents, right after submission. It holds the reference, the key, a "keep private" warning and the 30-day expiry. Signed-in residents don't get it.

---

## 10. Optional Google sign-in

```text
"Sign in with Google" → Supabase Auth (Google OAuth) → back to the site with a session
  → frontend sends Authorization: Bearer <token> to our API only
  → API verifies the token with Supabase on each request
  → new reports store user_id; GET /me/reports lists them
  → owners open their own reports without an access token; sign-out clears the opened report
```

The Google client secret lives only in Supabase. The frontend uses the Supabase client for sign-in only, never for data.

---

## 11. Data model

| Table | Holds |
|---|---|
| `reports` | Description, area, optional coordinates and contact details, token hash, image key, status, idempotency data, `user_id` |
| `report_events` | Safe timeline events (no personal data) |
| `incident_analyses` | Validated AI result, provider, model, prompt and schema versions, status |
| `report_submissions` | Per-channel handoffs, statuses, the resident's complaint number, contact used |
| `authority_contacts` | The verified routing table |

RLS is **on** for all tables with **no public policies**, so only the backend's secret key can access data.

---

## 12. When things fail

| Situation | What happens |
|---|---|
| Missing token, wrong token or someone else's report | `401` (missing) or a generic `404`. Repeated failures are throttled. |
| Bad image, wrong type or oversized upload | `422` (corrupt), `415` (unsupported type) or `413` (too large) with a clear message; nothing is stored |
| Gemini timeout or error | One retry, then a safe error; the analysis is marked failed and can be retried |
| Model returns an invalid shape | Rejected by Pydantic; nothing partial is shown |
| OpenStreetMap down | `503 GEOCODING_UNAVAILABLE`; the resident types the location |
| PDF photo can't be read | The PDF is still produced, without the photo |
| No matching contact | `NEEDS_MANUAL_REVIEW`; the resident chooses |
| Popup blocked | A fallback link appears in the page |
| Free host asleep | The first request takes about a minute |

---

## 13. Deployment and configuration

- `render.yaml` defines both services: the API (Python 3.13, free plan, Singapore, health check `/api/v1/health`) and the web static site (Node 22, SPA rewrite, security headers). Pushing to `main` redeploys both.
- Secrets are typed into the Render dashboard (`sync: false`), never committed: `SUPABASE_URL`, `SUPABASE_SECRET_KEY`, `CORS_ORIGINS`, `GOOGLE_API_KEY`, and on the web side `VITE_API_BASE_URL`, `VITE_SUPABASE_URL`, `VITE_SUPABASE_PUBLISHABLE_KEY`.
- In production, API docs are off and CORS allows only the live site.
- Switching AI: set `AI_PROVIDER=adk_gemini` plus `GOOGLE_API_KEY` on the API service. Set it back to `mock` to save quota; saved analyses stay.

## 14. Testing

- Backend: `AI_PROVIDER=mock python -m pytest -q`. 223 tests covering validation, authorization, idempotency, analysis persistence and replay, routing, handoff, social privacy filtering, PDF content, geocoding and HTTP error envelopes.
- Frontend: `npm run typecheck && npm test && npm run build`. 108 Vitest + React Testing Library tests covering form gating, API request shapes, token-never-in-URL checks, the sign-in flow, sharing, downloads and GPS autofill.
- Automated tests never call Gemini.
