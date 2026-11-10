# START HERE — Rahul's Step-by-Step Build Guide

> Follow this in order. Do not create every account or integrate every API on day one. This is a small MVP, not a production platform.

## 0. What we are building in the first demo

A mobile-friendly web application with this working path:

1. Resident uploads one photo and describes what they observed.
2. Resident enters locality and optionally shares a map pin.
3. Backend stores report metadata in Supabase and image in a private Storage bucket.
4. Gemini via one ADK agent returns a structured, cautious incident assessment.
5. Backend suggests a reporting route using deterministic rules.
6. Resident reviews/edits the complaint draft.
7. Resident can open a prefilled Gmail compose page or copy a guided portal complaint.
8. If resident separately opts in to public sharing, Nigrani AI prepares a public X/Facebook post draft. A human manually posts it from Nigrani AI's own account.
9. Dashboard displays truthful workflow statuses. It never claims a draft is a submitted complaint.

**Not in this MVP:** government API integration, social auto-posting APIs, Gmail OAuth, automatic email sending, WhatsApp bot, IoT sensors, live AQI prediction, multi-agent swarm, billing/payments.

## 1. Accounts and things you need

Create/prepare these accounts only:

| Account/resource | Why | Needed now? |
|---|---|---|
| GitHub | Store the repository and deploy from it | Yes |
| Supabase | PostgreSQL + private image storage | Yes |
| Google AI Studio / Gemini API key | Runtime incident/image analysis | When ready for AI task |
| Google Antigravity | Frontend coding agent | Yes (you already have AI Pro access) |
| OpenAI Codex | Backend coding agent | Yes |
| Cloudflare | Free static frontend hosting | Deployment day |
| Render | Free backend demo hosting | Deployment day |
| X account + Facebook Page for Nigrani AI | Manual public reporting drafts | Optional; do after core flow works |
| Jev / TypeSafe documentation | Decide if it actually adds value | Not needed for MVP |

Do not buy a domain, paid email provider, Render database, Redis, or paid social API access for this sprint.

## 2. Important Google subscription/API distinction

Google AI Pro is useful for Antigravity and Google AI Studio experimentation benefits. Do not assume the subscription automatically pays for unlimited server-side Gemini API calls. Gemini API usage has its own project, model availability, usage limits and billing configuration. Check Google AI Studio → Dashboard → Usage before enabling repeated real-model calls. Start with `AI_PROVIDER=mock`, then test Gemini on a few images only.

Official references:
- Gemini API billing: https://ai.google.dev/gemini-api/docs/billing
- Gemini API pricing: https://ai.google.dev/gemini-api/docs/pricing
- Google AI plans: https://gemini.google/in/subscriptions/?hl=en-IN

## 3. Create the GitHub repository

1. Download and unzip `nigrani-ai-doc-pack-v2.zip`.
2. Create an empty GitHub repository named `nigrani-ai` (private is fine for development).
3. Copy the contents of the unzipped pack into the repository root. The repository root must contain `AGENTS.md`, `TASK.md`, `START_HERE.md`, `.agents/`, `frontend/` (created by agent) and `backend/` (created by agent).
4. Open the root folder in VS Code/Antigravity/Codex.
5. Commit the docs pack before code generation:

```bash
git init
git add .
git commit -m "docs: add Nigrani AI MVP plan"
git branch -M main
git remote add origin https://github.com/<YOUR_GITHUB_USERNAME>/nigrani-ai.git
git push -u origin main
```

If Git was already initialised, do not run `git init` again. Check `git status` and `git remote -v` first.

## 4. Create Supabase project (do this yourself in browser)

1. Open https://supabase.com/ and sign in.
2. Click **New project**.
3. Organisation: use your personal organisation.
4. Name: `nigrani-ai-dev`.
5. Database password: generate a unique strong password. Save it in your password manager; do not paste it into ChatGPT, Codex prompts or GitHub.
6. Region: choose **South Asia (Mumbai) — `ap-south-1`** for proximity to Delhi users. Region selection controls primary data location; it is not by itself a legal-compliance certification.
7. Choose Free plan and create project.
8. Wait until project status is healthy/ready.
9. In **Project Settings → API Keys**, copy:
   - Project URL (`https://....supabase.co`)
   - Secret key (`sb_secret_...`) for backend use only.
   Prefer the new `sb_secret_...` key. Supabase is deprecating legacy `service_role` keys by end of 2026. If dashboard only shows legacy keys, use it temporarily as a server-side secret and never expose it in browser code.
