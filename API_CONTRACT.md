# API Contract — Nigrani AI MVP

Base path: `/api/v1`. JSON responses use snake_case. UUIDs are strings. All timestamps are ISO-8601 UTC.

## Common conventions

- Backend returns safe error envelope `{ "error": { "code": "...", "message": "...", "request_id": "..." } }`.
- `multipart/form-data` for report creation.
- Max image size: 8 MB; JPEG/PNG/WebP only, validated from bytes.
- Never include PII, raw storage keys or secret values in list responses.
- Every report has an opaque access token returned once; store only its hash in DB. Use a header such as `X-Report-Access-Token` for report-specific operations. Token must be high entropy, compared safely and rate limited.
- Admin/operator social publication actions require a separate protected operator credential/session. Do not ship it to browser bundles.

## Optional sign-in (D-011)

Residents may sign in with Google through Supabase Auth in the browser. The
frontend then sends the Supabase access token to this backend only, as
`Authorization: Bearer <token>`. The backend verifies it with Supabase Auth on each
request and uses only the user id (and email for display).

- Sign-in is optional; anonymous reporting with the report access token is unchanged.
- `POST /api/v1/reports` with a valid bearer links the report to the user.
- Every report endpoint that requires `X-Report-Access-Token` also accepts a
  bearer token instead, but only for reports linked to that user. Owner access does
  not expire after 30 days. A bearer for a different user gets the same generic
  `404` `REPORT_ACCESS_DENIED`. Anonymous reports are never accessible by bearer.
- Sending neither header returns `401` `REPORT_ACCESS_TOKEN_REQUIRED`. An invalid,
  expired or malformed bearer returns `401` `AUTH_INVALID` (sign in again); if
  Supabase Auth cannot be reached, `503` `AUTH_UNAVAILABLE`.
- The Supabase token is never logged, stored or returned.

## `GET /api/v1/me/reports`

Requires a bearer token (else `401` `AUTH_REQUIRED`). Lists the signed-in
resident's own reports, newest first, at most 50.

```json
{
  "email": "resident@example.com",
  "reports": [
    {
      "report_id": "uuid",
      "reference": "NG-2026-ABC234",
      "status": "DRAFT_READY",
      "locality": "Bhalswa Dairy",
      "state_name": "Delhi",
      "city": null,
      "submitted_at": "2026-12-19T09:00:00Z"
    }
  ]
}
```

Open one with `GET /api/v1/reports/{report_id}` using the bearer token.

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
- `state_code` optional: Indian state/UT code (ISO 3166-2:IN without `IN-`, e.g.
  `DL`, `GJ`, `PB`, `HR`, `BR`), case-insensitive; unknown codes are rejected. Used
  for routing. Without it only national contacts can be offered.
- `city` optional, 1–100 chars; matched case-insensitively against city-level
  authority contacts. Use the names from `GET /api/v1/jurisdictions`.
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
  "state_code": "DL",
  "state_name": "Delhi",
  "city": null,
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

## `GET /api/v1/reports/{report_id}/pdf`

The resident's own PDF copy of a report (D-013). Auth like every report route:
`X-Report-Access-Token`, or `Authorization: Bearer` for the signed-in owner.

Response `200`: `Content-Type: application/pdf`,
`Content-Disposition: attachment; filename="nigrani-report-<reference>.pdf"`,
`Cache-Control: no-store`.

Contains: reference, submitted time (IST), status, state, city, locality, landmark,
GPS only if the resident shared it, description, the resident's photo (re-encoded,
EXIF removed), the saved AI assessment with its caution note if one exists, the
handoff statuses (truthful wording: opened is not sent), and the independent-tool
disclaimer. Never contains: the access token, the report UUID, contact details or
storage paths. Text is Latin-1 for now; other scripts (e.g. Hindi) print as `?`.

Errors: `401` `REPORT_ACCESS_TOKEN_REQUIRED`; `404` generic denial; `503`
`REPORT_PDF_FAILED`. If the photo cannot be read, the PDF is still produced without it.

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

## `GET /api/v1/jurisdictions`

Public, no token. Lists the states and cities that have at least one active,
verified authority contact, for the report form's state/city selectors. Returns
coverage only, never contact values. National (`IN`) contacts are not listed.

