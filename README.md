# Nigrani AI

**An AI-assisted civic reporting assistant that turns a resident's photo of garbage, smoke or sewage into a reviewed, correctly routed complaint, while keeping the human in control of every send and post.**

**Live demo:** https://nigrani-ai-web.onrender.com/ · **API health:** https://nigrani-ai-api.onrender.com/api/v1/health

> Independent citizen tool. Not affiliated with or endorsed by CPCB, MCD or any government body.
> The demo backend runs on Render's free plan: after 15 idle minutes the first request can take about a minute while it wakes up.

| Landing | Report form | My report |
|---|---|---|
| ![Landing page](screenshots/01-landing-desktop.png) | ![Report form](screenshots/03-report-desktop.png) | ![Report dashboard](screenshots/05-dashboard-desktop.png) |

---

## The problem

Residents in Indian cities see open waste burning, overflowing garbage and stagnant sewage every day. Few complain, because doing it well is hard. You have to work out which authority is responsible, find a working contact, describe the problem factually and keep track of what you sent. Generic AI tools make this worse: they guess pollutants, blame people and invent "official" email addresses.

Nigrani AI keeps the AI on the narrow job it does well, describing what's visible in a photo. A fixed, human-verified rulebook decides where the complaint should go.

## What it does

1. **Report:** the resident uploads a photo and describes it. **GPS autofill** fills in state, city and locality using OpenStreetMap, and the resident can edit it.
2. **AI assessment:** a Google ADK agent running Gemini looks at the photo and description and returns a **strictly typed** result: a category, visible observations, uncertainties and a confidence level. It never estimates a pollutant, a culprit or an AQI.
3. **Human review:** the resident confirms or corrects the category and summary. Nothing goes further without that confirmation.
4. **Routing:** rules in the backend pick the authority from a verified contacts table, preferring city, then state, then national. For a Delhi garbage report that's **MCD by email**, with **CM Jan Sunwai** as the portal fallback.
5. **Handoff:** Gmail opens with the recipient, subject and body filled in, or the official portal opens. **The resident presses Send.** The status is tracked honestly: "compose opened" never counts as "sent".
6. **Public awareness (optional, separate consent):** the app prepares a privacy-filtered post that tags the authority (`@MCD_Delhi`). X opens with the text filled in. Facebook and Instagram use copy-and-open, plus the phone's share sheet with a generated share card that never includes the resident's photo.
7. **Records:** the resident can download a **PDF of the report** (photo with metadata removed, AI findings, handoff status). Anonymous users also get a separate `.txt` file with their access key, and the key never appears in the PDF. Optional **Google sign-in** collects a resident's reports under "My reports".

## Architecture

For a step-by-step walkthrough of every flow (intake, access, GPS, ADK analysis, routing, handoff, sharing, PDF, sign-in, failures), see [`docs/SYSTEM_FLOW.md`](docs/SYSTEM_FLOW.md).

```mermaid
flowchart LR
  subgraph Browser
    UI[React + TypeScript SPA<br/>Vite · Tailwind]
  end
  subgraph Render
    API[FastAPI backend<br/>Pydantic v2]
    AG[IncidentAnalysisAgent<br/>Google ADK]
  end
  subgraph Supabase
    PG[(Postgres<br/>RLS on, no public policies)]
    ST[(Private Storage bucket<br/>incident evidence)]
    AU[Auth<br/>Google OAuth]
  end
  GM[Gemini 3.5 Flash-Lite]
  OSM[OpenStreetMap Nominatim]

  UI -- "REST + X-Report-Access-Token / Bearer JWT" --> API
  UI -- "sign-in only (publishable key)" --> AU
  API --> PG
  API --> ST
  API -- "verify JWT" --> AU
  API --> AG --> GM
  API -- "rounded coords, 1 req/s, cached" --> OSM
  UI -. "resident sends" .-> Gmail[Gmail compose / official portal / X intent]
```

