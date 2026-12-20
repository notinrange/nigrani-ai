# Nigrani AI QA Audit Report

Date: 2026-11-08

## Scope

This audit covers the currently implemented FastAPI report intake/persistence flow and the React/Vite report form. Gemini, ADK, Jev, government submission, social publishing and database schema changes were not added or tested.

## 1. Tests executed

### Backend

Commands:

```bash
cd backend
./.venv/bin/python -m pytest -q
AI_PROVIDER=mock .venv/bin/python - <<'PY'
from app.main import app
paths = app.openapi()["paths"]
print("report_post=", "post" in paths["/api/v1/reports"])
print("report_get_endpoint=", "/api/v1/reports/{report_id}" in paths)
PY
AI_PROVIDER=mock timeout 5 .venv/bin/uvicorn app.main:app --port 8004
```

Results:

- `31 passed` in `19.98s` for the full backend suite.
- FastAPI import/OpenAPI check: `report_post=True`; `report_get_endpoint=False`.
- Uvicorn remained running until the five-second verification timeout; no startup traceback occurred.

Covered backend behavior:

- Report creation through the multipart route with mocked Supabase client.
- JPEG, PNG and WebP acceptance.
- File-size and pixel-count limits.
- Corrupt image rejection.
- Spoofed/invalid image signature rejection.
- Missing or false AI-processing consent.
- Storage upload failure.
- Database persistence failure.
- Storage cleanup after database failure.
- Unique conflict/duplicate persistence failure.
- Opaque storage paths and overwrite prevention.
- Cryptographic token generation, correct-token hash verification and wrong-token rejection at helper level.
- Raw access token absent from the persistence record.

### Frontend

Commands:

```bash
cd frontend
npm run typecheck
npm test
npm run build
npm run dev -- --host 127.0.0.1
```

Results:

- TypeScript check: passed with exit code 0.
- Vitest: 3 files, 10 tests passed.
- Production build: passed; Vite transformed 1,593 modules and generated the production bundle.
- Vite startup: sandboxed attempt was blocked by `EPERM` on port 5173. An approved outside-sandbox retry started successfully on port 5174 because port 5173 was already in use.

Frontend behavior inspected:

- Required image, description, locality and AI-consent validation.
- 10–2000 character description validation.
- Optional landmark, coordinates and contact fields.
- JPEG/PNG/WebP and 8 MB client-side upload guardrails.
- Multipart field names and `POST /api/v1/reports` request construction.
- Loading state and disabled submit button while the request is pending.
- Server-error and network-error states without displaying a false `RECEIVED` result.
- Duplicate-submit guard via `isSubmitting`.
- Mobile-first responsive classes and existing 390px mobile/desktop screenshots.

## 2. Pass/fail results

| Area | Result | Evidence |
|---|---|---|
| Backend pytest | PASS | 31 tests passed |
| Multipart report creation | PASS | Route and mocked Supabase persistence tests |
| JPEG/PNG/WebP | PASS | Parameterized backend tests |
| Size/pixel limits | PASS | Backend validation tests |
| Corrupt/spoofed files | PASS | Signature and decode tests |
| Missing consent | PASS | Schema validation tests |
| Storage failure handling | PASS | Mocked adapter/service tests |
| Database persistence failure | PASS | Mocked repository tests |
| Cleanup after DB failure | PASS | Uploaded object deletion asserted |
| Access-token hash helper | PASS | Correct and wrong token checks |
| Report access endpoint | NOT AVAILABLE | M1.6 endpoint does not exist |
| Wrong token/report ID API tests | BLOCKED | No report retrieval endpoint exists |
| TypeScript | PASS | `npm run typecheck` |
| Frontend component tests | PASS | 10 tests passed |
| Frontend production build | PASS | `npm run build` |
| Frontend dev startup | PASS WITH ENVIRONMENT NOTE | Started on port 5174 after 5173 was occupied |
| Mobile visual review | PASS | Existing report/landing mobile screenshots inspected |

## 3. Bugs and gaps discovered

### High priority: report access control is not implemented

`API_CONTRACT.md` requires:

```text
GET /api/v1/reports/{report_id}
X-Report-Access-Token: <token>
```

The FastAPI application currently exposes only `POST /api/v1/reports`. Therefore:

- A resident cannot retrieve a persisted report through the backend.
- Wrong-token rejection cannot be tested at HTTP level.
- Wrong-report-ID rejection cannot be tested at HTTP level.
- The dashboard remains session-only and does not verify the token against Supabase.

This is the explicitly tracked M1.6 gap, not an unannounced endpoint change.

### Medium priority: no idempotency key