```json
{
  "states": [
    { "code": "DL", "name": "Delhi", "cities": [] },
    { "code": "GJ", "name": "Gujarat", "cities": ["Ahmedabad"] }
  ]
}
```

`cities` is empty when the state's contacts apply statewide. The form should still
let the resident pick a state that is not listed (any valid `state_code`) or leave
it empty; routing then offers only what exists. Errors: `503` `REPORT_RETRIEVAL_FAILED`.

## `GET /api/v1/geo/reverse?lat=<float>&lon=<float>`

Public, no token (D-012). Suggests state, city and locality for GPS coordinates
using OpenStreetMap Nominatim, so the report form can prefill them. The resident
must be able to see and edit the suggestion before submitting.

- The backend rounds coordinates to 3 decimals (~110 m) before calling Nominatim;
  the browser never calls OSM. Coordinates are not logged or stored by this endpoint.
- At most 1 upstream request per second (requests queue briefly); results are cached
  in memory by rounded point.
- The UI must show the `attribution` text near the suggestion.

Response `200`:

```json
{
  "in_india": true,
  "state_code": "DL",
  "state_name": "Delhi",
  "city": "Delhi",
  "locality": "Bhalswa Dairy, North West Delhi",
  "attribution": "© OpenStreetMap contributors"
}
```

`state_code` uses the same codes as `POST /reports` (null if the state is not
recognised). Postcode, road and house details are never returned. Outside India:
`in_india: false` and all place fields null. Errors: `422` `VALIDATION_ERROR`
(missing/out-of-range/non-finite lat/lon); `503` `GEOCODING_UNAVAILABLE` (enter
the location manually).

## `POST /api/v1/reports/{report_id}/complaint-draft`

Implemented in M3.1/M3.2. Requires `X-Report-Access-Token` and a `COMPLETED`
analysis. The resident's reviewed values, not the model output, drive the draft
and route. The draft is a deterministic template (no model call). No send action,
no Gmail URL and no handoff record are created here.

Request (JSON, unknown fields rejected):

```json
{
  "reviewed_category": "garbage_accumulation",
  "reviewed_summary": "Mixed waste is piled beside the road next to a water body.",
  "human_confirmed": true,
  "include_coordinates": false
}
```

- `reviewed_category`: one of the `IncidentAnalysisResult.incident_category` values
  (`garbage_accumulation`, `suspected_open_waste_burning`, `visible_smoke_or_haze`,
  `sewage_or_stagnant_water`, `construction_dust_or_debris`, `other`, `unclear`).
  The resident may keep or change the AI's category.
- `reviewed_summary`: 10–1000 chars; the resident-edited factual summary.
- `human_confirmed`: must be `true`, else `422` `HUMAN_REVIEW_REQUIRED`.
- `include_coordinates`: optional, default `false`. Coordinates are added to the
  private draft only when `true` and the report has stored coordinates.

Response `200`:

```json
{
  "report_id": "uuid",
  "reference": "NG-2026-ABC234",
  "reviewed_category": "garbage_accumulation",
  "route": {
    "status": "SUGGESTED",
    "recommended_contact_id": "uuid-1",
    "reason": "Suggested for this category in your area: Municipal Corporation of Delhi (MCD) (email). This is a suggestion, not a guarantee of jurisdiction; you choose where to send."
  },
  "channels": [
    {
      "contact_id": "uuid-1",
      "authority_name": "Municipal Corporation of Delhi (MCD)",
      "label": "Municipal Corporation of Delhi (MCD) (email)",
      "kind": "EMAIL",
      "destination": "support-mcd@mcd.nic.in",
      "recommended": true
    },
    {
      "contact_id": "uuid-2",
      "authority_name": "CM Jan Sunwai (Delhi)",
      "label": "CM Jan Sunwai (Delhi) (official portal)",
      "kind": "PORTAL",
      "destination": "https://cmjansunwai.delhi.gov.in/onlineComplaint",
      "recommended": false
    }
  ],
  "draft": {
    "subject": "Resident report NG-2026-ABC234: garbage accumulation at Bhalswa Dairy, Delhi",
    "body": "Dear Sir/Madam,\n\n..."
  },
  "contact_included": false,
  "coordinates_included": false,
  "attachment_instruction": "Attach the original incident photo yourself before sending or submitting. Nigrani AI cannot attach it for you.",
  "disclaimer": "Nigrani AI is an independent citizen reporting tool, not a government department. This draft is not sent or submitted until you send or submit it yourself.",
  "generated_at": "2026-12-19T10:00:00Z"
}
```

