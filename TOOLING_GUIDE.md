# Tooling Guide — Claude Code (lead) + Antigravity

> 2026-12-19: Codex was removed from the plan. Claude Code is project lead and owns
> the backend. Historical entries in `TASK.md` that name Codex are kept as history.

## Ownership

| Tool | Owns | Avoid editing |
|---|---|---|
| Claude Code (lead) | `backend/`, `supabase/`, backend tests, API/data/deployment docs, `TASK.md` coordination, review/verification of Antigravity's frontend work, and writing Antigravity's task prompts | Frontend page styling unless needed to fix a verified bug or test |
| Antigravity | `frontend/`, frontend tests, UI docs when requested | Backend, migrations, secrets, `API_CONTRACT.md` |
| Rahul (integrator/owner) | Account setup, keys, Supabase SQL execution, provider/billing decisions, manual social posts, relaying prompts to Antigravity, commits | Do not paste secrets into agent chat |

## Sequential workflow

Do not let both agents work on the same files simultaneously. Prefer:
1. Claude Code defines the API/data contract in `API_CONTRACT.md` and implements the endpoint with tests.
2. Claude Code writes the Antigravity task into `TASK.md` §0.1 "Current Antigravity task"; Rahul tells Antigravity: "Do the current Antigravity task in TASK.md §0.1".
3. Antigravity implements the frontend against the contract.
4. Claude Code verifies Antigravity's work (typecheck, tests, build, contract match) and updates `TASK.md`.

If both must work at once, Antigravity touches only `frontend/` and does not edit `TASK.md`; it reports its handoff in its final reply and Claude Code records it.

## Antigravity

Open repository root, invoke `/nigrani-frontend`, pass one task ID. Keep design iterations focused. Google AI Pro usage is still subject to plan/model quotas; don't ask it to regenerate the entire app repeatedly. If its shell cannot run commands, Claude Code runs the frontend checks.

## Claude Code

Works from repository root using the `nigrani-backend` skill for backend tasks. Never reads secrets into chat; diagnostic scripts print only key type/presence, never values.

## Context reset

Use the resume prompt in `TASK.md`. Verify code, not memory. First ask for a concise repository state summary, then one next task.

## Avoid hallucinations

- Do not ask “build everything”.
- Never invent TypeSafe, ADK, Supabase or government endpoint names. Check docs/version.
- No unchecked task is complete because an agent says so; verify code and tests.
- Do not commit generated `.env` files or screenshots that contain secrets/PII.