The current API contract has no idempotency-key field. Retrying the same client submission can create another report. Random report references, UUID-scoped object paths and `upsert=false` prevent accidental object overwrites, but they do not deduplicate identical retries.

### Test coverage gap: frontend duplicate-submit behavior

The implementation contains an `isSubmitting` guard, but the current frontend test suite does not have a dedicated assertion that two rapid submits produce one network request. This should be added before treating the frontend integration as fully regression-covered.

## 4. Security audit

### Passed checks

- No Supabase browser client exists in frontend source.
- No Supabase secret, Gemini key or Jev key was found in frontend source or the generated `frontend/dist` bundle.
- No tracked real `.env`, private key or certificate file was found.
- Supabase secret configuration is backend-only through `SecretStr` settings.
- The migration sets `incident-evidence` to private, enables RLS on application tables and creates no public storage policies.
- Storage paths use UUIDs and do not use the original file name.
- No public image URL is generated.
- Raw report access tokens are stored only in session-scoped frontend storage and are not placed in URLs.
- Backend error handlers do not expose SDK, database, URL or secret details.
- No backend logging of images, tokens, contact fields or exact coordinates was found.
- CORS uses configured origins and allows the required `GET`/`POST` methods; the local example is `http://localhost:5173`.

### Remaining security concerns

- Report-token authorization is not available until M1.6.
- Public deployment still needs rate limiting/abuse controls, retention/deletion handling and production-origin CORS configuration.
- The private bucket state was inspected in migration source but not independently verified through a live storage operation during this audit.

## 5. Recommended fixes

1. Implement M1.6: token-authenticated `GET /api/v1/reports/{report_id}` with safe wrong-token and wrong-ID responses.
2. Add a dedicated frontend duplicate-submit test.
3. Decide and document an idempotency strategy before public use; do not add a new request field without updating `API_CONTRACT.md` and documenting the schema reason.
4. Run one safe demo upload against the owner-confirmed Supabase project and verify the object is private and the database row contains only the opaque storage key and token hash.
5. Add rate limiting or equivalent abuse protection before public deployment.

## 6. Remaining blockers

- M1.6 report retrieval and token authorization are not implemented.
- Wrong-token and wrong-report-ID API tests remain blocked by the missing endpoint.
- Live Supabase Storage/database persistence was not exercised in this automated audit; mocked adapters were used as required for unit tests.
- Port 5173 was occupied during frontend startup verification; Vite successfully selected port 5174.

## Code changes made during this audit

No application code was changed. `TEST_REPORT.md` was added and `TASK.md` was updated with these verified results.

## 7. M1.6 retrieval addendum — 2026-11-08

The previously documented missing report-retrieval endpoint is now implemented and verified with focused unit tests. This addendum supersedes the M1.6 gap statements above; the earlier findings remain as the historical QA baseline.

### Tests executed

From `backend`:

```bash
AI_PROVIDER=mock .venv/bin/python -m pytest -q
git diff --check
```

### Results

- Backend pytest: PASS — 42 tests passed in 7.70s.
- Diff whitespace check: PASS.
- Authorized report retrieval: PASS.
- Wrong token, wrong report ID, malformed ID and expired token rejection: PASS.
- Missing-token rejection and repeated-failure throttling: PASS.
- Header-only token declaration with no query-token parameter: PASS.
- Private signed evidence URL issued only after authorization: PASS.
- Response leakage checks for token hash, storage path and contact data: PASS.

### M1.6 implementation notes

- `GET /api/v1/reports/{report_id}` accepts only `X-Report-Access-Token`.
- Invalid, expired, malformed and unknown report access attempts use a generic denial response.
- Evidence remains in the private bucket; the response contains only a short-lived signed URL and expiry timestamp.
- Token expiry is derived from `created_at` and `REPORT_ACCESS_TOKEN_TTL_DAYS`; no schema change was needed.
- Failed-access throttling is process-local and is not sufficient as the only control for a multi-instance public deployment.

### Remaining blockers

- Live Supabase retrieval and signed URL generation still require owner-environment verification against the already-applied migration and private `incident-evidence` bucket.
- Frontend report-detail/dashboard integration is outside M1.6.

## 8. M1.7 idempotency addendum — 2026-11-08

### Tests executed

From `backend`:

```bash
AI_PROVIDER=mock .venv/bin/python -m pytest -q
AI_PROVIDER=mock .venv/bin/python -c 'from app.main import app; ...'
git diff --check
```

### Results

- Backend pytest: PASS — 52 tests passed.
- Application import and OpenAPI inspection: PASS.
- Diff whitespace check: PASS.
- Idempotency-key format validation: PASS.
- Same-key/same-payload retry without duplicate: PASS.
- Same-key/different-payload conflict: PASS.
- Storage and database failure recovery: PASS.
- Concurrent same-key requests create one database record: PASS.
- Database-level conflict mapping: PASS.
- Raw access token is not stored or replayed on idempotent retry: PASS.

