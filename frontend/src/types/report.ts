/**
 * Domain types and schemas for Nigrani AI Incident Reports
 * Strictly matches API_CONTRACT.md and DATA_MODEL.md
 */

import { IncidentAnalysisResponse } from './analysis';

export type IncidentType =
  | 'OPEN_WASTE_BURNING_SUSPECTED'
  | 'GARBAGE_ACCUMULATION'
  | 'OVERFLOWING_BIN'
  | 'OTHER_WASTE_INCIDENT'
  | 'UNCERTAIN';

export type ReportStatus =
  | 'RECEIVED'
  | 'ANALYZED'
  | 'DRAFT_PREPARED'
  | 'COMPOSE_OPENED_PENDING'
  | 'PORTAL_OPENED_PENDING'
  | 'USER_CONFIRMED_SENT'
  | 'OFFICIALLY_ACKNOWLEDGED';

export interface CreateReportFormData {
  image: File | null;
  description: string;
  locality: string;
  landmark: string;
  state_code: string;
  city: string;
  latitude: number | null;
  longitude: number | null;
  contact_name: string;
  contact_email: string;
  contact_phone: string;
  include_contact_in_complaint: boolean;
  consent_ai_processing: boolean;
}

export interface CreateReportResponse {
  report_id: string;
  reference: string;
  /** null when the backend replays an idempotent submission (token is never repeated). */
  access_token: string | null;
  status: ReportStatus;
  created_at: string;
}

export interface StoredReportSession {
  report_id: string;
  reference: string;
  access_token: string;
  status: ReportStatus;
  created_at: string;
  locality: string;
  landmark?: string;
  state_code?: string;
  state_name?: string;
  city?: string;
  description: string;
  has_coordinates: boolean;
  latitude?: number;
  longitude?: number;
  include_contact_in_complaint: boolean;
  image_preview_url?: string;
  has_ai_consent?: boolean;
  analysis?: IncidentAnalysisResponse | null;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    request_id?: string;
  };
}

export interface ReportEvidence {
  mime_type: 'image/jpeg' | 'image/png' | 'image/webp' | string;
  size_bytes: number;
  signed_url: string;
  signed_url_expires_at: string;
}

export interface ReportEvent {
  id: string;
  event_type: string;
  channel?: string | null;
  message?: string | null;
  created_at: string;
}

export interface ReportDetailResponse {
  report_id: string;
  reference: string;
  description: string;
  locality: string;
  landmark?: string | null;
  state_code?: string | null;
  state_name?: string | null;
  city?: string | null;
  latitude?: number | null;
  longitude?: number | null;
  submitted_at: string;
  status: ReportStatus | string;
  evidence: ReportEvidence;
  events: ReportEvent[];
}

export interface MyReportSummary {
  report_id: string;
  reference: string;
  status: ReportStatus | string;
  locality: string;
  state_name?: string | null;
  city?: string | null;
  submitted_at: string;
}

export interface MyReportsResponse {
  email: string;
  reports: MyReportSummary[];
}
