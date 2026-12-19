# Data Model — Supabase PostgreSQL

## 1. Conventions

- UUID primary keys; UTC `timestamptz` timestamps.
- Use SQL migration files under `supabase/migrations/` and execute them via Supabase SQL Editor for MVP.
- RLS enabled on all application tables. Keep policies closed to `anon` and `authenticated` for MVP because all access goes through FastAPI using a backend-only Supabase secret key. The key bypasses RLS, so backend authorization is mandatory.
- Never expose private evidence bucket or contact data in a public list endpoint.
- Database contains metadata and opaque storage keys, not image bytes.

## 2. Tables

### `reports`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | server-generated |
| `reference` | text unique | human-friendly `NG-YYYY-xxxxxx` |
| `access_token_hash` | text | hash of one-time returned report access token; never store raw token |
| `idempotency_key_hash` | text nullable unique | hash of optional client idempotency key; never store the raw key |
| `idempotency_payload_hash` | text nullable | hash of canonical validated multipart fields and exact image bytes |
| `status` | text | `RECEIVED`, `ANALYSIS_PENDING`, `ANALYSIS_READY`, `NEEDS_REVIEW`, `DRAFT_READY`, `CLOSED` |
| `category` | text nullable | resident-confirmed category |
| `user_description` | text | original resident observation |
| `resident_description` | text nullable | edited factual text |
| `locality` | text | required broad locality |
| `landmark` | text nullable | optional |
| `latitude` / `longitude` | numeric nullable | only if user explicitly shares; precise coordinates remain private |
| `image_storage_key` | text | opaque object key in private bucket |
| `image_mime_type` | text | validated from bytes |
| `image_size_bytes` | bigint | validated size |
| `contact_name` / `contact_email` / `contact_phone` | text nullable | PII, not returned in list responses |
| `include_contact_in_complaint` | boolean | defaults false |
| `consent_ai_processing_at` | timestamptz | required for AI processing |
| `consent_private_handoff_at` | timestamptz nullable | set when user approves private handoff |
| `consent_public_sharing_at` | timestamptz nullable | separate explicit opt-in; null/unchecked by default |
| `created_at` / `updated_at` | timestamptz | server time |

### `incident_analyses`

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `report_id` | uuid FK | unique; one analysis claim/result per report for MVP |
| `provider` | text | `mock` or `adk_gemini` |
| `model_name` | text | configured model id or `mock` |
| `analysis_status` | text | `PROCESSING`, `COMPLETED` or retryable `FAILED` |
| `result` | jsonb nullable | validated `IncidentAnalysisResult` object; populated only when completed |
| `incident_category` | text nullable | current strict category enum |
| `factual_summary` | text nullable | validated cautious summary |
| `visual_observations` | jsonb nullable | validated visible observations |
| `visible_evidence` | jsonb nullable | validated supporting evidence |
| `confidence_level` | text nullable | `low`, `medium`, `high`, `unknown` |
| `requires_human_review` | boolean nullable | must be true when populated |
| `incident_type` | text | constrained enum-like value |
| `observations` | jsonb | visible observations only |
| `uncertainties` | jsonb | limitations/missing data |
| `confidence_band` | text | `LOW`, `MEDIUM`, `HIGH`, `UNKNOWN`; no fabricated percentage |
| `suggested_route` | text | compatibility placeholder `NEEDS_MANUAL_REVIEW`; routing remains separate and deterministic |
| `raw_provider_output_redacted` | jsonb nullable | unused by M2.3; never persist raw PII/prompt |
| `prompt_version` | text | stable identifier, never prompt text |
| `schema_version` | text | stable output schema identifier |
| `created_at` | timestamptz | claim creation timestamp |
| `completed_at` | timestamptz nullable | successful assessment timestamp |

### `report_submissions`

Tracks each handoff/channel independently.

