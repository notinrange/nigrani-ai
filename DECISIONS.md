# Architecture Decisions (ADR-lite)

## Accepted decisions

### D-001 — Single modular app
React/Vite frontend + FastAPI backend. No microservices.

### D-002 — ADK + Gemini
One ADK root agent backed by Gemini. Mock mode default. No multi-agent swarm.

### D-003 — Supabase Free for MVP database/storage
Supabase-managed PostgreSQL and private Storage bucket in Mumbai (`ap-south-1`). RLS enabled; backend-only secret key. Owner executes SQL migration in Supabase SQL Editor. Avoid separate Render Postgres due 30-day free database expiry.

### D-004 — Public social posts are draft/manual
Nigrani AI can prepare X/Facebook copy after separate resident consent. Human operator reviews and publishes manually from official Nigrani AI account. No API posting in MVP.

### D-005 — Complaint submission is resident-controlled
Gmail compose and official portals open for resident manual action. No automatic SMTP or portal automation.

### D-006 — Free deployment first
Cloudflare Pages + Render Free + Supabase Free for the first demo. Cloud Run is optional if billing/credits are available and owner accepts cost exposure.

### D-007 — Jev/TypeSafe disabled by default
Exact provider identity/API schema not yet verified. Do not invent.

## Open decisions / blockers

- Confirm official complaint recipient/config from current CPCB guidance before production enablement.
- Confirm current CPCB social handles from official profile links before mentioning/tagging.
- Confirm TypeSafe/Jev docs if integration is later required.
- Select operator authentication implementation before public launch.
- Agree evidence retention/deletion duration before public launch.
