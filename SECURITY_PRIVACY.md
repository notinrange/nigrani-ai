# Security and Privacy Requirements

## Secrets

- Local secrets live in `backend/.env` and are ignored by Git.
- Hosting secrets live in Render/Cloud Run environment settings.
- Never put `GEMINI_API_KEY`, `SUPABASE_SECRET_KEY`, legacy `service_role`, `JEV_API_KEY` or operator credentials in frontend environment variables, screenshots, logs, issues or prompts.
- Supabase secret key bypasses Row Level Security. Backend must validate all access.

## Supabase

- Supabase Storage bucket `incident-evidence` is private.
- No public read/write policies for incident reports/evidence.
- Only backend uses Supabase secret key.
- Do not expose Supabase secret key in React or `VITE_` variables.
- Use short-lived signed URL or authenticated backend streaming for preview; do not store public evidence links.

## Uploads

- Allow JPEG, PNG, WebP only.
- Maximum 8 MB default; validate server-side.
- Check image signature/magic bytes, decode image and reject malformed/oversized pixel dimensions.
- Use random opaque keys; never use user file name as storage path.
- Rate-limit public report creation and analysis; avoid repeated model spend.

## Resident PII

- Contact details optional.
- Do not include contact details in model prompt by default.
- Only include contact details in private complaint when resident selects the relevant option.
- Do not display contact details in summary lists.
- Exact GPS coordinates are private; public social content uses a broad locality only.
- Use report-scoped access tokens; store only token hash.
- Do not offer a public all-reports endpoint.

## Public sharing

- Separate, explicit, unchecked-by-default consent.
- Preview exact public text and image before approval.
- Remove names, phone, email, exact address/coordinates, faces, number plates and private details.
- Do not publish if privacy redaction cannot be assured.
- Human operator approval and manual publication only in MVP.
- Social post URL is not proof of official complaint registration.

## Public deployment

Before inviting public users:
- Add strong rate limits/abuse monitoring (IP-based and/or Cloudflare Turnstile).
- Add operator authentication for dashboard and publishing actions.
- Add CORS allowlist.
- Configure retention/deletion process for reports and photos.
- Add a privacy notice and contact for deletion requests.
- Review applicable privacy/legal requirements with qualified advice before production deployment.

## Logs

Never log raw images, report access tokens, full complaint bodies, contact fields, exact GPS coordinates, API keys or signed URLs. Redact query strings from compose URLs.
