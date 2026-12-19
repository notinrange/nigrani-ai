# Architecture Decisions (ADR-lite)

## Accepted decisions

### D-001 — Single modular app
React/Vite frontend + FastAPI backend. No microservices.

### D-002 — ADK + Gemini
One ADK root agent backed by Gemini. Mock mode default. No multi-agent swarm.

### D-003 — Supabase Free for MVP database/storage
Supabase-managed PostgreSQL and private Storage bucket in Mumbai (`ap-south-1`). RLS enabled; backend-only secret key. Owner executes SQL migration in Supabase SQL Editor. Avoid separate Render Postgres due 30-day free database expiry.

### D-004 — Public social posts are drafted by Nigrani AI and posted by the resident (revised 2026-12-19)
Nigrani AI prepares privacy-filtered X/Facebook/Instagram text after separate public-sharing consent, tagging only verified authority handles. The resident posts it from their **own** account: X opens with text prefilled via the share intent and the resident presses Post; Facebook/Instagram allow no prefilled text, so the resident copies the text and opens the authority page. No API posting and no auto-posting. Several tabs are never opened at once. (Superseded: operator posting from the Nigrani AI account.) Owner decision 2026-12-19.

### D-005 — Complaint submission is resident-controlled
Gmail compose and official portals open for resident manual action. No automatic SMTP or portal automation.

### D-006 — Free deployment first
Cloudflare Pages + Render Free + Supabase Free for the first demo. Cloud Run is optional if billing/credits are available and owner accepts cost exposure.

### D-007 — Jev/TypeSafe disabled by default
Exact provider identity/API schema not yet verified. Do not invent.

### D-008 — Authority contacts live in a database table (2026-12-19)
Complaint emails, portals and social handles are rows in Supabase `authority_contacts` (migration 0004), not environment variables. Each row records state, optional city, authority, channel, value, handled categories, priority, `source_url`, `verified_at` and `active`. Only active rows with a verified date are offered. Every row must come from the authority's own official website; never from memory, blogs or model output. Coverage starts with Delhi; other states/cities are added as rows once verified.

### D-009 — Routing by state/city and resident-confirmed category (2026-12-19)
Reports carry optional `state_code`/`city`. Backend rules pick the recipient from table rows for that area (city > state > national) matching the resident-confirmed category. AI suggests a category only; it never chooses a recipient. Jev/TypeSafe stays out of routing (D-007).

### D-010 — MCD complaints by email, not portal (2026-12-19)
Complaints cannot be submitted on mcdonline.nic.in, so MCD is an email channel (`support-mcd@mcd.nic.in`, listed on the MCD portal). Owner to confirm the inbox accepts civic complaints; deactivate the row if not. CM Jan Sunwai stays as a Delhi guided-portal fallback.

### D-011 — Optional Google sign-in via Supabase Auth (2026-12-19)
Residents can sign in with Google (Supabase Auth, PKCE) so reports are linked to their account and can be reopened without the report token. Anonymous reporting stays available. The browser uses the Supabase **publishable** key only for sign-in (it is designed to be public; all tables keep RLS on with no policies, so it cannot read data). All data access still goes through FastAPI with the backend secret key. Frontend dependency `@supabase/supabase-js` approved for this. Social account connection was considered and rejected: Facebook/Instagram APIs cannot post to personal accounts, and X posting is paid per post; X keeps the free prefilled link (owner decision 2026-12-19).

### D-012 — GPS to state/city/locality via OpenStreetMap Nominatim (2026-12-19)
After the resident taps "Use my location", the backend reverse-geocodes the point with the free Nominatim service to prefill state, city and locality. Coordinates are rounded to ~110 m server-side, never logged or stored by the lookup, cached in memory, rate-limited to 1 request/second with an identifying User-Agent (no personal email), and the UI shows "© OpenStreetMap contributors". The suggestion is editable and never overrides what the resident typed. Fine for the demo; heavier production use needs a self-hosted Nominatim or a paid provider (owner decision 2026-12-19).

### D-013 — Resident PDF copy via backend fpdf2 (2026-12-19)
The owner approved `fpdf2` (LGPL-3.0, pure Python) so the backend can build a downloadable PDF of the resident's own report, including their photo. The PDF never contains the access token; anonymous residents instead get a separate `.txt` file with the reference and key, generated in the browser. Signed-in owners download without a token. Known limit: core PDF fonts are Latin-1, so Devanagari text shows as `?` until a Unicode font is bundled.

### D-014 — Host frontend and backend together on Render via a Blueprint (2026-12-19)
Supersedes the Cloudflare Pages part of the hosting decision for the first public demo. One `render.yaml` creates the FastAPI web service (free plan, Singapore, closest free region to the Mumbai Supabase project) and the static frontend, so the owner manages one dashboard and redeploys both with a push. Secrets are `sync: false` values typed into Render, never committed. The API runs uvicorn with proxy headers so the access throttle sees real client addresses (a client can spoof X-Forwarded-For to dodge the throttle; acceptable for the demo). Free-plan limits apply: the API sleeps after 15 idle minutes and the first request can take about a minute. Cloudflare Pages remains a valid alternative for the frontend.

## Open decisions / blockers

- Confirm official complaint recipient/config from current CPCB guidance before production enablement.
- Confirm current CPCB social handles from official profile links before mentioning/tagging.
- Confirm TypeSafe/Jev docs if integration is later required.
- Select operator authentication implementation before public launch.
- Agree evidence retention/deletion duration before public launch.
