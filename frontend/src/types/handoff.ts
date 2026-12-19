/**
 * Types and schemas for complaint handoff, per-contact status, and self-reported confirmation.
 * Strictly matches API_CONTRACT.md sections:
 * - POST /api/v1/reports/{report_id}/handoff
 * - GET /api/v1/reports/{report_id}/submissions
 * - POST /api/v1/reports/{report_id}/submission-confirmation
 */

import { ComplaintChannelKind } from './complaint';

export type HandoffStatus =
  | 'COMPOSE_OPENED'
  | 'PORTAL_OPENED'
  | 'USER_CONFIRMED_SENT'
  | 'USER_CONFIRMED_SUBMITTED';

export interface HandoffRequest {
  contact_id: string;
  subject: string;
  body: string;
  user_approved: boolean;
}

export interface HandoffResponse {
  submission_id: string;
  contact_id: string;
  authority_name: string;
  kind: ComplaintChannelKind;
  status: HandoffStatus;
  destination: string;
  compose_url: string | null;
  fallback_url: string | null;
  official_url: string | null;
  copy_text: string;
  attachment_instruction: string;
  next_step: string;
  created_at: string;
}

export interface SubmissionConfirmationRequest {
  submission_id: string;
  acknowledgement_reference?: string;
}

export interface SubmissionSummary {
  submission_id: string;
  kind: ComplaintChannelKind;
  authority_name: string | null;
  status: HandoffStatus;
  self_reported: boolean;
  acknowledgement_reference: string | null;
  acknowledgement_reference_source: 'RESIDENT' | string | null;
  created_at: string;
  confirmed_at: string | null;
}

export interface SubmissionListResponse {
  report_id: string;
  submissions: SubmissionSummary[];
}

export function getSubmissionHeading(
  submission: Pick<SubmissionSummary, 'authority_name' | 'kind'>
): string {
  const name = submission.authority_name?.trim();
  if (name) return name;
  return submission.kind === 'EMAIL' ? 'Email complaint' : 'Portal complaint';
}

export const ACK_REFERENCE_PATTERN = /^[A-Za-z0-9][A-Za-z0-9./_#:\- ]{0,99}$/;
export const ACK_REFERENCE_MAX_LENGTH = 100;
