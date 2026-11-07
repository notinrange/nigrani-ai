---
name: nigrani-frontend
description: Build and maintain Nigrani AI React/TypeScript frontend for incident intake, analysis review, complaint handoff, social post consent/preview, report timeline, accessibility and deployment.
---

# Nigrani AI Frontend Engineering Skill

## 1. Read first

Read `AGENTS.md`, `TASK.md`, relevant `START_HERE.md` section, `PROJECT_BRIEF.md`, `API_CONTRACT.md`, `ROUTING_AND_SUBMISSION.md` and `SECURITY_PRIVACY.md`. Inspect existing source before coding.

## 2. Mission and stack

React + TypeScript + Vite. Use strict TypeScript. Reuse existing UI system; if new, use a single small styling system. Mobile-first, accessible and trustworthy civic-utility style.

## 3. Screens (build in this order)

1. Landing/home.
2. Report intake form.
3. AI analysis review/edit.
4. Complaint preview + private handoff.
5. Social post preview + separate public-sharing consent.
6. My report status/timeline (report-token scoped only).

No public global list of resident reports. No maps/analytics/real-time AQI charts in MVP.

## 4. Visual language

- Calm, neutral, readable surfaces; one primary accent; meaningful semantic status colors.
- Mobile-first, clear spacing and readable labels.
- No fake statistics, fabricated impact metrics, fake authority logos/endorsements or decorative unsupported charts.
- Clearly state Nigrani AI is independent and not a government department.

## 5. Report intake

Fields: image, observation text (10–2000 chars), locality, optional landmark, optional geolocation click action, optional contact fields, include-contact-in-complaint toggle default false, mandatory AI-processing consent.

- Image preview and replace/remove.
- JPEG/PNG/WebP, max 8 MB client-side for UX; backend independently validates.
- Geolocation only after user click and explanation.
- Preserve text if upload fails; disable duplicate submit while pending.
- Never expose Supabase/Gemini/Jev keys or create Supabase browser client.

## 6. Analysis review

Show uploaded photo, possible category, observable evidence, uncertainty, confidence band and questions. Banner: “AI-generated assessment — please verify.” Allow resident edits/confirmation. LOW/UNKNOWN must be visually clear. Do not present model probability as fact.

## 7. Complaint preview/handoff

Show verified destination, editable subject/body, contact inclusion status and manual attachment instruction. Buttons:
- `Open Gmail compose` (not `Send complaint`).
- `Open official portal` and `Copy complaint text`.

After opening, show “Compose opened — not sent” or “Portal opened — submit there”. Don't claim submission.

## 8. Social post draft and consent

- Separate checkbox `I consent to public sharing of this incident on Nigrani AI's social accounts`; unchecked by default.
- Explain public nature and exactly what will be shared.
- Show exact post content and selected image before approval.
- Remove resident PII/exact coordinates; display broad locality only.
- Provide Copy Post and Download Safe Image actions. No auto-post APIs.
- Show no official endorsement. Social post URL entry is operator-only.

## 9. Report access/security

- Use report access token only as defined in API contract. Keep it in session-scoped memory/sessionStorage, never URL/query string.
- Do not display other reports or contact details.
- No public dashboard/global report list.
- Centralise API client; match API_CONTRACT exactly.

## 10. Accessibility and responsive QA

- Form labels, keyboard focus, accessible dialogs, non-color status cues.
- Check 360px mobile, tablet and desktop.
- Provide loading, empty, validation, server error and retry states.
- Respect reduced motion.

## 11. Completion

Run available lint/typecheck/test/build scripts. Report actual outputs. Update `TASK.md` frontend task only; avoid concurrent edits with Codex. Do not claim API behavior that backend has not implemented.