10. Open **SQL Editor**. After Codex creates `supabase/migrations/0001_init.sql`, paste the entire SQL file and click Run. Check that tables are created successfully.
11. Open **Storage → New bucket**. Create:
    - Bucket name: `incident-evidence`
    - Public bucket: **OFF / Private**
    - Allowed MIME: `image/jpeg`, `image/png`, `image/webp`
    - File size limit: `8 MB` (or lower)
12. Do not create public read access policies. Backend will use its secret key to read/write private evidence. Do not put that key in frontend.
13. Save project URL and secret key only in your local `backend/.env` and later in Render/Cloud Run environment settings.

Supabase current Free limits (verify before launch): two active free projects; 500 MB database per project; 1 GB file storage; 5 GB uncached + 5 GB cached egress; 50,000 monthly active users. Free projects can pause after roughly a week of low activity. There are no automatic backups on the Free plan, so export important demo data yourself.

Official sources:
- Pricing: https://supabase.com/pricing
- Free project pausing: https://supabase.com/docs/guides/platform/free-project-pausing
- Regions: https://supabase.com/docs/guides/platform/regions
- API keys: https://supabase.com/docs/guides/getting-started/api-keys
- Private storage buckets: https://supabase.com/docs/guides/storage/buckets/fundamentals

## 5. Gemini API key (you may already have one)

1. Open https://aistudio.google.com/app/apikey.
2. Select the project intended for Nigrani AI or create a separate project.
3. Create/copy a Gemini API key.
4. Keep it server-side only. Do not prefix it with `VITE_`.
5. If the current model is restricted by free-tier quota, do not keep retrying. Switch to mock mode while implementing other features, then select an eligible lower-cost Flash model after checking live pricing/limits.
6. For the ADK integration, add the key to backend `.env` as `GOOGLE_API_KEY=...`.

Do not paste API keys into prompts or source files. If a key is accidentally committed, revoke/rotate it immediately.

## 6. Jev / TypeSafe API — deliberately postponed

Do not integrate Jev until you can provide all of the following from official documentation:

- Exact product name and docs URL.
- Base URL and endpoint.
- Authentication method/header.
- Exact request JSON.
- Exact response JSON.
- SDK/version if any.
- Pricing, rate limits and data-retention terms.

Do not share the actual API key here. Use a local environment variable only after the agent has verified the contract. `JEV_ENABLED=false` remains the default. This MVP does not need Jev to work.

## 7. Create local environment file

The pack includes `backend/.env.example`. You create a local copy:

```bash
# From the repository root; Windows PowerShell
Copy-Item backend/.env.example backend/.env
```

Then edit `backend/.env` locally and add your Supabase URL/secret. Add `GOOGLE_API_KEY` only when a later AI milestone deliberately enables Gemini. Never commit `backend/.env`.

No Supabase key is needed in the React frontend because every database/storage request goes through FastAPI.

## 8. Build in this order — do not ask agents to build everything at once

### Task 1 — Codex: backend foundation + Supabase

Open Codex at repository root. Use:

```text
Read AGENTS.md, TASK.md, START_HERE.md, and the backend skill.
Implement only M0.1–M0.4 in TASK.md: create the FastAPI backend skeleton, typed settings, health endpoint, Supabase client adapter, SQL migration file, and one minimal database connection/readiness check. Do not implement Gemini, social posting, portal submission, or frontend. Do not invent Supabase API names; use the official supabase-py SDK docs and installed version. Update TASK.md with exact verification results.
```

What you must do after Codex finishes:
- Inspect `backend/.env.example` and create `backend/.env` locally.
- Run `pip install -r backend/requirements.txt` inside the backend virtual environment.
- Run the SQL migration from Supabase SQL Editor.
- Run the health endpoint and report the actual response to Codex if it fails.