- **The browser never reads the database or storage directly.** Every read and write goes through FastAPI with a backend-only Supabase secret key. The frontend only holds the Supabase *publishable* key, and uses it only for Google sign-in.
- **The model never sees personal data.** The agent gets the photo, the description, the locality and an optional landmark. It never sees contact details, tokens, storage paths, signed URLs or exact GPS.
- **There's one agent, behind a provider interface** (`AnalysisProvider`). A `mock` provider is the default and the only one used in automated tests, so CI never calls a paid model.

## AI engineering highlights

| Concern | How it's handled |
|---|---|
| **Structured output** | Strict Pydantic schema (`extra="forbid"`): controlled category values, bounded lists, a confidence level (`low/medium/high/unknown`, never a probability) and `requires_human_review`. Invalid model output fails closed. |
| **Hallucination limits** | The prompt and schema only allow *visible* observations plus explicit uncertainties. Routing never uses model output, so the model can't invent a recipient. |
| **Human-in-the-loop** | The complaint draft requires `human_confirmed=true` and the resident's reviewed category and summary. The AI's suggestion is never used unreviewed. |
| **Reliability** | Request timeout, one bounded retry on transient errors, an in-flight registry that merges duplicate concurrent analyses, and claim-based persistence, so each report costs **at most one model call**. Repeat requests get the saved result. |
| **Reproducibility** | Each analysis stores `provider`, `model_name`, `prompt_version` and `schema_version`. |
| **Cost control** | Mock provider by default, Gemini switched on with one environment variable, Flash-Lite model, results reused instead of re-run. |
| **Privacy** | Model input is cut down to the minimum. Social drafts remove the resident's name, phone, email, landmark, links, coordinates and long numbers, and reduce the location to a broad area. |

## Security and privacy

- **Report access tokens:** 256-bit random tokens, stored only as SHA-256 hashes, valid for 30 days. They're sent in the `X-Report-Access-Token` header, never in URLs. Failed attempts are throttled per client, and every denial returns the same generic 404.
- **Optional sign-in:** Supabase-issued tokens are verified on every request. Owners can open their own reports without an access token.
- **Evidence:** stored in a private bucket. The browser gets 5-minute signed URLs, and only after authorization.
- **Uploads:** checked by the file's actual content rather than the browser-supplied type, protected against oversized "decompression bomb" images, and limited to 8 MB / 20 MP. The PDF re-saves photos with their metadata (including GPS) removed.
- **Idempotent submissions:** an `Idempotency-Key` plus a payload hash, so a retried request never creates a duplicate report and never reveals the token again.
- **Production hardening:** CORS allows only the live site, API docs are off in production, the static site sends security headers, and the deployment config holds no secrets. The git history and production bundle were scanned for secrets.
- **Honest wording:** the UI never claims a complaint was sent, acknowledged or resolved unless the resident reported it.

## Tech stack

| Layer | Technology |
|---|---|
| Frontend | React 18, TypeScript (strict), Vite 5, Tailwind CSS 3, lucide icons, Archivo + Inter (self-hosted) |
| Backend | Python 3.13, FastAPI, Pydantic v2, pydantic-settings, httpx, Pillow, fpdf2 |
| AI | Google ADK 2.14 · google-genai 2.34 · Gemini 3.5 Flash-Lite (multimodal) |
| Data | Supabase Postgres (5 SQL migrations, RLS), Supabase Storage (private), Supabase Auth (Google OAuth) |
| Geo | OpenStreetMap Nominatim reverse geocoding (via the backend, rounded, cached, rate-limited) |
| Testing | pytest (**223 tests**), Vitest + React Testing Library (**108 tests**); mock AI only |
| Hosting | Render Blueprint (`render.yaml`): free Python web service + static site |

## API overview

All routes are under `/api/v1`. The full contract is in [`API_CONTRACT.md`](API_CONTRACT.md).

