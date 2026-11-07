# Shared Agent Instructions — Nigrani AI

## Before every task

1. Read `TASK.md` and `START_HERE.md` sections relevant to the task.
2. Read the skill for your role.
3. Inspect the repository and current Git diff before editing.
4. Read only relevant supporting docs. Never infer source-of-truth details from chat history.

## Scope discipline

- This is a low-cost Buildathon MVP. Implement one task ID at a time.
- Do not add extra frameworks, infrastructure, agents, queues or paid services without explicit owner approval.
- Do not integrate Jev/TypeSafe until official docs and exact request/response schema are provided.
- Default `AI_PROVIDER=mock`; use Gemini only for deliberate, limited test calls.
- Supabase is the chosen managed Postgres + private evidence storage. Do not add local or Render Postgres unless owner changes this decision.
- All DB/storage operations happen through FastAPI backend. Frontend never receives Supabase secret key.

## Safety and product truth

- Nigrani AI is an independent citizen reporting assistant; do not imply government affiliation or endorsement.
- AI can describe visible evidence and uncertainty; it cannot prove pollutant, source, legal violation, culprit, AQI or health harm from a photo.
- Keep deterministic authority routing in backend configuration/rules, not model-generated email recipients.
- CPCB email and official portal destinations must be verified before enabling in production.
- Resident manually sends/submits email/portal complaint. Compose opened != sent; portal opened != submitted.
- Social posting is manual in MVP. Generate draft; require separate explicit public-sharing consent; operator reviews/publishes from Nigrani AI's own account. Never auto-post.
- Public post must not expose resident PII, exact home coordinates, faces, number plates or private details.
- Do not identify people in photos. Blur/redact before public sharing if needed; if this cannot be done reliably, don't publish the image.

## Security and costs

- Never print, commit or expose secrets. No keys in prompts or `VITE_` variables.
- Supabase `sb_secret_...` is backend-only and bypasses RLS. Legacy `service_role` is also backend-only.
- Use private Supabase Storage bucket. Never store incident evidence on ephemeral Render filesystem.
- Add upload size/type validation and abuse controls. Do not expose a public all-reports dashboard.
- Use only mock AI in automated tests. Never send PII or full report metadata to the model unnecessarily.
- Do not enable paid credits/overage, Cloud Run, API upgrades or social APIs without owner approval.

## Implementation standards

- Follow `API_CONTRACT.md`; do not invent endpoints or fields.
- Pydantic schemas for external/model inputs and outputs.
- TypeScript strict mode; Python type hints.
- No giant files/components; keep service boundaries clear.
- Add tests for new behavior and failure paths.
- Update docs and `TASK.md` with actual files, commands and results before finishing.
- If a decision is unclear, document the blocker and ask one precise question rather than fabricating an API/authority fact.

## End-of-task response

Report task ID, files changed, exact commands run, test/build outcomes, unverified assumptions, and next task ID. Do not claim tests passed unless you ran them.
