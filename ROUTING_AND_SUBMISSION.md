# Routing and Submission Policy

## 1. Golden rule

An environmental incident can have more than one relevant reporting route, but Nigrani AI must not blindly send one complaint to every authority. The backend selects suggested options from a verified allowlist. The user chooses and approves each handoff independently.

## 2. MVP channels (revised 2026-12-19, D-004/D-008/D-010)

Destinations are rows in the Supabase `authority_contacts` table, not env variables.

| Channel | MVP behavior | What counts as completion |
|---|---|---|
| Authority email (e.g. MCD `support-mcd@mcd.nic.in`) | Open prefilled Gmail compose or default email client | `COMPOSE_OPENED` until resident confirms sent; no auto-email |
| Authority portal (e.g. CM Jan Sunwai) | Open official page and provide copyable complaint text | `PORTAL_OPENED`; `USER_CONFIRMED_SUBMITTED` only after resident confirms |
| X | Resident opens X with prefilled text tagging verified handle(s) and presses Post | Not tracked (resident's own account) |
| Facebook / Instagram | Resident copies text and opens the authority's page/profile | Not tracked |

The MCD web portal (mcdonline.nic.in) is not a complaint channel: complaints cannot be submitted there.

## 3. Email handoff

- No SMTP, automatic sending, sender-domain setup or Gmail OAuth in MVP.
- Backend returns an encoded Gmail compose URL and `mailto:` fallback only after the resident approves the draft and destination.
- Recipient must come from an active, verified `authority_contacts` row, never model output or the request.
- User reviews the email and attaches the original photograph manually. A prefilled compose URL cannot attach a local file automatically.
- Compose opening does not mean sent. Only show `USER_CONFIRMED_SENT` after explicit resident confirmation; clearly label it self-reported.
- Re-verify CPCB email and complaint eligibility against the latest official CPCB document/site before enabling in production.

## 4. Portal handoff

- Provide official URL + complaint text + evidence download/attachment instruction.
- User performs portal login, OTP, CAPTCHA, final submission and acknowledgement retrieval themselves.
- Do not scrape, use browser automation, bypass CAPTCHA/OTP or call undocumented endpoints.
- Portal opened is not complaint submitted.

## 5. Public social draft

### Consent

Public social sharing is a distinct consent and must be unchecked by default. AI-processing consent does not imply public posting consent. Resident must preview the exact content and approve it.

### Content restrictions

- The resident posts from their own account; Nigrani AI never posts and never auto-posts.
- Tag only handles from verified `authority_contacts` rows.
- Never impersonate CPCB, DPCC, MCD or government; do not imply endorsement or partnership.
- Do not reveal resident name, phone, email, exact home address, exact GPS coordinates, faces, number plates or private attachments. Nigrani AI never attaches the photo; the UI warns the resident before they add one.
- Avoid naming/blaming individuals or claiming a specific source caused a measured pollution reading.
- Use cautious language: "possible …", "please check/verify".
- A public post is not proof of grievance registration, acknowledgement or resolution.

### MVP posting steps

1. Resident separately opts in to public sharing (unchecked by default).
2. Backend creates privacy-filtered text for the chosen platform with verified tags.
3. UI previews the exact text, tags, privacy notes and "nothing is posted automatically".
4. X: resident clicks "Open X" (one tab), checks the prefilled post and presses Post. Facebook/Instagram: resident copies the text and opens the authority page.

No X API, Meta Graph API or scheduled posting. Never open several platforms at once.

## 6. Routing examples (suggestions, not guaranteed legal jurisdiction)

| Observed category | Suggested initial route |
|---|---|
| Suspected open waste burning / smoke | CPCB air-pollution reporting route, subject to Delhi-NCR eligibility |
| Garbage accumulation / overflowing municipal bin | MCD civic reporting route |
| General unresolved civic grievance | CM Jan Sunwai guided submission |

If category/location is ambiguous, use `NEEDS_MANUAL_REVIEW`. The backend must check district/authority config and allow the resident to choose.

### Implemented routing (`backend/app/services/routing.py`, D-009)

1. Load active rows from `authority_contacts` for the report's `state_code` plus national (`IN`) rows.
2. Keep rows whose city is empty (statewide) or equals the report's city (case-insensitive).
3. Complaint channels are `EMAIL` and `PORTAL` rows; social rows are used only for tags.
4. A row matches if its `categories` contain the resident-confirmed category (empty = any).
5. Recommend the most local match (city > state > national), then lowest `priority`, then email before portal. `unclear` category, no state, or no match → `NEEDS_MANUAL_REVIEW`.
6. List every applicable private contact so the resident can choose.

Delhi seed (migration 0004): MCD email/X/Facebook/Instagram for `garbage_accumulation`; CM Jan Sunwai portal for sewage, construction dust/debris and other. No CPCB row until an official complaint address is verified.

Adding a state or city = adding rows with `source_url` from the authority's own website, then setting `verified_at` and `active = true`. No code change.

## 7. Required statuses

Keep each channel separate. `DRAFT_READY`, `USER_APPROVED`, `COMPOSE_OPENED`, `PORTAL_OPENED`, `COPIED`, `USER_CONFIRMED_SENT`, `USER_CONFIRMED_SUBMITTED`, `SOCIAL_READY`, `MANUALLY_PUBLISHED`, `ACKNOWLEDGED`, `RESOLVED`, `CANCELLED`.

Never auto-transition from opened/copied to sent/submitted/published/acknowledged/resolved.
