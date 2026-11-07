# Local Development

## Prerequisites

- Git
- Python version compatible with the selected Google ADK release (verify before pinning; Python 3.11+ is an initial target)
- Node.js LTS and npm
- Supabase account/project
- Gemini API key only when enabling real model calls

## Environment

1. Copy `backend/.env.example` to `backend/.env`.
2. Add `SUPABASE_URL` and `SUPABASE_SECRET_KEY` from Supabase dashboard.
3. Keep `AI_PROVIDER=mock` for development initially.
4. Add `GEMINI_API_KEY` only when testing Gemini.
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
- `AI_PROVIDER=adk_gemini`: use only after ADK imports and Gemini model/API key are verified. Run a few manual test reports.
- `JEV_ENABLED=false`: remains false until official API contract is supplied.

## Development discipline

- Backend is the only component that talks to Supabase/Gemini.
- Use no local persistent uploads in cloud deployment.
- Reuse API client and Pydantic/TypeScript contract.
- Update API docs, tests and TASK board with code changes.
