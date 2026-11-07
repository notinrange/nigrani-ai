# Testing Checklist

## Unit tests

- File extension, MIME header and file signature mismatch.
- JPEG/PNG/WebP accepted; other formats rejected.
- Oversized file and decompression/pixel bombs rejected.
- Opaque filename/object key; original file name never used as storage path.
- Supabase repository/storage adapter mocked.
- Access token is random, returned once, stored as hash, wrong token rejected.
- AI schema rejects unknown categories and unsupported claims.
- `LOW`/`UNKNOWN` confidence forces review.
- Deterministic routing rules do not accept model-generated email recipients.
- Public social draft denied unless separate public-sharing consent exists.
- Social draft removes PII and exact coordinates.
- Opening Gmail compose/portal URL never sets sent/submitted state.
- Social post status becomes manually published only after operator action and real post URL.

## Integration tests

- Report metadata saved in Supabase (use test project or mocked client).
- Image written to private bucket and cannot be fetched publicly.
- `GET report` requires correct report access token.
- Complaint draft uses resident-reviewed data.
- Handoff returns encoded compose/portal URL.
- Social draft and approval states persist correctly.

## End-to-end manual test

1. Upload a safe sample photo.
2. Confirm report reference appears.
3. Run mock analysis and inspect uncertainty text.
4. Edit/confirm category and description.
5. Generate complaint.
6. Open Gmail compose; verify recipient/subject/body and that photo attachment instruction is visible.
7. Open MCD/CM portal guided handoff; confirm app does not claim submission.
8. Test social draft with consent off (must fail/hide option).
9. Enable separate consent, create social draft and verify no name/phone/email/exact coordinates/faces/plates.
10. Operator manually publishes from brand account and records actual URL; verify timeline.
11. Check dashboard doesn't display any other resident's reports.

## Release gates

- Tests and frontend build pass.
- No secret in Git diff/build output.
- No real resident PII in screenshots/demo.
- All claims match actual behavior.
- Known Render cold-start and Supabase pause/free quotas documented.
