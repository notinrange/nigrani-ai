# API Contract — Nigrani AI MVP

Base path: `/api/v1`. JSON responses use snake_case. UUIDs are strings. All timestamps are ISO-8601 UTC.

## Common conventions

- Backend returns safe error envelope `{ "error": { "code": "...", "message": "...", "request_id": "..." } }`.
- `multipart/form-data` for report creation.
- Max image size: 8 MB; JPEG/PNG/WebP only, validated from bytes.
- Never include PII, raw storage keys or secret values in list responses.
- Every report has an opaque access token returned once; store only its hash in DB. Use a header such as `X-Report-Access-Token` for report-specific operations. Token must be high entropy, compared safely and rate limited.
- Admin/operator social publication actions require a separate protected operator credential/session. Do not ship it to browser bundles.

## `GET /health` or `GET /api/v1/health`

Returns app status and dependency readiness. Do not expose secret values or internal connection strings.

## `POST /api/v1/reports`

Multipart fields:
- `image` required
- `description` required (10–2000 chars)
- `locality` required
- `landmark` optional
- `latitude`, `longitude` optional and must be paired/range checked
- `contact_name`, `contact_email`, `contact_phone` optional
- `include_contact_in_complaint` boolean default false
- `consent_ai_processing` must be true

Response:

```json
{
  "report_id": "uuid",
  "reference": "NG-2026-ABC123",
  "access_token": "one-time-high-entropy-token",
  "status": "RECEIVED",
  "created_at": "2026-11-08T10:00:00Z"
}
```

Frontend stores access token only in session-scoped storage or secure in-memory state; never put it in URL. Backend stores only a strong hash.

## `GET /api/v1/reports/{report_id}`

Requires `X-Report-Access-Token`. Returns report information safe for that report owner. Contact details must be omitted unless specifically requested and authorised.

## `POST /api/v1/reports/{report_id}/analyze`

Requires report token and prior AI consent. Returns/updates validated analysis:

```json
{
  "incident_type": "OPEN_WASTE_BURNING_SUSPECTED",
  "observations": ["Visible smoke-like plume above a waste pile"],
  "uncertainties": ["Image alone cannot confirm material being burned or source"],
  "confidence_band": "MEDIUM",
  "suggested_route": "CPCB_EMAIL",
  "requires_human_review": true
}
```

Never expose hidden chain-of-thought. Return short rationale and observable facts only.

## `POST /api/v1/reports/{report_id}/complaint-draft`

Requires report token and reviewed analysis. Returns editable subject/body and allowed channel suggestions. No send action.

## `POST /api/v1/reports/{report_id}/handoff`

Requires report token and explicit user approval. Request includes allowed channel and user-edited draft content. Backend validates destination from allowlist, stores submission record, returns:

```json
{
  "submission_id": "uuid",
  "channel": "CPCB_EMAIL",
  "status": "COMPOSE_OPENED_PENDING",
  "compose_url": "https://mail.google.com/mail/?view=cm&fs=1&...",
  "fallback_url": "mailto:...",
  "attachment_instruction": "Attach the original incident photo before sending."
}
```

If using a compose URL, the backend must not mark email as sent. Compose URL must not contain any PII not intentionally included in the approved complaint; do not log it.

For portal channels, return `official_url` and `copy_text`, status `PORTAL_OPENED_PENDING` after handoff. User must manually submit.

## `POST /api/v1/reports/{report_id}/social-drafts`

Requires report token and separate `consent_public_sharing=true`. Request includes platform (`X` or `FACEBOOK`) and selected safe fields. Response returns a draft for preview; does not publish.

## Social publication tracking

There is no public publication endpoint in the MVP. An authorised Nigrani operator publishes manually outside the app. For the internal demo, keep the actual post URL in an internal note or omit it; do not expose an unauthenticated endpoint to mark posts published. A future release may add a protected operator console.

## `POST /api/v1/reports/{report_id}/submission-confirmation`

Requires report token. Resident may confirm they manually sent/submitted; record as self-reported, not official acknowledgement. If user enters acknowledgement number, store as user-provided and label it accordingly.

## `GET /api/v1/reports`

No public all-reports listing. For MVP, require operator authentication or scope to reports whose access token is supplied. Do not implement a publicly accessible global dashboard.