- Routing (deterministic, never from model output or the request): active rows
  of the `authority_contacts` table (migration 0004) for the report's
  `state_code`/`city`, plus national (`IN`) rows. Only `EMAIL` and `PORTAL`
  contacts are complaint channels. A contact matches when its `categories`
  include the resident's `reviewed_category` (or are empty = any). The
  recommendation is the most local match (city > state > national), then lowest
  `priority`, then email before portal.
- `route.status` is `SUGGESTED` or `NEEDS_MANUAL_REVIEW` (`recommended_contact_id:
  null`): category `unclear`, no state on the report, no contact for the category
  in the area, or no contacts at all. `reason` says which.
- `channels` lists every active private contact for the area, recommended first;
  it may be empty. `kind` is `EMAIL` (destination is an email address) or
  `PORTAL` (https URL). Pass the chosen `contact_id` to handoff.
- The location line in the draft adds city/state when they are not already in
  the locality text.
- Contact details appear in `draft.body` only when the report was created with
  `include_contact_in_complaint=true`; `contact_included` says whether they did.
- The subject/body are editable by the resident; M3.4/M3.5 handoff will accept
  the edited text.
- Side effects: stores `reviewed_summary` in `reports.resident_description`, sets
  report status `DRAFT_READY` (unless `CLOSED`), and appends a
  `COMPLAINT_DRAFT_READY` event (category/route metadata only; no PII). Calling
  again regenerates the draft and appends another event.

Errors: `401` `REPORT_ACCESS_TOKEN_REQUIRED`; `404` `REPORT_ACCESS_DENIED`
(generic, throttled); `409` `ANALYSIS_NOT_READY`; `422` `HUMAN_REVIEW_REQUIRED`;
`422` `VALIDATION_ERROR` (bad category, summary length, non-boolean flags, unknown
fields); `503` `COMPLAINT_DRAFT_PERSISTENCE_FAILED` / `REPORT_RETRIEVAL_FAILED`.

## `POST /api/v1/reports/{report_id}/handoff`

Implemented in M3.4/M3.5. Requires `X-Report-Access-Token`, report status
`DRAFT_READY` (call complaint-draft first) and explicit approval. Nothing is
sent by the backend: no SMTP, no Gmail OAuth, no portal automation.

Request (JSON, unknown fields rejected; the destination is never accepted from the client):

```json
{
  "contact_id": "uuid-1",
  "subject": "resident-edited subject (1–200 chars)",
  "body": "resident-edited body (20–5000 chars)",
  "user_approved": true
}
```

`contact_id` must be one of the complaint-draft `channels` for this report: an
active `EMAIL`/`PORTAL` contact for the report's area. Otherwise `409`
`CHANNEL_NOT_AVAILABLE` (inactive, other state/city, social, unknown).

Response `200` (email channel):

```json
{
  "submission_id": "uuid",
  "contact_id": "uuid-1",
  "authority_name": "Municipal Corporation of Delhi (MCD)",
  "kind": "EMAIL",
  "status": "COMPOSE_OPENED",
  "destination": "verified-address@example",
  "compose_url": "https://mail.google.com/mail/?view=cm&fs=1&to=...&su=...&body=...",
  "fallback_url": "mailto:verified-address@example?subject=...&body=...",
  "official_url": null,
  "copy_text": "subject\n\nbody",
  "attachment_instruction": "Attach the original incident photo yourself before sending or submitting. Nigrani AI cannot attach it for you.",
  "next_step": "Your email app will open with the complaint filled in. Attach the photo, check the text and press Send yourself. It is not sent until you do.",
  "created_at": "2026-12-19T10:00:00Z"
}
```

Portal contacts return `kind: "PORTAL"`,
`status: "PORTAL_OPENED"`, `official_url` set, `compose_url`/`fallback_url` null,
and the same `copy_text`/`attachment_instruction`; `next_step` tells the resident
to paste the text and complete login/OTP/submission on the portal themselves.

- Status values are the stored `report_submissions.status` values
  `COMPOSE_OPENED` / `PORTAL_OPENED` (the earlier draft names
  `*_OPENED_PENDING` were dropped because the database check constraint does not
  allow them). They mean "handoff issued for the resident to open", never sent or submitted.