| Column | Type | Notes |
|---|---|---|
| `id` | uuid PK | |
| `report_id` | uuid FK | |
| `channel` | text | `CPCB_EMAIL`, `MCD_GUIDED`, `CM_JANSUNWAI_GUIDED`, `CPCB_SOCIAL_X`, `CPCB_SOCIAL_FACEBOOK` |
| `status` | text | `DRAFT_READY`, `USER_APPROVED`, `COMPOSE_OPENED`, `PORTAL_OPENED`, `COPIED`, `USER_CONFIRMED_SENT`, `USER_CONFIRMED_SUBMITTED`, `SOCIAL_READY`, `MANUALLY_PUBLISHED`, `ACKNOWLEDGED`, `RESOLVED`, `CANCELLED` |
| `recipient_or_url` | text nullable | only verified/configured destination; don't accept from model |
| `subject` | text nullable | private email subject |
| `body` | text | draft text |
| `post_url` | text nullable | verified public post URL only after manual publication |
| `acknowledgement_reference` | text nullable | user/authority supplied, never invented |
| `approved_at` / `completed_at` | timestamptz nullable | |
| `created_at` / `updated_at` | timestamptz | |

### `report_events`

Append-only timeline. Fields: `id`, `report_id`, `event_type`, `channel` nullable, `message_safe` (no PII), `metadata_safe` JSONB, `created_at`.

### `authority_contacts` (migration 0004)

Verified authority channels used for routing and social tags. Columns: `id`, `state_code` (ISO 3166-2:IN code without `IN-`, or `IN` = national), `city` (null = statewide), `authority_name`, `channel_type` (`EMAIL`/`PORTAL`/`X`/`FACEBOOK`/`INSTAGRAM`), `value` (email or https URL), `handle` (X/Instagram username without `@`), `categories` (incident categories; empty = any), `priority` (lower first), `source_url` (https, official site), `verified_at`, `active` (requires `verified_at`), `notes`. RLS enabled with no policies: backend secret key only. Edit rows in the Supabase Table Editor.

Migration 0004 also adds `reports.state_code`, `reports.city`, `report_submissions.authority_contact_id` and `report_submissions.authority_name`, and widens the submissions channel check to `EMAIL`, `PORTAL`, `SOCIAL_X`, `SOCIAL_FACEBOOK`, `SOCIAL_INSTAGRAM` (legacy values kept).

### `reports.user_id` (migration 0005)

Optional owner (`auth.users.id`, `on delete set null`) for reports created while signed in. Indexed by `(user_id, created_at desc)`. Null for anonymous reports.

## 3. Storage

Create a **private** Supabase Storage bucket:

- ID: `incident-evidence`
- MIME allowlist: JPEG, PNG, WebP
- Application upload limit: 8 MB (Supabase Free maximum global file limit is higher, but app enforces 8 MB).
- Opaque object key: `{report_uuid}/{random_uuid}.{ext}`
- No public object URLs.
- Use short-lived signed URL only if a browser preview needs one; preferably stream image through an authorised backend endpoint.

## 4. Indexes

- `reports(reference)` unique.
- `reports(created_at desc)`.
- `reports(status, created_at desc)`.
- `incident_analyses(report_id)`.
- `report_submissions(report_id, created_at desc)`.
- `report_events(report_id, created_at asc)`.

## 5. SQL migration requirements

Codex must generate `supabase/migrations/0001_init.sql` with:
- Tables, constraints, enums/check constraints and indexes.
- `updated_at` trigger if used.
- RLS enabled on all app tables.
- No permissive public policies.
- Private Storage bucket setup or clear dashboard instructions.

M1.7 adds `supabase/migrations/0002_report_idempotency.sql`. It adds the two
nullable hash columns and a database uniqueness constraint on
`reports.idempotency_key_hash`; no raw idempotency key or raw access token is
stored. The paired hash check ensures a key cannot exist without its payload
fingerprint.

M2.3 adds `supabase/migrations/0003_incident_analysis_m23.sql`. It preserves
the applied M0/M1 migrations and adds the current validated result fields,
provider/model and prompt/schema version metadata, completion state and
timestamp. The existing unique `incident_analyses.report_id` is used as the
database claim that prevents duplicate concurrent provider calls. Failed
claims are reusable for a later retry; processing claims are not overwritten.

M3.2 needs no migration. The complaint-draft endpoint writes the resident-reviewed
summary to the existing `reports.resident_description`, sets `status` to
`DRAFT_READY`, and appends a `COMPLAINT_DRAFT_READY` row to `report_events`. The
resident-confirmed category is kept in that event's `metadata_safe`, not in
`reports.category`, because the M2 category values differ from the legacy
`reports.category` check list (see `_LEGACY_INCIDENT_TYPES`); mapping would be lossy.

The owner runs this SQL in Supabase SQL Editor. Codex must not claim the migration ran unless the owner confirms success or a real database connection verifies it.
