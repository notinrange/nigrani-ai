/**
 * Domain types and schemas for Nigrani AI Incident Reports
 * Strictly matches API_CONTRACT.md and DATA_MODEL.md
 */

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
  access_token: string;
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
  description: string;
  has_coordinates: boolean;
  latitude?: number;
  longitude?: number;
  include_contact_in_complaint: boolean;
  image_preview_url?: string;
}

export interface ApiErrorEnvelope {
  error: {
    code: string;
    message: string;
    request_id?: string;
  };
}