### Task 2 — Antigravity: frontend shell

After the API contract has a first stable version, open Antigravity at repository root. Use:

```text
Read AGENTS.md, TASK.md, START_HERE.md, and .agents/skills/nigrani-frontend/SKILL.md.
Implement only M0.5 and M1.4 frontend shell/report intake UI. Use React + TypeScript + Vite. Follow API_CONTRACT.md; do not create a Supabase client or expose server keys. Use realistic UI states, but no fake counts or fake successful submissions. Do not touch backend files. Update TASK.md only for frontend tasks and report all tests/build commands.
```

What you must do:
- Run `npm install` and `npm run dev` in `frontend/`.
- Check the UI at mobile width and desktop width.
- Share screenshots with Antigravity if layout changes are needed.

### Task 3 — Codex: report intake + private evidence

```text
Read AGENTS.md, TASK.md, backend skill, API_CONTRACT.md, DATA_MODEL.md and SECURITY_PRIVACY.md.
Implement M1 only: create report endpoint, validate JPEG/PNG/WebP bytes and 8 MB limit, store file in the private Supabase bucket using the backend secret key, save only opaque object key in Postgres, and return a report reference. Add tests with mocked Supabase storage. Do not add AI calls yet. Verify using a local test image and update TASK.md.
```

### Task 4 — Gemini + ADK

```text
Read AI_BEHAVIOUR.md, backend skill and current official Google ADK Python docs. Confirm the installed ADK version and imports before coding. Implement one root agent only, behind an IncidentAnalysisProvider interface. Keep AI_PROVIDER=mock as default. Add strict Pydantic output validation, timeouts, one bounded retry and tests. Do not add Jev/TypeSafe or a multi-agent swarm. Update TASK.md.
```

### Task 5 — review, route and handoff

```text
Read ROUTING_AND_SUBMISSION.md, API_CONTRACT.md, SECURITY_PRIVACY.md and TASK.md. Implement deterministic routing, editable complaint draft, Gmail compose URL, guided portal handoff, and X/Facebook social post draft generation. Social publishing must be manual in MVP, and public sharing requires a separate explicit consent. Do not send email or post automatically. Add state tests and update TASK.md.
```

### Task 6 — Antigravity: review screens and dashboard

```text
Read frontend skill, API_CONTRACT.md, ROUTING_AND_SUBMISSION.md and TASK.md. Implement analysis review, complaint preview, channel choices, social preview/consent and report timeline. Distinguish compose-opened, manually published and official acknowledgement states. Never imply a draft was submitted. Do not touch backend files. Run typecheck/build and update TASK.md.
```

### Task 7 — end-to-end demo

Use mock AI first. Test: upload → stored report → mock analysis → review → complaint preview → open Gmail compose/copy portal text → create social draft → manually mark published only after operator confirms and records URL. Then test a few Gemini calls. Do not use real residents' faces, phone numbers, addresses or sensitive information in demo assets.

## 9. Local run commands

Backend (PowerShell):

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

Frontend (new terminal):

```powershell
cd frontend
npm install
npm run dev
```

Health check:

```powershell
Invoke-RestMethod http://localhost:8000/api/v1/health
```

Use the actual module path/commands that Codex creates if they differ, and update `DEVELOPMENT.md`.

## 10. Free deployment path (after local end-to-end demo)

### Recommended zero-budget demo stack

- **Frontend:** Cloudflare Pages (free static hosting).
- **Backend:** Render Free Web Service (free demo hosting; cold starts after 15 idle minutes, may take about one minute to wake; 512 MB RAM/0.1 CPU; filesystem is ephemeral).
- **Database/storage:** Supabase Free (persistent managed Postgres + private object storage; free projects may pause after low activity).

Never store uploads on Render local disk. Store them in Supabase Storage. Do not use Render Free Postgres for project records: it expires after 30 days and has no backups.

### Frontend on Cloudflare Pages