### Security and migration notes

- `Idempotency-Key` is optional for backward compatibility and is accepted only on `POST /api/v1/reports`.
- Only SHA-256 hashes of the idempotency key and payload are persisted.
- The original raw report access token remains returned once only; replay responses contain `access_token: null`.
- Migration required: `supabase/migrations/0002_report_idempotency.sql`.

### Remaining blockers

- The owner must run `0002_report_idempotency.sql` in Supabase after `0001_init.sql`.
- Live Supabase concurrency and migration verification were not performed in automated tests.

## 9. M1.8 reference lookup addendum — 2026-11-08

### Tests executed

```bash
cd backend
AI_PROVIDER=mock .venv/bin/python -m pytest -q
git diff --check
```

### Results

- Backend pytest: PASS — 58 tests passed in 8.00s.
- Valid reference plus token: PASS.
- Invalid reference: PASS; generic authorization denial and no evidence signing.
- Incorrect token: PASS.
- Expired token: PASS.
- Unauthorized access to another report: PASS.
- Existing UUID report retrieval endpoint: PASS; retained unchanged.
- Shared authorization behavior: PASS; reference and UUID paths use the same service authorization and response assembly.
- Application import and OpenAPI route/header verification: PASS.

### Remaining blockers

- Live Supabase reference lookup was not executed in automated tests; mocked repository and storage adapters were used.

## 10. Frontend Report Lookup Integration & Debugging Addendum — 2026-11-08

### Scope

Audited and debugged the frontend "My Report" page integration with `GET /api/v1/reports/lookup/{reference}` and header `X-Report-Access-Token`.

### Root causes identified & resolved

1. **Token Retrieval from Browser Session State**:
   - *Cause*: If a user had an active report session stored in `sessionStorage` but did not manually re-type the token into the password field, `handleLookup` rejected the action with "Access Token Required".
   - *Fix*: Updated `handleLookup` and `DashboardShell` to automatically retrieve the token from the active session state (`session?.access_token`), while preserving manual entry overrides. Added a synchronization effect on mount.
2. **API Base URL & Endpoint Path Construction**:
   - *Cause*: Variable `VITE_API_BASE_URL` formatting (host-only vs host with `/api/v1` vs undefined) could cause path construction to duplicate or omit `/api/v1`.
   - *Fix*: Implemented `buildApiUrl` in `frontend/src/services/api.ts` that safely normalizes the host and guarantees the exact contract URL `{API_BASE_URL}/api/v1/reports/lookup/{reference}` in all environments.
3. **Reference Sanitization & Encoding**:
   - *Cause*: Copy-pasted references with whitespace or lowercase characters failed regex validation.
   - *Fix*: Sanitized with `replace(/\s+/g, '').toUpperCase()` before `encodeURIComponent()`.
4. **Loading & Error State Handling**:
   - Added disabled input states and loading indicator ("Looking Up Report...") during dispatch.
   - Handled 401 (`REPORT_ACCESS_TOKEN_REQUIRED`), 404 (`REPORT_ACCESS_DENIED`), network errors, and expired private image URLs with "Refresh Image Link" action.

### Tests executed

```bash
cd frontend
npm run typecheck
npm test -- --run
npm run build
```

### Results

- TypeScript check (`tsc -b`): PASS (0 errors).
- Vitest: PASS — 3 test files, 18 tests passed (100% pass rate).
- Production build (`vite build`): PASS — 1,593 modules transformed, bundle generated in `frontend/dist/`.
- Verified test cases:
  1. Correct reference + token lookup rendering real backend data, photograph and server events.
  2. Wrong token (404 `REPORT_ACCESS_DENIED`) error state.
  3. Invalid reference format (`NG-YYYY-XXXXXX`) client validation without network request.
  4. Network failure handling.
  5. Loading state during in-flight lookup (disabled inputs + spinner).
  6. Automatic access token retrieval from active browser session state.
  7. Expired signed image URL detection and refresh flow.

## 11. Frontend Device Removal & Credential Management Addendum — 2026-11-08

### Scope

