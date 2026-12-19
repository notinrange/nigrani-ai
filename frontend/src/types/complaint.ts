/**
 * Types and schemas for resident-reviewed complaint drafts and routing.
 * Strictly matches API_CONTRACT.md section:
 * POST /api/v1/reports/{report_id}/complaint-draft
 */

import { IncidentCategory } from './analysis';

export interface ComplaintDraftRequest {
  reviewed_category: IncidentCategory;
  reviewed_summary: string;
  human_confirmed: boolean;
  include_coordinates?: boolean;
}

export type ComplaintChannel =
  | 'CPCB_EMAIL'
  | 'MCD_GUIDED'
  | 'CM_JANSUNWAI_GUIDED';

export type ComplaintChannelKind = 'EMAIL' | 'PORTAL';

export interface ComplaintChannelOption {
  channel: ComplaintChannel;
  label: string;
  kind: ComplaintChannelKind;
  destination: string;
  recommended: boolean;
}

export type ComplaintRouteStatus = 'SUGGESTED' | 'NEEDS_MANUAL_REVIEW';

export interface ComplaintRoute {
  status: ComplaintRouteStatus;
  recommended_channel: ComplaintChannel | null;
  reason: string;
}

export interface ComplaintDraftContent {
  subject: string;
  body: string;
}

export interface ComplaintDraftResponse {
  report_id: string;
  reference: string;
  reviewed_category: IncidentCategory;
  route: ComplaintRoute;
  channels: ComplaintChannelOption[];
  draft: ComplaintDraftContent;
  contact_included: boolean;
  coordinates_included: boolean;
  attachment_instruction: string;
  disclaimer: string;
  generated_at: string;
}
