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

The optional `Idempotency-Key` request header makes retries safe. When supplied,
it must be 16–128 characters matching `^[A-Za-z0-9][A-Za-z0-9._:-]{15,127}$`.
The backend stores only hashes of the key and the canonical validated payload.
The payload fingerprint includes all multipart fields and the exact image bytes.

- Same key and same payload: no duplicate is created. The response identifies the
  original report with `replayed: true` and `access_token: null`; the original
  raw token is never regenerated or replayed.
- Same key and different payload: `409` with `IDEMPOTENCY_KEY_REUSED`.
- Database uniqueness is authoritative under concurrent requests. A losing
  upload is deleted before the request is replayed or rejected.
- If the original creation response was lost, the client must retain the original
  access token to use report-specific endpoints; the idempotency key cannot
  recover a raw token.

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
  "created_at": "2026-11-08T10:00:00Z",
  "replayed": false
}
```

Frontend stores access token only in session-scoped storage or secure in-memory state; never put it in URL. Backend stores only a strong hash.

An idempotent replay returns the same shape with `replayed: true` and
`access_token: null`.

## `GET /api/v1/reports/{report_id}`

Requires the report's one-time access token in the `X-Report-Access-Token` request header. The token is never accepted in a query parameter. The backend compares it with the stored hash and rejects it after the configured token lifetime (30 days by default). Repeated failed attempts are throttled per process.

The endpoint returns only safe report information and a short-lived signed URL for the private evidence object. The URL is generated only after authorization and is not a public image URL. Internal storage paths, token hashes and contact details are never returned.

```json
{
  "report_id": "uuid",
  "reference": "NG-2026-ABC123",
  "description": "A large accumulation of garbage is visible near the roadside.",
  "locality": "Bhalswa Dairy, North West Delhi",
  "landmark": "Near the local market",
  "latitude": 28.76237,
  "longitude": 77.1673,
  "submitted_at": "2026-11-08T10:00:00Z",
  "status": "RECEIVED",
  "evidence": {
    "mime_type": "image/png",
    "size_bytes": 245678,
    "signed_url": "https://project.supabase.co/storage/v1/object/sign/incident-evidence/...",
    "signed_url_expires_at": "2026-11-08T10:05:00Z"
  },
  "events": [
    {
      "id": "uuid",
      "event_type": "REPORT_RECEIVED",
      "channel": "SYSTEM",
      "message": "Report received.",
      "created_at": "2026-11-08T10:00:00Z"
    }
  ]
}
```

Missing tokens return `401` with `REPORT_ACCESS_TOKEN_REQUIRED`. Invalid, expired, malformed or unknown report references use the same generic `404` `REPORT_ACCESS_DENIED` response so unauthorized callers cannot distinguish report existence. Storage or database availability failures return a safe `503` error envelope.

## `GET /api/v1/reports/lookup/{reference}`

Requires the same `X-Report-Access-Token` header and uses the same expiry,
throttling, constant-time token-hash verification, signed-evidence handling and
safe response schema as the UUID-based report endpoint above. The reference is
normalized to uppercase and must match `NG-YYYY-XXXXXX` where `YYYY` is a
four-digit year and `XXXXXX` contains six alphanumeric characters.

The response is identical to `GET /api/v1/reports/{report_id}`. Invalid,
unknown, expired or unauthorized references return the same generic
`REPORT_ACCESS_DENIED` error; no report existence information is disclosed.

## `POST /api/v1/reports/{report_id}/analysis`

Requires the report access token in the `X-Report-Access-Token` header. The
backend authorizes the report and checks the stored `consent_ai_processing_at`
before downloading the original image from the private Storage bucket. The
request has no body and never accepts an image URL.

The backend revalidates the downloaded bytes as JPEG, PNG or WebP within the
configured size and pixel limits, sends only the image bytes plus description,
locality and optional landmark to the configured provider, validates the strict
`IncidentAnalysisResult`, and persists it in `incident_analyses`.

```json
{
  "report_id": "uuid",
  "analysis_id": "uuid",
  "provider": "mock",
  "model_name": "mock",
  "prompt_version": "incident-analysis-prompt-v1",
  "schema_version": "incident-analysis-result-v1",
  "created_at": "2026-11-10T10:00:00Z",
  "result": {
    "incident_category": "garbage_accumulation",
    "factual_summary": "Visible waste is accumulated beside a roadside area.",
    "visual_observations": ["Discarded items are visible on the ground."],
    "visible_evidence": ["A mixed waste pile is visible in the image."],
    "uncertainties": ["The image does not establish the source or cause."],
    "confidence_level": "medium",
    "requires_human_review": true
  }
}
```

Only one completed assessment is stored per report. A repeat request returns
the persisted safe response without downloading the image or invoking the
provider again. A same-process concurrent request waits for the first request;
the database claim prevents a second provider call across processes. A request
that finds another process actively analyzing returns `409` with
`AI_ANALYSIS_IN_PROGRESS`. Provider failures mark the claim retryable and do
not create a fabricated result.

Missing token returns `401` with `REPORT_ACCESS_TOKEN_REQUIRED`. Invalid or
expired authorization returns the existing generic `404` `REPORT_ACCESS_DENIED`.
Missing consent returns `403` `AI_CONSENT_REQUIRED`; unavailable evidence or
analysis persistence returns a safe `503`; invalid provider output returns
`502` `AI_INVALID_RESPONSE`. No access token, token hash, contact data, raw
prompt, image bytes or private storage path is returned or logged.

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