Addressed frontend report removal, state retention clarity, credential management, and receipt actions:
1. Removed misleading destructive Delete action (`Trash2` icon/button).
2. Renamed local report clearance to "Remove from this device".
3. Added explicit confirmation explaining that local removal only clears browser session memory and does **not** delete incident reports or evidence from the Nigrani AI server.
4. Integrated "My Report" tracking with live `GET /api/v1/reports/lookup/{reference}` and `X-Report-Access-Token`.
5. Removed any assumption that Redux or client storage maintains a multi-report list on the device; updated empty state to clarify that reports are private and retrieved individually with reference + token.
6. Displayed actual Reference and raw Access Token on report intake success screen (`ReportForm.tsx`).
7. Added "Copy Credentials" action with feedback and "Download Receipt (.txt)" action generating a text receipt containing reference, access token, and security warnings.
8. Enforced zero `localStorage` usage, zero credential logging (`console.log`), and strict session-scoping.
9. Added tests covering device removal confirmation/cancellation, lookup, receipt download, and simulated application refresh.

### Tests executed

```bash
cd frontend
npm run typecheck
npm test -- --run
npm run build
cd ../backend && .venv/bin/pytest backend
```

### Results

- TypeScript check (`tsc -b`): PASS (0 errors).
- Vitest: PASS — 3 test files, 24 tests passed (100% pass rate).
- Production build (`vite build`): PASS — 1,593 modules transformed, bundle generated in `frontend/dist/` in 44.37s.
- Backend pytest: PASS — 58 passed in 13.82s.
- Verified test cases:
  1. Display of actual Reference and raw Access Token upon report creation.
  2. Copy credentials action copying formatted credentials and displaying "Credentials Copied!" feedback.
  3. Download credential receipt action generating a `.txt` receipt file with security guidance.
  4. Device removal flow displaying warning notice that server-side data is retained.
  5. Cancellation of device removal preserving active session.
  6. Application refresh rehydrating active report from `sessionStorage` with zero `localStorage` usage.
  7. Report lookup after device removal retrieving backend record via reference and token.

## 12. M2.2 AI provider and ADK agent addendum — 2026-11-08

### Scope

Verified the strict incident-analysis schema, provider abstraction, deterministic mock provider and one Google ADK/Gemini `IncidentAnalysisAgent`. No HTTP analysis endpoint, analysis persistence, frontend AI screen or live Gemini request was added.

### Tests executed

From `backend`:

```bash
AI_PROVIDER=mock .venv/bin/python -m pytest -q tests/test_analysis.py
AI_PROVIDER=mock .venv/bin/python -m pytest -q tests/test_analysis.py tests/test_settings.py
AI_PROVIDER=mock .venv/bin/python -m pytest -q
git diff --check
```

### Results

- Focused M2.2 suite: PASS — 18 tests passed in 12.08s.
- Analysis and settings suite: PASS — 21 tests passed in 9.92s.
- Full backend suite: PASS — 76 tests passed in 15.17s.
- Diff whitespace check: PASS.
- ADK imports and construction: PASS for `Agent`, `Gemini`, `Runner`, `InMemorySessionService`, `Runner.run_async`, `types.Part.from_bytes` and Pydantic `output_schema`.

### Covered behavior

- Strict required output fields, enumerated categories and confidence levels.
- Missing observations, blank observations, unknown fields and `requires_human_review=false` rejected.
- Mock provider returns a deterministic `unclear` result without creating a GenAI client or making network calls.
- Invalid image signatures, MIME mismatch and corrupt-image handling.
- Multimodal image bytes and MIME type passed through `Part.from_bytes`.
- Final structured output extraction and Pydantic validation.
- Authentication failure, rate limiting, quota exhaustion, timeout, malformed response and ADK execution error mapping.
- One bounded retry for transient execution/rate-limit/timeout failures.
- No raw API keys, image contents, prompts or third-party exception details are logged or returned.

### Remaining blockers

- Owner must verify `GOOGLE_API_KEY`, model availability for `gemini-3.5-flash-lite`, quotas and billing before enabling `AI_PROVIDER=adk_gemini`.
- The provider currently uses `InMemorySessionService`; production session lifecycle and analysis persistence belong to later milestones.
- No HTTP analysis endpoint exists by design; this remains the next milestone.

## 13. M2.2 manual Gemini smoke-test gate — 2026-11-08

### Implementation

Added `backend/scripts/gemini_smoke_test.py`. It:

- reads typed settings from `backend/.env`;
- requires both `AI_PROVIDER=adk_gemini` and `--confirm-live` before making a request;
- accepts a local JPEG, PNG or WebP path and reuses existing image validation;
- reuses `GeminiADKProvider`, which constructs the single `IncidentAnalysisAgent`;
- invokes the provider once from the manual script and prints only validated `IncidentAnalysisResult` JSON;
- handles safe configuration, image, authentication, rate-limit, quota, timeout and provider errors;
- never prints API keys or image bytes and never persists the real response.

### Automated verification

Commands:

```bash
cd backend
AI_PROVIDER=mock .venv/bin/python -m pytest -q
.venv/bin/python -m pip check
.venv/bin/python -m scripts.gemini_smoke_test --help
```

