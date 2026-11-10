# Local Development

## Prerequisites

- Git
- Python 3.10+; this repository verified Python 3.14.4 with the selected Google ADK release
- Node.js LTS and npm
- Supabase account/project
- Gemini API key only when enabling real model calls

## Environment

1. Copy `backend/.env.example` to `backend/.env`.
2. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from Supabase dashboard.
3. Keep `AI_PROVIDER=mock` for development initially.
4. If deliberately enabling Gemini, set `AI_PROVIDER=adk_gemini` and add `GOOGLE_API_KEY` only to the backend environment. ADK's documented Google AI Studio variable is `GOOGLE_API_KEY`; never put it in a `VITE_` variable.
5. Never add server secrets to `frontend/.env`.

## Backend

```powershell
cd backend
py -3 -m venv .venv
.\.venv\Scripts\Activate.ps1
pip install -r requirements.txt
uvicorn app.main:app --reload --port 8000
```

## Frontend

```powershell
cd frontend
npm install
npm run dev
```

Set only public frontend config:

```env
VITE_API_BASE_URL=http://localhost:8000/api/v1
```

## Health check

```powershell
Invoke-RestMethod http://localhost:8000/api/v1/health
```

## Database setup

Codex creates `supabase/migrations/0001_init.sql`. Open Supabase SQL Editor, paste and run it. Verify tables and RLS in dashboard. Do not assume successful migration from a local code generation alone.

## AI modes

- `AI_PROVIDER=mock`: no model network call; use for UI, tests and cost-free development.
- `AI_PROVIDER=adk_gemini`: M2.2 provider/agent plus M2.3 analysis endpoint; requires backend-only `GOOGLE_API_KEY`, uses `gemini-3.5-flash-lite` by default and must be enabled only for deliberate calls after model access, quota and billing are owner-verified.
- `JEV_ENABLED=false`: remains false until official API contract is supplied.

M2.1 compatibility record: `docs/M2_ADK_COMPATIBILITY.md`. The one-agent implementation boundary is in `docs/M2_AI_ARCHITECTURE.md`. No live Gemini request is made by normal tests.

### Manual Gemini smoke test

The smoke test is opt-in and never runs during pytest. It reads `GOOGLE_API_KEY` from `backend/.env`, requires `--confirm-live`, validates a local image, invokes `GeminiADKProvider` once, and prints only the validated `IncidentAnalysisResult`. It does not persist the result into a report or save an output file.

From PowerShell:

```powershell
Set-Location backend
$env:AI_PROVIDER = "adk_gemini"
& .\.venv\Scripts\python.exe -m scripts.gemini_smoke_test `
  --confirm-live `
  --image "C:\path\to\safe-demo.jpg" `
  --description "Visible waste accumulation in the submitted photograph." `
  --locality "Bhalswa Dairy, North West Delhi" `
  --landmark "Near the local market"
Remove-Item Env:AI_PROVIDER
```

Keep `AI_PROVIDER=mock` in the application environment by default. Replace the image path and resident-entered context with non-sensitive demo data. Authentication, quota, model availability and billing failures are reported as safe errors without printing provider details or secrets.

### Manual M2.3 analysis API smoke test

This opt-in script calls the running FastAPI endpoint once. It does not run in
pytest and reads the report credentials from environment variables so the raw
access token is not placed in the command line. The backend process must be
started separately with `AI_PROVIDER=adk_gemini` and its backend-only
`GOOGLE_API_KEY` when a real Gemini call is intended.

From PowerShell after creating a report and retaining its one-time token:

```powershell
Set-Location backend
$env:NIGRANI_REPORT_ID = "<report UUID>"
$env:NIGRANI_REPORT_ACCESS_TOKEN = "<one-time report token>"
& .\.venv\Scripts\python.exe -m scripts.analysis_api_smoke_test --confirm-live
Remove-Item Env:NIGRANI_REPORT_ID
Remove-Item Env:NIGRANI_REPORT_ACCESS_TOKEN
```

The script prints only the safe analysis response or a redacted error envelope;
it never prints the token, image bytes, storage path or API key. Do not run
this command automatically in tests.

## Development discipline

- Backend is the only component that talks to Supabase/Gemini.
- Use no local persistent uploads in cloud deployment.
- Reuse API client and Pydantic/TypeScript contract.
- Update API docs, tests and TASK board with code changes.