- The frontend should open `compose_url` (or `official_url`) in a new tab in
  response to the resident's click, and offer `fallback_url` ("use my default
  email app") and `copy_text`. Very long bodies may be cut by some mail clients;
  `copy_text` is the fallback.
- Side effects: inserts a `report_submissions` row (`channel` `EMAIL`/`PORTAL`,
  `authority_contact_id`, `authority_name`, destination from the contacts table,
  resident's subject/body, `approved_at`), sets `reports.consent_private_handoff_at`
  if not already set, appends `HANDOFF_COMPOSE_OPENED` / `HANDOFF_PORTAL_OPENED`
  event (no body, recipient or contact). Each call creates a new handoff record.
- Compose URLs are never logged.

Errors: `401` `REPORT_ACCESS_TOKEN_REQUIRED`; `404` `REPORT_ACCESS_DENIED`;
`409` `COMPLAINT_DRAFT_REQUIRED`; `409` `CHANNEL_NOT_AVAILABLE`; `422`
`USER_APPROVAL_REQUIRED`; `422` `VALIDATION_ERROR`; `503` `HANDOFF_PERSISTENCE_FAILED`.

## `GET /api/v1/reports/{report_id}/submissions`

Implemented in M3.6. Requires `X-Report-Access-Token`. Returns this report's
private handoff statuses only (no recipient, subject, body or contact data), so
the UI can show per-channel status after a page reload.

```json
{
  "report_id": "uuid",
  "submissions": [
    {
      "submission_id": "uuid",
      "kind": "PORTAL",
      "authority_name": "CM Jan Sunwai (Delhi)",
      "status": "USER_CONFIRMED_SUBMITTED",
      "self_reported": true,
      "acknowledgement_reference": "MCD/2026/12345",
      "acknowledgement_reference_source": "RESIDENT",
      "created_at": "2026-12-19T10:00:00Z",
      "confirmed_at": "2026-12-19T10:20:00Z"
    }
  ]
}
```

`status` is one of `COMPOSE_OPENED`, `PORTAL_OPENED`, `USER_CONFIRMED_SENT`,
`USER_CONFIRMED_SUBMITTED`. `authority_name` may be `null` for records created
before migration 0004 (legacy channels map to `kind`). Ordered oldest first. Errors: `401`, `404`
`REPORT_ACCESS_DENIED`, `503` `REPORT_RETRIEVAL_FAILED`.

## `POST /api/v1/reports/{report_id}/social-drafts`

D-004 revised 2026-12-19: the **resident posts from their own account**. Nigrani
AI never posts (no X API, no Meta Graph API, no auto-posting). Requires
`X-Report-Access-Token`, a prior complaint-draft (resident-reviewed summary and
category) and a separate public-sharing consent.

Request (JSON, unknown fields rejected; the client cannot supply post text):

```json
{ "platform": "X", "consent_public_sharing": true }
```

`platform` is `X`, `FACEBOOK` or `INSTAGRAM`. `consent_public_sharing` must be
`true`, else `422` `PUBLIC_SHARING_CONSENT_REQUIRED`. AI-processing or complaint
consent never implies public consent.

Response `200`:

```json
{
  "submission_id": "uuid",
  "platform": "X",
  "channel": "SOCIAL_X",
  "status": "SOCIAL_READY",
  "text": "Possible garbage accumulation reported in Bhalswa Dairy, Delhi. Mixed waste is piled beside the road. @MCD_Delhi please check and take action. (via Nigrani AI, independent citizen tool)",
  "character_count": 186,
  "character_limit": 280,
  "public_locality": "Bhalswa Dairy, Delhi",
  "authority_tags": [
    { "authority_name": "Municipal Corporation of Delhi (MCD)", "handle": "MCD_Delhi", "profile_url": "https://x.com/MCD_Delhi" }
  ],
  "share_url": "https://x.com/intent/tweet?text=Possible%20garbage...",
  "image_included": false,
  "privacy_notes": [
    "Your name, phone, email, landmark and exact coordinates are never included.",
    "This will be public on your own account. Nigrani AI does not add your photo; if you add one, make sure no faces, number plates or home details are visible."
  ],
  "posting_note": "Nothing is posted automatically. \"Open X\" fills in the text; check it and press Post yourself from your own account. A social post is not an official complaint.",
  "created_at": "2026-12-19T10:00:00Z"
}
```

- `authority_tags`: up to 2 verified accounts from `authority_contacts` for this
  platform, the report's area and the reviewed category (most local first). X and
  Instagram tags appear in `text` as `@handle`; Facebook uses the authority name.
  Empty when nothing verified is on file (a privacy note says no one is tagged).
- `share_url`: X only — `https://x.com/intent/tweet?text=<url-encoded text>`. The
  frontend opens it in a new tab on the resident's click; the resident presses
  Post. `null` for Facebook/Instagram, which do not accept prefilled text from a
  website: show "Copy text" and link to each tag's `profile_url`.
- Text is a fixed template from the resident-reviewed summary and category (no
  model call). Contact name/email/phone, landmark, emails, phone-like numbers
  (7+ digits), links and coordinates are replaced with `[removed]`; when that
  happens the first privacy note says so.
- `public_locality` keeps only comma-separated locality parts with no digits
  (drops house numbers and PIN codes) plus the state name; if nothing safe
  remains it falls back to city/state, or "the reported area". The report
  reference, landmark and coordinates are never included.
- X text is kept within 280 characters (plain character count, an approximation
  of X's own counting). Facebook/Instagram have `character_limit: null`.
- `image_included` is always `false`: Nigrani AI never attaches the photo.
- Side effects: inserts a `report_submissions` row (`SOCIAL_X` /
  `SOCIAL_FACEBOOK` / `SOCIAL_INSTAGRAM`, `SOCIAL_READY`, post text as body,
  first tag's contact id/name), sets `reports.consent_public_sharing_at` if not
  already set, appends a `SOCIAL_DRAFT_READY` event (no post text). Each call
  creates a new draft.
- Social drafts are not returned by `GET /submissions` (private channels only).

Errors: `401`; `404` `REPORT_ACCESS_DENIED`; `409` `REVIEW_REQUIRED` (no reviewed
summary/category yet); `422` `PUBLIC_SHARING_CONSENT_REQUIRED`; `422`
`VALIDATION_ERROR`; `503` `SOCIAL_DRAFT_PERSISTENCE_FAILED` / `REPORT_RETRIEVAL_FAILED`.

## Social publication tracking

There is no publication endpoint in the MVP. The resident posts from their own account (D-004 revised); the app does not track whether they posted. For the internal demo, keep the actual post URL in an internal note or omit it; do not expose an unauthenticated endpoint to mark posts published. A future release may add a protected operator console.

## `POST /api/v1/reports/{report_id}/submission-confirmation`

Implemented in M3.6. Requires `X-Report-Access-Token`. The resident says they
sent the email / submitted on the portal themselves. This is recorded as
self-reported, never as an official acknowledgement; `ACKNOWLEDGED`/`RESOLVED`
are never set by this endpoint.

Request:

```json
{
  "submission_id": "uuid",
  "acknowledgement_reference": "optional, 1–100 chars, letters/digits and . / _ # : - space"
}
```

- The backend derives the new status from the kind: `EMAIL` →
  `USER_CONFIRMED_SENT`; `PORTAL` → `USER_CONFIRMED_SUBMITTED`.
- Allowed from `COMPOSE_OPENED`/`PORTAL_OPENED`. Calling again on an already
  confirmed submission only adds/updates `acknowledgement_reference`; the first
  confirmation time is kept and no duplicate timeline event is added.
- Response `200`: one `SubmissionSummary` object (same shape as an item in
  `GET /submissions`), with `self_reported: true` and
  `acknowledgement_reference_source: "RESIDENT"` when a number was given.
- Appends `USER_CONFIRMED_SENT` / `USER_CONFIRMED_SUBMITTED` event labelled
  self-reported (acknowledgement number not included in the event).

Errors: `401`; `404` `REPORT_ACCESS_DENIED`; `404` `SUBMISSION_NOT_FOUND`
(unknown id or belongs to another report); `409` `SUBMISSION_NOT_CONFIRMABLE`;
`422` `VALIDATION_ERROR`; `503` `HANDOFF_PERSISTENCE_FAILED`.

## `GET /api/v1/reports`

No public all-reports listing. For MVP, require operator authentication or scope to reports whose access token is supplied. Do not implement a publicly accessible global dashboard.
