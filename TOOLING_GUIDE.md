# Tooling Guide — Antigravity + Codex

## Ownership

| Tool | Owns | Avoid editing |
|---|---|---|
| Codex | `backend/`, `supabase/`, backend tests, API/data/deployment docs when requested | Frontend page styling unless necessary |
| Antigravity | `frontend/`, frontend tests, UI docs when requested | Backend, migrations and secrets |
| Rahul (integrator) | Account setup, keys, Supabase SQL execution, provider decisions, manual social posts, final task-board merge | Do not paste secrets into agent chat |

## Sequential workflow

Do not ask both agents to work on the same repository files simultaneously. Prefer:
1. Codex establishes API/data contract and backend skeleton.
2. Antigravity implements frontend against that contract.
3. Codex implements endpoint.
4. Antigravity integrates endpoint.
5. Rahul verifies, merges and updates `TASK.md`.

If agents must work at the same time, use separate Git branches/worktrees and do not let them both change `TASK.md` or shared contract files.

## Antigravity

Open repository root, invoke `/nigrani-frontend`, pass one task ID. Keep design iterations focused. Google AI Pro usage is still subject to plan/model quotas; don't ask it to regenerate the entire app repeatedly.

## Codex

Open repository root, invoke `$nigrani-backend`, pass one task ID. Ask for exact tests and file changes. Do not expose secrets to Codex prompts; agent reads local `.env` only if runtime access is needed.

## Context reset

Use the resume prompt in `TASK.md`. Verify code, not memory. First ask for a concise repository state summary, then one next task.

## Avoid hallucinations

- Do not ask “build everything”.
- Never invent TypeSafe, ADK, Supabase or government endpoint names. Check docs/version.
- No unchecked task is complete because an agent says so; verify code and tests.
- Do not commit generated `.env` files or screenshots that contain secrets/PII.