Results:

- Backend suite: PASS — 76 tests passed in 23.62s.
- Dependency check: PASS — no broken requirements.
- Smoke-test help/import path: PASS.
- Real Gemini inference: ATTEMPTED; the key passed local configuration and the request reached the ADK network call, but DNS resolution failed with `Temporary failure in name resolution` before any model response was returned. No result was persisted.

### Exact PowerShell command for the deliberate live test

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

The owner must rerun this from a network-enabled local terminal and verify `GOOGLE_API_KEY`, model access, quota and billing. The smoke-test result is manual output only; M2.3 must define analysis API and persistence behavior.

## 14. M2.2 ADK response-schema compatibility fix — 2026-11-08

### Root cause

The first real Gemini request reached the API but failed with:

```text
400 INVALID_ARGUMENT
Unknown name "additional_properties" at generation_config.response_schema
```

`IncidentAnalysisResult` correctly uses strict Pydantic `extra="forbid"`,
which adds `additionalProperties: false` to its JSON Schema. Gemini's response
schema API does not accept that keyword.

### Fix

`build_gemini_output_schema()` now creates a new recursive copy of
`IncidentAnalysisResult.model_json_schema()` and removes both
`additionalProperties` and `additional_properties` from dictionaries and
arrays before passing the result as the ADK dictionary `output_schema`.
The original Pydantic model remains unchanged and strict. The provider still
extracts the final generated JSON and validates it with
`IncidentAnalysisResult.model_validate_json()`; invalid, missing or extra
fields remain failures.

### Exact schema before sanitization

```json
{
  "$defs": {
    "ConfidenceLevel": {
      "enum": ["low", "medium", "high", "unknown"],
      "title": "ConfidenceLevel",
      "type": "string"
    },
    "IncidentCategory": {
      "enum": [
        "garbage_accumulation",
        "suspected_open_waste_burning",
        "visible_smoke_or_haze",
        "sewage_or_stagnant_water",
        "construction_dust_or_debris",
        "other",
        "unclear"
      ],
      "title": "IncidentCategory",
      "type": "string"
    }
  },
  "additionalProperties": false,
  "description": "Only visible, uncertain and human-reviewable analysis may pass this model.",
  "properties": {
    "confidence_level": {"$ref": "#/$defs/ConfidenceLevel"},
    "factual_summary": {
      "maxLength": 1000,
      "minLength": 1,
      "title": "Factual Summary",
      "type": "string"
    },
    "incident_category": {"$ref": "#/$defs/IncidentCategory"},
    "requires_human_review": {
      "title": "Requires Human Review",
      "type": "boolean"
    },
    "uncertainties": {
      "items": {"maxLength": 500, "minLength": 1, "type": "string"},
      "maxItems": 20,
      "minItems": 1,
      "title": "Uncertainties",
      "type": "array"
    },
    "visible_evidence": {
      "items": {"maxLength": 500, "minLength": 1, "type": "string"},
      "maxItems": 20,
      "minItems": 1,
      "title": "Visible Evidence",
      "type": "array"
    },
    "visual_observations": {
      "items": {"maxLength": 500, "minLength": 1, "type": "string"},
      "maxItems": 20,
      "minItems": 1,
      "title": "Visual Observations",
      "type": "array"
    }
  },
  "required": [
    "incident_category",
    "factual_summary",
    "visual_observations",
    "visible_evidence",
    "uncertainties",
    "confidence_level",
    "requires_human_review"
  ],
  "title": "IncidentAnalysisResult",
  "type": "object"
}
```

### Exact schema after sanitization

```json
{
  "$defs": {
    "ConfidenceLevel": {
      "enum": ["low", "medium", "high", "unknown"],
      "title": "ConfidenceLevel",
      "type": "string"
    },
    "IncidentCategory": {
      "enum": [
        "garbage_accumulation",
        "suspected_open_waste_burning",
        "visible_smoke_or_haze",
        "sewage_or_stagnant_water",
        "construction_dust_or_debris",
        "other",
        "unclear"
      ],
      "title": "IncidentCategory",
      "type": "string"
    }
  },
  "description": "Only visible, uncertain and human-reviewable analysis may pass this model.",
  "properties": {
    "confidence_level": {"$ref": "#/$defs/ConfidenceLevel"},
    "factual_summary": {
      "maxLength": 1000,
      "minLength": 1,
      "title": "Factual Summary",
      "type": "string"
    },
    "incident_category": {"$ref": "#/$defs/IncidentCategory"},
    "requires_human_review": {
      "title": "Requires Human Review",
      "type": "boolean"
    },
    "uncertainties": {
      "items": {"maxLength": 500, "minLength": 1, "type": "string"},
      "maxItems": 20,
      "minItems": 1,
      "title": "Uncertainties",
      "type": "array"
    },
    "visible_evidence": {
      "items": {"maxLength": 500, "minLength": 1, "type": "string"},
      "maxItems": 20,
      "minItems": 1,
      "title": "Visible Evidence",
      "type": "array"
    },
    "visual_observations": {
      "items": {"maxLength": 500, "minLength": 1, "type": "string"},
      "maxItems": 20,
      "minItems": 1,
      "title": "Visual Observations",
      "type": "array"
    }
  },
  "required": [
    "incident_category",
    "factual_summary",
    "visual_observations",
    "visible_evidence",
    "uncertainties",
    "confidence_level",
    "requires_human_review"
  ],
  "title": "IncidentAnalysisResult",
  "type": "object"
}
```

