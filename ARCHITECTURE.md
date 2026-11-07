# Architecture — Nigrani AI MVP

## Chosen architecture

A single React SPA, one FastAPI application and Supabase-managed PostgreSQL/Storage. No microservices.

```text
Resident Browser
  React + TypeScript + Vite
       |
       | HTTPS / JSON / multipart
       v
FastAPI (Render Free demo; Cloud Run optional)
  |-- Report API + validation
  |-- SupabaseRepository
  |-- SupabaseStorageProvider (private bucket)
  |-- IncidentAnalysisProvider
  |     |-- Mock provider (default)
  |     `-- Google ADK root agent -> Gemini API
  |-- RoutingService (deterministic)
  |-- ComplaintDraftService
  |-- SocialPostDraftService (manual publishing only)
  `-- Event/Submission tracking
       |
       v
Supabase
  |-- PostgreSQL tables
  `-- Private Storage: incident-evidence
```

## Component responsibilities

### Frontend

- Capture photo, description, locality, optional landmark/coordinates and consents.
- Display report and model assessment for resident correction.
- Display complaint draft and reporting destination.
- Open Gmail compose URL or official portal in a new tab.
- Create/view a social post draft; do not publish automatically.
- Display only truthful event states and the user's own report detail.
- Never call Gemini, Jev, DB or Supabase Storage directly.

### FastAPI backend

- Validate request/file bytes, file dimensions, type and limits.
- Generate opaque report and storage identifiers.
- Store report metadata through Supabase server-side client.
- Upload/download evidence through private Supabase Storage.
- Invoke mock or ADK/Gemini analysis.
- Validate model response with Pydantic.
- Route using backend-owned allowlisted configuration.
- Build complaint/social drafts; store approvals and handoffs as events.
- Return only fields required by the current user/session.

### Supabase

- PostgreSQL is system of record.
- Storage holds original evidence in a private bucket.
- Database tables have RLS enabled. Since only backend uses the Supabase secret key, no browser policies are required for MVP; no public Data API read/write grants/policies should be created.
- The Supabase secret key bypasses RLS. Backend must authorise every operation and never expose this key.

### AI

- One ADK root agent. No multi-agent system.
- Gemini can describe visible content, classify likely incident type, state confidence band and draft concise factual language.
- Backend route rules select suggested channels. The model never emits arbitrary recipient addresses or API destinations.
- `AI_PROVIDER=mock` default; Gemini feature flag enabled only after basic product flow works.

## Data flow

1. `POST /reports` receives multipart fields + image.
2. Backend validates and uploads image to private bucket.
3. Backend stores report, `report_events` row and a secure opaque access token hash; returns report reference and access token once.
4. `POST /reports/{id}/analyze` fetches image bytes via storage, calls provider, validates schema and stores analysis.
5. Resident reviews/corrects category and description.
6. `POST /reports/{id}/complaint-draft` creates editable factual draft.
7. User approves chosen private handoff; backend returns prefilled Gmail compose URL or official portal URL plus copy text.
8. Separate public-sharing consent allows a social draft record. Operator manually publishes; then records post URL.

## API and storage boundaries

- Supabase service role/secret key exists only in backend environment.
- Supabase bucket is private; use short-lived signed URLs only when necessary.
- Never expose raw private storage object keys as public links.
- No image file persisted on Render local disk beyond request temp handling.
- Keep DB/storage region consistent where possible; choose Supabase Mumbai `ap-south-1` for Delhi pilot.

## Deployment topology

Default zero-budget demo:
- Cloudflare Pages: static Vite frontend.
- Render Free Web Service: FastAPI backend.
- Supabase Free: database/storage.

Google Cloud alternative:
- Cloud Run in `asia-south1` or `asia-south2`, request-based billing, scale-to-zero, max instances 1 for demo. Requires billing account; overages can be charged.

## Explicitly excluded

No Redis, Kafka, Celery, vector DB, RAG, Kubernetes, realtime subscriptions, cron scheduler, SMTP provider, social posting API or government API in the first MVP.
