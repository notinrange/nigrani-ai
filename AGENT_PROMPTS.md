# Copy/Paste Agent Prompts

## Initial repository inspection — Codex

```text
Read AGENTS.md, TASK.md, START_HERE.md and the backend skill. Inspect the repository tree and Git status. Do not code yet. Report the first incomplete backend task, missing prerequisites, exact local commands and any mismatch between docs and files. Do not ask me to paste secrets.
```

## Initial repository inspection — Antigravity

```text
Read AGENTS.md, TASK.md, START_HERE.md and the frontend skill. Inspect the repository and current frontend. Do not code yet. Propose the smallest frontend task that fits the current API contract. Do not touch backend, shared docs or secrets.
```

## Context recovery

```text
Read AGENTS.md and TASK.md first. Verify the repository state and Git diff; never rely on old chat memory. Read only the relevant skill and docs. Continue exactly one incomplete task. Do not invent APIs or broaden scope. Run relevant tests and update TASK.md with exact evidence and next task.
```

## Backend: Supabase foundation

```text
Read AGENTS.md, TASK.md, START_HERE.md, ARCHITECTURE.md, DATA_MODEL.md and backend skill. Implement M0.1-M0.4 only: FastAPI skeleton, settings, health endpoint, Supabase Python client adapter, SQL migration, private bucket instructions, RLS enabled with no public policies, mock repository tests. Use current official Supabase Python docs and current API key naming. Never expose `SUPABASE_SECRET_KEY`. Do not add Gemini/Jev/social/portal calls. Update TASK.md.
```

## Frontend: report intake UI

```text
Read AGENTS.md, TASK.md, PROJECT_BRIEF.md, API_CONTRACT.md and frontend skill. Implement the report intake UI only. Mobile-first, accessible, realistic loading/error states. Follow API_CONTRACT.md exactly. Do not create Supabase client, don't expose keys, don't fake successful uploads, do not edit backend files. Run npm build/typecheck and update TASK.md.
```

## Backend: Gemini + ADK

```text
Read AI_BEHAVIOUR.md and backend skill. Verify current installed Google ADK package version and official Python docs before writing imports. Implement one root agent behind IncidentAnalysisProvider, strict Pydantic schema, mock provider default, timeouts, one bounded retry and tests. No multi-agent swarm; no Jev; no automatic external actions. Update TASK.md.
```

## Backend: complaint + social drafts

```text
Read API_CONTRACT.md, ROUTING_AND_SUBMISSION.md, SECURITY_PRIVACY.md and TASK.md. Implement deterministic route rules, editable complaint draft, Gmail compose URL (manual send only), guided official portals (manual submission only), and X/Facebook post draft (manual publication only). Public sharing requires separate unchecked-by-default consent. Strip PII/exact GPS/identifiable third-party details. Never auto-email or auto-post. Add state/consent tests and update TASK.md.
```

## Frontend: complaint/social UX

```text
Read frontend skill, API_CONTRACT.md, ROUTING_AND_SUBMISSION.md and TASK.md. Implement complaint preview, channel chooser, portal guidance, social preview and separate public-sharing consent. Provide copy/download actions; no auto-publish. Clearly distinguish compose opened, manually published, user-confirmed sent and official acknowledgement. Do not expose contact data. Run checks and update TASK.md.
```