### Tests

Added coverage for recursive removal, preservation of required fields and
enums, dictionary acceptance by the installed GenAI config, strict rejection
of unexpected fields, missing fields and invalid final responses. No live
Gemini request was made for this fix.

## 15. M2.3 authorized analysis API and persistence — 2026-11-10

### Implemented

- Added `POST /api/v1/reports/{report_id}/analysis` with the existing
  `X-Report-Access-Token` authorization and expiry path.
- Added stored-consent verification, private Storage download, repeat image
  validation and stored MIME matching before provider invocation.
- Added mock/Gemini provider selection through the existing `AI_PROVIDER`
  setting. The provider receives only validated image bytes, description,
  locality and optional landmark.
- Added strict local result validation, one unique database analysis claim per
  report, completed-result replay, same-process coordination, cross-process
  database conflict handling and retryable failed claims.
- Added `supabase/migrations/0003_incident_analysis_m23.sql` for the canonical
  result JSON, status, prompt/schema versions, fields and completion timestamp.
- Added the opt-in `scripts.analysis_api_smoke_test` manual endpoint test. It
  reads report credentials from environment variables, never prints the raw
  token, and was not executed automatically.

### Tests executed

```text
TMPDIR=/tmp AI_PROVIDER=mock .venv/bin/python -m pytest -q \
  tests/test_report_analysis.py tests/test_report_access.py tests/test_analysis.py
53 passed in 12.58s

TMPDIR=/tmp AI_PROVIDER=mock .venv/bin/python -m pytest -q
94 passed in 13.86s

.venv/bin/python -m pip check
No broken requirements found.

AI_PROVIDER=mock .venv/bin/python -m scripts.analysis_api_smoke_test --help
Passed; manual script imports and argument parsing verified.

Application OpenAPI/import verification
Passed; analysis route exists and access token is a header parameter, not a query parameter.

git diff --check
Passed.
```

All automated analysis tests used fake providers/storage/repositories and
`AI_PROVIDER=mock`; no Gemini request was made by pytest. The new Supabase
migration and live endpoint smoke test were not executed in this environment.

### Remaining blockers

- Owner must execute `supabase/migrations/0003_incident_analysis_m23.sql` after
  the existing migrations before using the endpoint against Supabase.
- Owner must run the documented manual API smoke test with a real report ID and
  one-time access token. The backend must be deliberately started with
  `AI_PROVIDER=adk_gemini` for a real Gemini inference.
- Cross-process safety relies on the new database claim; live multi-worker
  Supabase behavior remains unverified by unit tests.

## 16. M2.4 Frontend AI Analysis Integration — 2026-11-10

### Implemented

- Added `analyzeReport(reportId, accessToken)` API client function calling `POST /api/v1/reports/{report_id}/analysis` with `X-Report-Access-Token` request header and empty body. Handled 401, 403, 404, 409, 502, 503, 504 and network errors.
- Created `frontend/src/types/analysis.ts` defining `IncidentAnalysisResponse`, `IncidentAnalysisResult`, `IncidentCategory`, `ConfidenceLevel`, and label formatting functions.
- Implemented `IncidentAnalysisSection` component in `frontend/src/components/analysis/IncidentAnalysisSection.tsx` with 7 UI states:
  1. `idle`: Displays "Environmental Incident Analysis", description, and primary CTA "Analyse Incident with AI".
  2. `loading`: Displays progress spinner and "Analyzing Incident Evidence with AI...", disables CTA, and prevents duplicate API dispatches.
  3. `consent_required`: Guards against triggering analysis when resident AI-processing consent is not granted.
  4. `unauthorized`: Displays missing or expired access token warning.
  5. `unavailable`: Displays clear warning if evidence image or report is temporarily inaccessible in storage.
  6. `failed`: Displays retryable error alert with "Retry Analysis" button.
  7. `success`: Renders assessment card with Category badge, Confidence badge, Factual Summary, Visual Observations, Visible Evidence, Uncertainties, AI-Generated badge, and Mandatory Human Review Banner with exact wording: *"AI findings are preliminary and must be reviewed before being used in an official complaint."*
