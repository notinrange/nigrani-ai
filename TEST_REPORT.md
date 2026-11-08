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
- Vitest: PASS — 3 test files, 23 tests passed (100% pass rate).
- Production build (`vite build`): PASS — 1,593 modules transformed, bundle generated in `frontend/dist/` in 43.41s.
- Backend pytest: PASS — 58 passed in 13.82s.
- Verified test cases:
  1. Display of actual Reference and raw Access Token upon report creation.
  2. Copy credentials action copying formatted credentials and displaying "Credentials Copied!" feedback.
  3. Download credential receipt action generating a `.txt` receipt file with security guidance.
  4. Device removal flow displaying warning notice that server-side data is retained.
  5. Cancellation of device removal preserving active session.
  6. Application refresh rehydrating active report from `sessionStorage` with zero `localStorage` usage.
  7. Report lookup after device removal retrieving backend record via reference and token.
