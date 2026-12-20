# Nigrani AI — interview guide

Use this to explain the project for AI Engineer or Software Engineer roles. Every claim here can be checked in the repo. If you're asked how it was built, be accurate about your role: you owned the product and every safety, cost and architecture decision, and you directed AI coding agents (Claude Code for the backend and review, Antigravity for the frontend) through a written task board. That workflow is itself a strong talking point for AI roles.

For the full technical walkthrough of every flow, read [`SYSTEM_FLOW.md`](SYSTEM_FLOW.md).

---

## 30-second pitch

> "Nigrani AI helps residents report garbage, open burning and sewage problems to the right city authority. You upload a photo; a Google ADK agent on Gemini describes only what's visible, as a strictly typed result. The resident reviews it, and then rules in the backend, not the model, pick the authority from a verified contacts table. The app prepares a Gmail draft or a social post that the resident sends themselves. It's live on Render with Supabase behind it, has 330+ automated tests, and every AI decision is human-reviewed and recorded with its model and prompt version."

## 2-minute walkthrough (follow the live demo)

1. **Landing → Report:** photo upload with server-side validation; GPS autofill through the backend (coordinates rounded to about 100 m, cached, rate-limited for OpenStreetMap's rules).
2. **Submit:** the backend stores the photo in a *private* bucket and returns a reference and a 256-bit access token. Only the token's hash is stored. Submission is idempotent: a retried request never creates a duplicate.
3. **Analyse:** one ADK agent, multimodal input, strict Pydantic output. Each report costs at most one model call, and later requests get the saved result.
4. **Review:** the resident confirms the category and summary. The draft endpoint rejects anything without `human_confirmed=true`.
5. **Route + handoff:** the most local verified contact wins (city > state > national). Gmail opens with everything filled in, and the status says "compose opened — not sent yet" until the resident confirms.
6. **Share + PDF:** a social post with personal details removed and the authority tagged, X opened with the text filled in, and the phone's share sheet with a generated card. A PDF with no secrets inside.

## Talking points for AI Engineer roles

- **Keeping the model on a narrow job.** "The model describes, rules decide." A model choosing a government recipient is a hallucination risk with real consequences, so routing is deterministic and backed by data.
- **Structured outputs as a safety mechanism.** `extra="forbid"`, enum categories, bounded lists, a confidence level instead of a fake probability, and a required `requires_human_review`. Invalid output fails closed rather than being half-shown.
- **Human-in-the-loop that the API enforces.** It isn't just shown in the UI. The backend refuses to draft without the resident's reviewed fields.
- **Evaluation and testing without spending money.** A mock provider sits behind the same `AnalysisProvider` interface, so all 223 backend tests run without calling Gemini. Live calls were limited deliberate smoke tests.
- **Reliability and cost.** Timeout, one bounded retry on transient errors only, an in-flight lock per report, and a database claim across processes, so concurrent clicks don't double-bill.
- **Traceability.** `provider`, `model_name`, `prompt_version` and `schema_version` are stored with every result, so you can compare prompt versions later.
- **Sending the model less data.** No contact details, tokens, storage paths or exact GPS in the model input.
- **Choosing not to over-engineer.** One agent instead of a multi-agent setup, because the task is a single multimodal description. An unverified third-party AI API (Jev/TypeSafe) was deliberately left out until its contract could be checked.

## Talking points for Software Engineer roles

- **API design:** a written contract (`API_CONTRACT.md`) before code, consistent error envelopes, generic 404s to avoid revealing which reports exist, idempotency keys with payload hashing.
- **Security:** hashed tokens with a time limit, per-client throttling (with proxy headers on Render), private storage with 5-minute signed URLs, RLS on with no public policies, the secret key kept on the backend only, exact-origin CORS, a secret scan of the bundle and git history.
- **Data modelling:** 5 forward-only SQL migrations, and contacts as data rows (`source_url`, `verified_at`, `active`) so adding a city needs no deploy.
- **Frontend engineering:** strict TypeScript; tokens and login kept in request headers only; browser timing details handled (the clipboard write starts before opening a new tab, the share sheet is called directly in the tap for Safari, file links are cleaned up after a delay so downloads aren't cancelled).
- **Delivery:** a Render Blueprint (infrastructure as code) for both services, health checks, and secrets kept out of git.
- **Process:** a shared task board, with every change logged with its files, commands and test results; decisions recorded as numbered ADR-style entries (`DECISIONS.md`).

## Likely questions and grounded answers

**Why not let the LLM decide where to send the complaint?**
Because a wrong recipient wastes officials' time and the resident's credibility, and a model can produce a plausible but fake email address. The model suggests a category. A verified table plus fixed rules turns that category and the resident's area into a recipient. Unclear cases fall back to "you choose".

**How do you stop hallucinations?**
Three layers: (1) the prompt and schema allow only visible observations plus uncertainties; (2) strict validation rejects anything outside the schema; (3) a person reviews the result before it's used, and the API enforces that. Nothing the model writes is sent automatically.

**How did you test an LLM feature?**
A provider interface with a deterministic mock for automated tests, plus schema tests for valid and invalid outputs, persistence and replay tests, failure-path tests (timeouts, invalid output, storage errors), and a few deliberate live smoke tests with Gemini.

**How do you control cost?**
Mock by default, Flash-Lite, and at most one model call per report (in-flight lock plus database claim plus a saved result that's replayed). Gemini is switched on with an environment variable only when needed.

**What would you change for production?**
Paid always-on hosting (no cold starts), a self-hosted geocoder, a distributed throttle (Redis) instead of an in-process one, a Unicode font in the PDF, face and number-plate blurring so photos could be used in posts, an evaluation set of labelled incident photos to measure category accuracy across prompt versions, and more cities in the contacts table.

**What was the hardest bug?**
Good examples from this project: (1) Chrome rejects clipboard writes once a new tab takes focus, so the copy now starts before the tab opens; (2) behind Render's proxy every visitor looked like one address, so one attacker could lock everyone out, which was fixed with proxy headers; (3) the backend returns a `null` token when it replays a submission, which the frontend type didn't allow, caught by strict TypeScript.

**Why Supabase and Render?**
Free managed Postgres plus private object storage plus auth in one place, a Python-friendly host, and no data on Render's temporary disk. The trade-off is cold starts, which is acceptable for a demo.

## Numbers you can quote

- 223 backend tests (pytest) and 108 frontend tests (Vitest + RTL), all using mock AI.
- At most 1 model call per report; 5 SQL migrations; 15 API routes.
- Coordinates rounded to ~110 m before geocoding; signed evidence URLs live 5 minutes; access tokens are 256-bit and expire after 30 days.
