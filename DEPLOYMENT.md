# Deployment Plan — Low-Cost First

## Default demo stack

| Layer | Host | Cost intent | Limitations |
|---|---|---|---|
| React/Vite frontend | Cloudflare Pages Free | $0 static hosting | Free build/file limits; no backend Python runtime |
| FastAPI backend | Render Free Web Service | $0 demo instance | Sleeps after 15 min idle; cold start ~1 minute; 512 MB RAM/0.1 CPU; ephemeral disk |
| PostgreSQL | Supabase Free | $0 within quota | 500 MB DB/project; low activity can pause project |
| Images | Supabase Storage Free | $0 within quota | 1 GB storage; private bucket; egress quota |

Supabase free figures checked 2026-11-08: 2 active free projects, 500 MB database, 1 GB storage, 5 GB cached + 5 GB uncached egress, 50,000 MAU. Projects with insufficient database activity over a 7-day period can pause. Verify live pricing before launch.

## Why this combination

- Supabase gives managed PostgreSQL and private object storage in one place.
- Cloudflare Pages serves Vite static assets.
- Render Free lets us deploy Python FastAPI without setting up Google Cloud billing immediately.
- Data is never stored on Render disk; uploads go straight to Supabase Storage.
- We do not need SMTP because users manually open Gmail compose.

## Cloudflare Pages deployment

- GitHub repo connected.
- Root directory: `frontend`.
- Build command: `npm run build`.
- Output directory: `dist`.
- Env: `VITE_API_BASE_URL=https://<backend-domain>/api/v1`.
- Add SPA fallback file `frontend/public/_redirects` containing `/* /index.html 200` if direct route refresh otherwise returns 404.
- Copy generated `*.pages.dev` URL into backend CORS allowlist.

## Render Free deployment

- New Web Service from GitHub.
- Root directory: `backend`.
- Build: `pip install -r requirements.txt`.
- Start: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
- Health check path: `/api/v1/health`.
- Add all backend secrets/environment variables in Render dashboard.
- Start with `AI_PROVIDER=mock`; enable Gemini only after deployment health works.
- Set `CORS_ORIGINS` to exact Cloudflare Pages origin.
- Use Supabase Storage for images; do not write files persistently to Render disk.

Render Free is for demos/hobby testing, not production. A service idles out after 15 minutes and can take about one minute to wake. Free instance hours are limited. Render Free Postgres expires after 30 days, so do not use it for Nigrani's database. Free Render blocks SMTP ports 25, 465 and 587; SMTP is not needed in MVP.

## Google Cloud Run option

If the owner has an active Cloud Billing account/eligible credits and accepts overage risk, deploy FastAPI to Cloud Run in Mumbai `asia-south1` (or Delhi `asia-south2` if suitable). Use request-based billing, minimum instances 0, maximum instances 1, no GPU. Current free tier includes 2M requests, 180,000 vCPU-seconds and 360,000 GiB-seconds per month for request-based billing. Billing account is still required; usage beyond the free tier and networking/other services can be charged. Budget notifications are not a hard cap.

## Avoid

- Vercel Hobby for the startup's commercial use: its current terms restrict Hobby to personal/non-commercial use.
- Render Free Postgres (30-day expiration/no backups).
- Local file storage on Render.
- Paid domains, email providers, social APIs, Redis or vector DB in MVP.

## Pre-deploy checklist

- Local end-to-end flow works in mock mode.
- Secrets rotated if exposed; no `.env` in Git.
- Supabase private bucket and RLS verified.
- Backend CORS exact origin.
- Health endpoint works.
- Upload size/type enforced.
- Operator functions protected.
- Public posts require explicit consent and manual approval.
- No real resident PII in demo.
- Billing/usage dashboards checked.
