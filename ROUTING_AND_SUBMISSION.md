# Routing and Submission Policy

## 1. Golden rule

An environmental incident can have more than one relevant reporting route, but Nigrani AI must not blindly send one complaint to every authority. The backend selects suggested options from a verified allowlist. The user chooses and approves each handoff independently.

## 2. MVP channels

| Channel | MVP behavior | What counts as completion |
|---|---|---|
| CPCB email | Open prefilled Gmail compose or default email client | `COMPOSE_OPENED` until resident confirms sent; no auto-email |
| MCD | Open official MCD 311/portal and provide copyable complaint text | `PORTAL_OPENED`; `USER_CONFIRMED_SUBMITTED` only after resident confirms |
| CM Jan Sunwai | Open official complaint page and provide copyable text | Same manual confirmation; OTP remains resident action |
| CPCB social X | Generate public post draft for Nigrani AI-owned account; operator copies/publishes manually | `MANUALLY_PUBLISHED` only when operator enters/validates post URL |
| CPCB social Facebook | Generate public post draft; operator publishes manually from Nigrani AI Page | Same |

## 3. Email handoff

- No SMTP, automatic sending, sender-domain setup or Gmail OAuth in MVP.
- Backend returns an encoded Gmail compose URL and `mailto:` fallback only after the resident approves the draft and destination.
- Recipient must be sourced from verified official configuration, never model output.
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

- Only publish from Nigrani AI's own clearly identified independent account.
- Never impersonate CPCB, DPCC, MCD or government.
- Do not imply Nigrani AI is endorsed/partnered by an authority.
- Do not reveal resident name, phone, email, exact home address, exact GPS coordinates, faces, number plates or private attachments.
- Avoid naming/blaming individuals or claiming a specific landfill caused a measured pollution reading.
- Use cautious language: “A resident-reported incident”, “possible smoke/open waste burning”, “please verify/investigate”.
- A public post is not proof of grievance registration, acknowledgement or resolution.
- Human operator checks accuracy, privacy, duplication and tone before manual publication.
- Record a public post URL only after the operator verifies it exists.

### MVP publishing steps

1. Resident separately opts in to public sharing.
2. System creates X/Facebook draft.
3. UI previews exact text and image.
4. Resident approves public sharing.
5. Authorised Nigrani operator checks it, copies text/downloads safe image and manually posts from Nigrani AI social account.
6. Operator records actual post URL and time.

No X API, Meta Graph API or scheduled posting integration in MVP.

## 6. Routing examples (suggestions, not guaranteed legal jurisdiction)

| Observed category | Suggested initial route |
|---|---|
| Suspected open waste burning / smoke | CPCB air-pollution reporting route, subject to Delhi-NCR eligibility |
| Garbage accumulation / overflowing municipal bin | MCD civic reporting route |
| General unresolved civic grievance | CM Jan Sunwai guided submission |

If category/location is ambiguous, use `NEEDS_MANUAL_REVIEW`. The backend must check district/authority config and allow the resident to choose.

## 7. Required statuses

Keep each channel separate. `DRAFT_READY`, `USER_APPROVED`, `COMPOSE_OPENED`, `PORTAL_OPENED`, `COPIED`, `USER_CONFIRMED_SENT`, `USER_CONFIRMED_SUBMITTED`, `SOCIAL_READY`, `MANUALLY_PUBLISHED`, `ACKNOWLEDGED`, `RESOLVED`, `CANCELLED`.

Never auto-transition from opened/copied to sent/submitted/published/acknowledged/resolved.