| Method | Path | Purpose |
|---|---|---|
| `GET` | `/health` | Liveness and Supabase readiness |
| `POST` | `/reports` | Multipart intake (photo, description, area, consent), idempotent |
| `GET` | `/reports/{id}` · `/reports/lookup/{reference}` | Private report details (token or owner) |
| `POST` | `/reports/{id}/analysis` | Run or replay the AI assessment |
| `POST` | `/reports/{id}/complaint-draft` | Rule-routed, editable complaint (requires human confirmation) |
| `POST` | `/reports/{id}/handoff` | Gmail compose / portal URL, recorded as *opened, not sent* |
| `POST` | `/reports/{id}/submission-confirmation` | Resident-reported "I sent it", optional complaint number |
| `GET` | `/reports/{id}/submissions` | Per-channel status |
| `POST` | `/reports/{id}/social-drafts` | Privacy-filtered public post (separate consent) |
| `GET` | `/reports/{id}/pdf` | Resident's PDF copy (no token inside) |
| `GET` | `/jurisdictions` · `/geo/reverse` · `/me/reports` | Covered areas, GPS → area suggestion, signed-in user's reports |

## Key design decisions

The full list is in [`DECISIONS.md`](DECISIONS.md).

- **Rule-based routing instead of model routing.** Where a complaint goes affects real people, so it comes from a table of contacts verified on official websites, with a source URL, a verification date and an active flag. The AI only suggests a category.
- **Contacts in a database table, not environment variables.** Adding a city is a data change, not a deploy.
- **The resident sends everything.** No SMTP, no portal automation, no social APIs. That avoids CAPTCHAs, terms-of-service risk and false "submitted" claims, and keeps the cost at zero.
- **No public dashboard of all reports.** Showing reports publicly could expose residents to retaliation.
- **One agent, not a swarm.** The job is one well-defined multimodal classification-and-description task. A single agent with a strict schema is easier to test, cheaper and easier to reason about.

## Run locally

**Prerequisites:** Python 3.13, Node 22+, a Supabase project with migrations `supabase/migrations/0001`–`0005` applied, and a private bucket named `incident-evidence`.

```bash
# Backend
cd backend
python -m venv .venv && source .venv/bin/activate   # Windows: .\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
cp .env.example .env        # set SUPABASE_URL, SUPABASE_SECRET_KEY; keep AI_PROVIDER=mock
uvicorn app.main:app --reload --port 8000

# Frontend (second terminal)
cd frontend
npm ci
npm run dev                 # http://localhost:5173 (proxies /api to :8000)
```

To use the real model, set `AI_PROVIDER=adk_gemini` and `GOOGLE_API_KEY` in `backend/.env`.

**Tests**

```bash
cd backend && AI_PROVIDER=mock python -m pytest -q
cd frontend && npm run typecheck && npm test && npm run build
```

## Deployment

`render.yaml` defines both services. Secrets are entered in the Render dashboard (`sync: false`) and never committed. The steps, including the Supabase and Google OAuth URL settings, are in [`DEPLOYMENT.md`](DEPLOYMENT.md).

## How it was built

The project was built with an AI-assisted multi-agent workflow under human ownership:
- **Claude Code** led the work: backend, AI integration, security, deployment, and review of all frontend changes.
- **Google Antigravity** implemented the frontend from written task briefs.
- [`TASK.md`](TASK.md) served as the shared, auditable task board. Every change was logged with the files touched, the commands run and the test results.
- The project owner made every product, safety and spending decision. These are recorded in `DECISIONS.md`.

## Limitations and roadmap

- **Coverage:** routing data covers **Delhi** only so far. Other cities are added as verified rows.
- **Free hosting:** the free tier has cold starts. OpenStreetMap's public geocoder is fine for a demo, but production would need a self-hosted or paid geocoder.
- **Unchecked names:** the social-draft filter can only remove the resident's *own* stored name. Other names typed into a description still rely on the resident's review.
- **Photos in posts:** public posts never include the photo, because faces and number plates can't yet be blurred reliably.
- **PDF text:** the PDF uses Latin-1 fonts, so Devanagari text would print as `?`. Bundling a Unicode font is on the roadmap, along with Hindi complaint drafts.
- **Gmail attachments:** the resident attaches the photo by hand. Sending through Gmail inside the app with the photo attached would need a sensitive OAuth scope.