1. Push working code to GitHub.
2. Sign in at https://dash.cloudflare.com/.
3. Workers & Pages → Create application → Pages → Connect to Git.
4. Select the Nigrani GitHub repository.
5. Framework preset: Vite (or React/Vite).
6. Root directory: `frontend`.
7. Build command: `npm run build`.
8. Output directory: `dist`.
9. Add environment variable `VITE_API_BASE_URL=https://<your-render-service>.onrender.com/api/v1`.
10. Deploy. Copy the assigned `*.pages.dev` URL.
11. Add the exact URL to backend `CORS_ORIGINS` in Render environment settings.

### Backend on Render Free

1. Sign in at https://render.com/.
2. New → Web Service → connect GitHub repository.
3. Root directory: `backend`.
4. Runtime: Python.
5. Build command: `pip install -r requirements.txt`.
6. Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
7. Choose Free instance.
8. Add env variables from `backend/.env.example`: Supabase URL, Supabase secret key, Gemini key (only when enabling Gemini), model, `AI_PROVIDER=mock` initially, CORS origin, upload cap, allowed recipients and app environment.
9. Deploy; open `/api/v1/health`.
10. Update Cloudflare Pages `VITE_API_BASE_URL` with the actual Render URL and redeploy.

Render Free limitations: sleeps after 15 minutes without inbound traffic, cold start can take about one minute, local filesystem is wiped after restarts/redeploys/spin-down, and SMTP ports 25/465/587 are blocked. We use Gmail compose handoff, not SMTP, so SMTP is unnecessary.

### Google Cloud Run alternative (only if billing/credits are available and you accept risk)

Cloud Run has a usage-based free tier including 2 million requests/month, 180,000 vCPU-seconds and 360,000 GiB-seconds for request-based billing. It still requires a billing account, and overages, network egress, Artifact Registry/builds or other resources may cost money. A budget alert is not a hard spending cap.

If choosing Cloud Run:
- Use Mumbai `asia-south1` or Delhi `asia-south2` after checking all service availability.
- Set minimum instances 0 and maximum instances 1 for demo.
- Use request-based billing.
- Do not provision GPUs or always-on instances.
- Create a small budget alert and monitor billing.
- Do not deploy until the service can run locally in a container.

Official pricing: https://cloud.google.com/run/pricing

### Why not Vercel Hobby as the default?

Vercel Hobby is limited to personal/non-commercial use. Since Nigrani AI is intended as a startup, prefer Cloudflare Pages unless you have checked a plan that permits the intended use.

## 11. Create Nigrani AI social handles (optional, after demo works)

1. Choose a dedicated brand mailbox you control. Do not create an address that impersonates CPCB, MCD or the Delhi Government.
2. Create an X account and a Facebook Page for **Nigrani AI**.
3. Use a clear bio: “Independent community environmental incident reporting tool. Not affiliated with any government authority.”
4. Enable two-factor authentication and store recovery codes safely.
5. Add verified official CPCB/authority handles as configuration only after checking each official profile URL.
6. Do not publish resident contact information, exact home addresses, faces/number plates or private attachments.
7. The MVP only generates a post draft. An authorised Nigrani operator manually reviews and posts. Record the public post URL afterward.
8. A post on social media is not proof that an official grievance was registered or acknowledged.

Do not pay for X API or Meta Graph API in the MVP.

## 12. What you need to send back to the coding agents

You do NOT need to send API secrets to the agent chat. Send only safe confirmations:

- “Supabase project created in Mumbai; SQL migration executed successfully.”
- “Backend health check returns …”
- “Frontend URL is …”
- “Render backend URL is …”
- “Gemini key added locally; do not print it. Mock mode works / Gemini call returns this error message (redacted).”
- “Here are official social account URLs” (not passwords).

If a coding agent asks you to paste a secret key into chat, refuse. Put it in local `.env` or the hosting provider's Environment settings.

## 13. Definition of done

The MVP is done when a reviewer can upload a demo image, see a cautious AI-assisted assessment, review/edit a complaint, open the email compose handoff, copy portal text, preview a separately consented social post and see truthful tracking statuses. It is not necessary to have any government API or automated social publishing integration.