- Integrated `IncidentAnalysisSection` into `DashboardShell` between incident details and the event timeline, and linked Step 2 of the workflow progression to display "Assessment Completed" when analysis is present.
- Added comprehensive unit tests in `frontend/src/tests/IncidentAnalysisSection.test.tsx` and integration tests in `frontend/src/tests/DashboardShell.test.tsx`.

### Tests executed

```text
npm --prefix frontend run typecheck (tsc -b)
Passed with exit code 0.

npm --prefix frontend test -- --run
Test Files  4 passed (4)
Tests       34 passed (34)

npm --prefix frontend run build (tsc -b && vite build)
Built in 35.69s: dist/index.html, dist/assets/index-BZ0xwq02.css, dist/assets/index-BdwGo-su.js.

backend/.venv/bin/pytest backend
============================= 94 passed in 26.94s ==============================
```

All 34 frontend tests and 94 backend regression tests passed. Zero access tokens exposed in URLs, logs, or rendered HTML.

## M3.1 / M3.2 — Routing and complaint draft (2026-12-19, Claude Code)

Environment: Windows 11, Python 3.13.14, `AI_PROVIDER=mock`, mocked repository (no live Supabase writes in tests).

```text
python -m pytest -q tests/test_routing.py tests/test_complaint_draft.py
39 passed
python -m pytest -q
133 passed
```

Covered:
- Every `IncidentCategory` has an explicit rule; deterministic channel per category; `unclear` → `NEEDS_MANUAL_REVIEW`.
- Unconfigured destination is never offered; empty config → no channels; destinations come only from settings.
- Settings: blank disables channel; email must be one plain address (lists, display names, query strings rejected); portal URLs must be https.
- Draft built from resident-reviewed category/summary plus stored observation; cautious wording, independence and no-cause disclaimers present.
- Contact details only when `include_contact_in_complaint=true`; coordinates only when requested and stored.
- `human_confirmed=false` → `HUMAN_REVIEW_REQUIRED` before contact data is read; missing/processing/failed analysis → `ANALYSIS_NOT_READY`.
- Wrong/expired token denied before any contact read; `CLOSED` status not regressed; persistence failure → safe 503.
- Timeline event carries category/route only (no contact, coordinates or locality).
- HTTP: 200 shape, 401/404/409/422 envelopes, no token/hash/storage key in response, unknown request fields rejected.

Live check: real `backend/.env` loads; configured channels = `MCD_GUIDED`, `CM_JANSUNWAI_GUIDED` (CPCB email intentionally empty until verified). Live endpoint call against Supabase not yet run.

## FE-2 verification + M3.4–M3.6 backend (2026-12-19, Claude Code)

Frontend (FE-2 by Antigravity, verified/fixed by Claude Code):
```text
npm run typecheck   -> 0 errors
npm test            -> 5 files, 50 passed
npm run build       -> passed
```
Fixes: copy action no longer claims success on clipboard failure; "Edit review" requires re-confirmation; accurate edit-persistence copy.

Backend M3.4–M3.6:
```text
python -m pytest -q tests/test_handoff.py  -> passed
python -m pytest -q                        -> 167 passed
```
Covered: Gmail compose URL encoding; mailto CRLF/percent encoding; email vs portal responses; destination only from settings; user approval, DRAFT_READY and configured-channel gates; safe persistence failure; strict request schema (no destination/recipient fields, no social channels); self-reported confirmation per channel; resident acknowledgement number validation and labelling; re-confirm keeps first time and adds no duplicate event; cross-report submission ids rejected; ACKNOWLEDGED/RESOLVED/CANCELLED not confirmable; list response excludes recipient/subject/body; HTTP envelopes 401/404/409/422.

## FE-3 verification + M4.1/M4.2 backend (2026-12-19, Claude Code)

FE-3 (Antigravity, verified/fixed):
```text
npm run typecheck -> 0 errors
npm test          -> 6 files, 68 passed
npm run build     -> passed
```
Fixes: popup "blocked" false positive caused by `noopener` window feature; unreachable friendly 503 messages in API client.

M4.1/M4.2:
```text
python -m pytest -q tests/test_social_draft.py -> 20 passed
python -m pytest -q                            -> 187 passed
```
Covered: separate public consent; reviewed summary/category required; scrubbing of contact values, landmark, emails, phones, links, coordinates; broad locality; X 280 limit with truncation; Facebook disclaimers; no image; SOCIAL_READY record + consent timestamp + event without post text; strict request (no client text, no publish flag); HTTP 200/401/422.

