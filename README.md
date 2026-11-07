# Nigrani AI — MVP Engineering Pack (v2)

> AI-assisted environmental incident reporting and public-interest monitoring for Delhi neighbourhoods.

This pack is the product/engineering source of truth for a low-cost Buildathon MVP. It supports two coding agents:

- **Google Antigravity**: frontend UX and implementation.
- **OpenAI Codex**: backend, database integration, AI integration, tests and deployment.

Both agents use the shared skills in `.agents/skills/`.

## Read first

1. `START_HERE.md` — spoon-fed setup, accounts, secrets, commands and daily plan.
2. `TASK.md` — living task board and recovery point after context resets.
3. `AGENTS.md` — rules shared by all coding agents.
4. Relevant frontend/backend `SKILL.md`.
5. Relevant architecture/API/data/routing/security document only as needed.

## Product in one sentence

A resident uploads a photo and location of a suspected pollution or waste incident; Nigrani AI analyses visible evidence, prepares a reviewable complaint and social-media draft, and helps the resident hand it off through email, official portals or a separately consented public post.

## Locked MVP decisions

- **Frontend:** React + TypeScript + Vite.
- **Backend:** Python + FastAPI + Pydantic.
- **Database:** Supabase-managed PostgreSQL (Free tier initially).
- **Evidence storage:** Supabase Storage, private bucket only.
- **AI:** one Google ADK root agent backed by Gemini. Use mock mode until the user flow is stable.
- **Jev/TypeSafe:** disabled optional adapter until exact official product docs and request/response contract are supplied. Never invent its API.
- **Deployment default:** Cloudflare Pages for static frontend + Render Free Web Service for FastAPI demo backend + Supabase Free for data/storage.
- **Google Cloud option:** Cloud Run in Mumbai (`asia-south1`) if the owner has an active billing account/eligible credits and accepts possible overage risk. Cloud Run free tier is not a hard spending cap.
- **Submission:** prefills Gmail compose or opens official portal; the resident manually sends/submits.
- **Social:** create a post draft for Nigrani AI's own X/Facebook accounts; a human approves and manually publishes. No automated social posting API in MVP.
- **No government portal automation, scraping, OTP/CAPTCHA automation or unofficial API usage.**
- **No auto-send, bulk complaint, auto-post, fake acknowledgement or public exposure of residents' contact details.**

## Important language

Say: “AI-assisted assessment”, “possible open waste burning”, “suggested reporting channel”, “draft ready”, “compose opened”, “manually published”.

Do not say: “pollution confirmed”, “AI proved the source”, “official complaint submitted” when only a draft/compose page was opened, “CPCB endorsed/partnered with Nigrani AI”, or “government acknowledged” without an actual acknowledgement reference.

## Context recovery

When the agent loses context, do not reconstruct from chat history. Read `TASK.md`, inspect the actual repository, read only the relevant skill and docs, then continue the first verified incomplete task. Update `TASK.md` at the end of every work session.

See `START_HERE.md` for exact user actions and prompts.
