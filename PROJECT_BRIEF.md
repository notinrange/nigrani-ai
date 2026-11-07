# Product Brief — Nigrani AI

## Product statement

Nigrani AI is an independent, AI-assisted reporting tool that helps residents document local waste/pollution incidents and prepare evidence-backed complaints and public-awareness posts.

## Initial user

A Delhi resident who notices suspected open waste burning/smoke, uncollected garbage, overflowing bins or a related civic/environmental incident and wants a structured way to record it and report it.

## MVP user journey

1. Upload one photo (JPEG/PNG/WebP, max 8 MB).
2. Enter what was actually observed, locality, optional landmark and optional map pin.
3. Consent to AI image/text processing.
4. Receive an AI-assisted category/observation summary with uncertainty.
5. Correct or confirm the assessment.
6. Generate an editable complaint draft.
7. Select one private handoff: CPCB email compose (only if verified/configured) or guided MCD/CM Jan Sunwai portal.
8. Separately opt in to public sharing; if opted in, generate an X/Facebook draft for Nigrani AI's own accounts. An operator manually publishes.
9. Track draft/compose-opened/manual-published/user-confirmed/acknowledgement states truthfully.

## In-scope incident types

- Suspected open waste burning or smoke.
- Garbage accumulation / uncollected waste.
- Overflowing municipal bins.
- Other visible waste-related civic incident, marked for manual review if unclear.

## Out of scope

- Diagnosing health impacts or measuring PM2.5/AQI from photographs.
- Proving the source/cause of pollution or legal guilt.
- Automated government portal/API integration.
- Automated OTP/CAPTCHA or browser form submission.
- Gmail OAuth / creating draft inside user's Gmail mailbox.
- Automatically emailing or publicly posting on behalf of resident.
- Auto social-media publishing API.
- WhatsApp bot, sensors, drones, predictive analytics, payments or multi-agent swarm.

## Social-media feature

The user may request a social post draft. Public sharing is a separate, unchecked-by-default consent from AI processing and private complaint handoff. Only the incident description, broad location and reviewed evidence may be included. Do not include resident name, phone, email, exact home address, coordinates, faces, vehicle plates or private identifiers. The MVP lets an authorised operator copy/download and publish manually. Store the post URL only after the operator verifies actual publication.

## Trust statements

- “Nigrani AI is an independent citizen reporting assistant, not a government department.”
- “AI observations may be incorrect; verify before submitting.”
- “A draft or social post does not guarantee investigation or resolution.”
- “Only an official acknowledgement number/status is evidence of official registration/acknowledgement.”