## FE-4 verification (2026-12-19, Claude Code)
```text
npm run typecheck -> 0 errors
npm test          -> 7 files, 81 passed (after fixing one over-broad test regex)
npm run build     -> passed (JS 308.92 kB)
```

## M4.6 authority contacts + state/city routing + resident social posting (2026-12-19, Claude Code)
```text
AI_PROVIDER=mock python -m pytest -q -> 193 passed
```
Covered: category rules per area; city > state > national; other states never leak; inactive/malformed rows never offered; no-state report gets national only; handoff rejects inactive/other-state/social/unknown contact ids and stores destination from the table; legacy channel rows still list/confirm; jurisdictions endpoint lists coverage without contact values; state_code/city intake validation; social X share link round-trips text, verified tags only, no tag when none verified, Facebook/Instagram without share link.
Not run: live Supabase (needs migration 0004); frontend (out of date until FE-5).

## FE-5 verification (2026-12-19, Claude Code)
```text
npm run typecheck -> 0 errors
npm test          -> 7 files, 82 passed
npm run build     -> passed (JS 315.67 kB)
GET /api/v1/jurisdictions (live) -> Delhi listed
```

## M4.9 optional Google sign-in backend (2026-12-19, Claude Code)
```text
AI_PROVIDER=mock python -m pytest -q -> 201 passed
```
Covered: owner opens own report with bearer only (no TTL); stranger bearer and anonymous reports denied (generic 404); report token still works for anyone; owner scope resets after request; Supabase verification maps invalid -> 401 AUTH_INVALID, outage -> 503 AUTH_UNAVAILABLE; malformed Authorization -> 401; /me/reports requires sign-in and returns only the user's reports.
Not run: live Google sign-in (owner setup + migration 0005 pending).

## FE-7 verification (2026-12-19, Claude Code)
```text
npm install @supabase/supabase-js@^2
npm run typecheck -> 0 errors
npm test          -> 8 files, 90 passed (after 2 test-only fixes)
npm run build     -> passed
```

## FE-8 verification (2026-12-19, Claude Code)
```text
npm run typecheck -> 0 errors
npm test          -> 8 files, 93 passed
npm run build     -> passed
```
Fixes: clipboard write before opening the authority page (focus loss); share card pre-generated so navigator.share runs directly in the tap (Safari).

## M4.13 reverse geocoding backend (2026-12-19, Claude Code)
```text
AI_PROVIDER=mock python -m pytest -q -> 216 passed
```
Covered: Delhi address parsing (no postcode/road returned); state name aliases; outside India; rounding to ~110 m and cache (one upstream call); 1 req/s limiter; upstream failure -> 503; HTTP validation (range, NaN, missing) and generic User-Agent without email.
Not run: live Nominatim request.

Live check (owner, 2026-12-19): `GET /api/v1/geo/reverse?lat=28.6129&lon=77.2295` -> `in_india: true, state_code: DL, city: New Delhi, locality: Central Vista, New Delhi`. Follow-up fix: district no longer repeated when it equals the city (217 passed).

## FE-9 verification (2026-12-19, Claude Code)
```text
npm run typecheck -> 0 errors
npm test          -> 9 files, 102 passed (after test-only status-region fix)
npm run build     -> passed
```

## M4.15 resident PDF backend (2026-12-19, Claude Code)
```text
pip install "fpdf2>=2.8,<3"            -> fpdf2 2.9.0
AI_PROVIDER=mock python -m pytest -q   -> 223 passed
```
Covered: PDF contains reference/area/description/AI findings/truthful handoff status; never the token, report UUID, contact details or storage key; builds without photo/analysis; wrong token denied before storage read; photo re-encoded without EXIF and size-capped; non-Latin text replaced safely; HTTP 200 headers (application/pdf, attachment filename, no-store), 401 missing token, 404 wrong token.
Visual check: sample PDF rendered and reviewed (2 pages).
Not run: live download from real Supabase storage.

## FE-10 verification (2026-12-19, Claude Code)
```text
npm run typecheck -> 0 errors (after access_token type fix)
npm test          -> 10 files, 108 passed
npm run build     -> passed
```

## FE-11 verification (2026-12-20, Claude Code)
```text
npm run typecheck -> 0 errors
npm test          -> 10 files, 108 passed (after restoring the lookup status label)
npm run build     -> passed
```
Visual: 1440px landing screenshot reviewed. Mobile not reliably capturable headlessly; check on a real phone.

## FE-12 verification (2026-12-20, Claude Code)
```text
npm run typecheck -> 0 errors
npm test          -> 10 files, 108 passed
npm run build     -> passed
```
Visual: landing at 1440px and 500px reviewed; no overflow.
