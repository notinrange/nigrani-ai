/**
 * API client for Nigrani AI frontend
 * Adheres strictly to API_CONTRACT.md
 * Never calls Supabase or Gemini directly.
 * All operations go through the FastAPI backend at /api/v1.
 */

import {
  CreateReportFormData,
  CreateReportResponse,
  StoredReportSession,
  ReportDetailResponse,
  MyReportsResponse,
} from '../types/report';
import { getAccessToken } from './auth';
import { IncidentAnalysisResponse } from '../types/analysis';
import {
  ComplaintDraftRequest,
  ComplaintDraftResponse,
} from '../types/complaint';
import {
  HandoffRequest,
  HandoffResponse,
  SubmissionConfirmationRequest,
  SubmissionListResponse,
  SubmissionSummary,
} from '../types/handoff';
import {
  SocialDraftRequest,
  SocialDraftResponse,
} from '../types/social';
import {
  JurisdictionsResponse,
  ReverseGeocodeResponse,
  getStateName,
} from '../types/jurisdiction';

export class ApiError extends Error {
  code?: string;
  statusCode: number;

  constructor(message: string, statusCode: number, code?: string) {
    super(message);
    this.name = 'ApiError';
    this.statusCode = statusCode;
    this.code = code;
  }
}

/**
 * Prefer the backend's safe message; fall back to friendly text when only the
 * generic status placeholder (no backend message) is available.
 */
function friendlyMessage(errorMessage: string, fallback: string): string {
  return /^Server (error|returned) /.test(errorMessage) ? fallback : errorMessage;
}

/**
 * Build headers for our own FastAPI backend only.
 * Includes Authorization: Bearer <token> when signed in, and
 * X-Report-Access-Token when a report access token is supplied.
 */
function buildAuthHeaders(
  reportAccessToken?: string | null,
  extra?: Record<string, string>
): Record<string, string> {
  const headers: Record<string, string> = {
    Accept: 'application/json',
    ...extra,
  };
  const cleanReportToken = (reportAccessToken || '').trim();
  if (cleanReportToken) {
    headers['X-Report-Access-Token'] = cleanReportToken;
  }
  const bearerToken = getAccessToken();
  if (bearerToken && bearerToken.trim()) {
    headers['Authorization'] = `Bearer ${bearerToken.trim()}`;
  }
  return headers;
}

function throwIfAuthError(errorCode?: string): void {
  if (errorCode === 'AUTH_INVALID') {
    throw new ApiError(
      'Your sign-in has expired. Please sign in again.',
      401,
      'AUTH_INVALID'
    );
  }
  if (errorCode === 'AUTH_UNAVAILABLE') {
    throw new ApiError(
      'Sign-in verification is temporarily unavailable. Please try again shortly.',
      503,
      'AUTH_UNAVAILABLE'
    );
  }
  if (errorCode === 'AUTH_REQUIRED') {
    throw new ApiError(
      'Please sign in with Google to view your saved reports.',
      401,
      'AUTH_REQUIRED'
    );
  }
}

/**
 * Save a Blob as a file. The object URL is revoked after a short delay: revoking
 * it in the same tick as click() can cancel the download in Firefox and Safari.
 */
export const BLOB_REVOKE_DELAY_MS = 1000;
export function triggerBlobDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  try {
    link.click();
  } finally {
    document.body.removeChild(link);
    setTimeout(() => URL.revokeObjectURL(url), BLOB_REVOKE_DELAY_MS);
  }
}

const SESSION_STORAGE_KEY = 'nigrani_active_report';

/**
 * Resolved API Base URL from VITE_API_BASE_URL.
 * Strips any trailing /api/v1 so it represents the base host or empty prefix.
 * Defaults to '' for same-origin relative requests (Vite dev proxy /api -> http://127.0.0.1:8000).
 */
const rawBase = (import.meta.env.VITE_API_BASE_URL || '').trim().replace(/\/+$/, '');
export const API_BASE_URL = rawBase.endsWith('/api/v1')
  ? rawBase.slice(0, -'/api/v1'.length)
  : rawBase;

/**
 * Builds endpoint URL matching contract:
 * {API_BASE_URL}/api/v1/{subpath}
 */
export function buildApiUrl(subpath: string): string {
  const cleanSub = subpath.startsWith('/') ? subpath : `/${subpath}`;
  const pathWithV1 = cleanSub.startsWith('/api/v1') ? cleanSub : `/api/v1${cleanSub}`;
  return `${API_BASE_URL}${pathWithV1}`;
}

/**
 * Retrieve active report session from sessionStorage
 */
export function getActiveReportSession(): StoredReportSession | null {
  try {
    const raw = sessionStorage.getItem(SESSION_STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as StoredReportSession;
  } catch {
    return null;
  }
}

/**
 * Save active report session to sessionStorage
 */
export function saveActiveReportSession(session: StoredReportSession): void {
  try {
    sessionStorage.setItem(SESSION_STORAGE_KEY, JSON.stringify(session));
  } catch (err) {
    console.warn('Unable to persist report session to sessionStorage', err);
  }
}

/**
 * Clear active report session
 */
export function clearActiveReportSession(): void {
  try {
    sessionStorage.removeItem(SESSION_STORAGE_KEY);
  } catch {
    // ignore
  }
}

/**
 * Fetch Indian states/UTs and cities with verified active authority contacts.
 * GET /api/v1/jurisdictions (public, no token)
 */
export async function getJurisdictions(): Promise<JurisdictionsResponse> {
  const endpoint = buildApiUrl('/jurisdictions');
  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to load jurisdiction coverage: ${errorMsg}.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;
    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    if (response.status === 503 || errorCode === 'REPORT_RETRIEVAL_FAILED') {
      throw new ApiError(
        friendlyMessage(
          errorMessage,
          'Jurisdiction coverage is temporarily unavailable.'
        ),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: JurisdictionsResponse = await response.json();
  return result;
}

/**
 * Suggest state, city and locality from approximate GPS coordinates.
 * GET /api/v1/geo/reverse?lat=...&lon=... (public, no token, no Authorization header)
 */
export async function getReverseGeocode(
  lat: number,
  lon: number
): Promise<ReverseGeocodeResponse> {
  const endpoint = buildApiUrl(
    `/geo/reverse?lat=${encodeURIComponent(String(lat))}&lon=${encodeURIComponent(String(lon))}`
  );
  const manualFallback = "Couldn't look up your area. Please type it in.";

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
      },
    });
  } catch {
    throw new ApiError(manualFallback, 0, 'NETWORK_ERROR');
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;
    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    if (response.status === 503 || errorCode === 'GEOCODING_UNAVAILABLE') {
      throw new ApiError(
        manualFallback,
        503,
        errorCode || 'GEOCODING_UNAVAILABLE'
      );
    }

    if (response.status === 422 || errorCode === 'VALIDATION_ERROR') {
      throw new ApiError(
        friendlyMessage(errorMessage, manualFallback),
        422,
        errorCode || 'VALIDATION_ERROR'
      );
    }

    throw new ApiError(
      friendlyMessage(errorMessage, manualFallback),
      response.status,
      errorCode
    );
  }

  const result: ReverseGeocodeResponse = await response.json();
  return result;
}

/**
 * Submit incident report to FastAPI backend (POST /api/v1/reports)
 * Uses multipart/form-data with actual image file and report fields.
 * Never fabricates mock success responses.
 */
export async function submitReport(
  data: CreateReportFormData
): Promise<CreateReportResponse> {
  // Client-side guard rails before network dispatch
  if (!data.image) {
    throw new Error('An evidence photograph is required.');
  }
  const desc = data.description.trim();
  if (!desc || desc.length < 10) {
    throw new Error('Description must be at least 10 characters.');
  }
  if (desc.length > 2000) {
    throw new Error('Description must not exceed 2000 characters.');
  }
  const locality = data.locality.trim();
  if (!locality) {
    throw new Error('Locality is required.');
  }
  if (!data.consent_ai_processing) {
    throw new Error('AI processing consent is required to proceed.');
  }

  // Construct standard multipart/form-data payload per API_CONTRACT.md
  const formData = new FormData();
  formData.append('image', data.image);
  formData.append('description', desc);
  formData.append('locality', locality);

  const stateCode = (data.state_code || '').trim().toUpperCase();
  const city = (data.city || '').trim();
  if (city.length > 100) {
    throw new Error('City must not exceed 100 characters.');
  }

  if (data.landmark && data.landmark.trim()) {
    formData.append('landmark', data.landmark.trim());
  }

  if (stateCode) {
    formData.append('state_code', stateCode);
  }
  if (city) {
    formData.append('city', city);
  }

  if (
    data.latitude !== null &&
    data.latitude !== undefined &&
    data.longitude !== null &&
    data.longitude !== undefined
  ) {
    formData.append('latitude', data.latitude.toString());
    formData.append('longitude', data.longitude.toString());
  }

  if (data.contact_name && data.contact_name.trim()) {
    formData.append('contact_name', data.contact_name.trim());
  }
  if (data.contact_email && data.contact_email.trim()) {
    formData.append('contact_email', data.contact_email.trim());
  }
  if (data.contact_phone && data.contact_phone.trim()) {
    formData.append('contact_phone', data.contact_phone.trim());
  }

  formData.append('include_contact_in_complaint', String(data.include_contact_in_complaint));
  formData.append('consent_ai_processing', 'true');

  let response: Response;
  const endpoint = buildApiUrl('/reports');
  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildAuthHeaders(),
      body: formData,
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new Error(`Unable to connect to Nigrani AI backend service: ${errorMsg}`);
  }

  if (!response.ok) {
    let errorMessage = `Server error (${response.status})`;
    try {
      const errJson = await response.json();
      throwIfAuthError(errJson?.error?.code);
      if (
        errJson?.error?.code === 'REPORT_PERSISTENCE_NOT_IMPLEMENTED' ||
        errJson?.error?.message?.includes('Report validation is available')
      ) {
        errorMessage =
          'Your incident details passed validation, but the report has not yet been saved. Please try again later.';
      } else if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      } else if (errJson?.detail) {
        errorMessage =
          typeof errJson.detail === 'string'
            ? errJson.detail
            : Array.isArray(errJson.detail)
            ? errJson.detail.map((d: { msg?: string }) => d.msg || JSON.stringify(d)).join(', ')
            : JSON.stringify(errJson.detail);
      }
    } catch (caught: unknown) {
      if (caught instanceof ApiError) {
        throw caught;
      }
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }
    throw new Error(errorMessage);
  }

  const result: CreateReportResponse = await response.json();

  // Store in active session upon genuine HTTP success
  let imagePreviewUrl: string | undefined;
  try {
    imagePreviewUrl = URL.createObjectURL(data.image);
  } catch {
    // ignore
  }

  const session: StoredReportSession = {
    report_id: result.report_id,
    reference: result.reference,
    // Replayed submissions return no token; empty means "use sign-in or the original key".
    access_token: result.access_token ?? '',
    status: result.status,
    created_at: result.created_at,
    locality: locality,
    landmark: data.landmark ? data.landmark.trim() : undefined,
    state_code: stateCode || undefined,
    state_name: getStateName(stateCode) || undefined,
    city: city || undefined,
    description: desc,
    has_coordinates: data.latitude !== null && data.longitude !== null,
    latitude: data.latitude ?? undefined,
    longitude: data.longitude ?? undefined,
    include_contact_in_complaint: data.include_contact_in_complaint,
    image_preview_url: imagePreviewUrl,
    has_ai_consent: data.consent_ai_processing,
  };
  saveActiveReportSession(session);

  return result;
}

/**
 * Retrieve a private report by reference with its report access token
 * GET /api/v1/reports/lookup/{reference}
 * Header: X-Report-Access-Token
 */
export async function fetchReportByReference(
  reference: string,
  accessToken: string
): Promise<ReportDetailResponse> {
  const cleanRef = reference.replace(/\s+/g, '').toUpperCase();
  const cleanToken = accessToken.trim();

  if (!cleanRef) {
    throw new ApiError(
      'Please enter your Report Reference code (e.g., NG-2026-ABC123).',
      400,
      'INVALID_REFERENCE'
    );
  }

  const referencePattern = /^NG-\d{4}-[A-Z0-9]{6}$/;
  if (!referencePattern.test(cleanRef)) {
    throw new ApiError(
      'Invalid Report Reference format. Reference code must follow the format NG-YYYY-XXXXXX (e.g., NG-2026-ABC123).',
      400,
      'INVALID_REFERENCE'
    );
  }

  if (!cleanToken) {
    throw new ApiError(
      'Please enter your one-time Access Token provided upon submission.',
      400,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  let response: Response;
  const endpoint = buildApiUrl(`/reports/lookup/${encodeURIComponent(cleanRef)}`);
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: buildAuthHeaders(cleanToken),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your internet connection or verify the backend server is running.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;

    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token is required to view this report. Please provide the token received upon submission.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: The access token is incorrect, expired, or the report does not exist. (Access tokens expire after a limited period; 30 days by default.)',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (response.status === 503) {
      throw new ApiError(
        'The incident report could not be retrieved from storage at this time. Please try again later.',
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: ReportDetailResponse = await response.json();
  return result;
}

/**
 * List reports linked to the currently signed-in resident's Google account.
 * GET /api/v1/me/reports
 * Requires Authorization: Bearer <token>.
 */
export async function getMyReports(): Promise<MyReportsResponse> {
  const bearerToken = getAccessToken();
  if (!bearerToken || !bearerToken.trim()) {
    throw new ApiError(
      'Please sign in with Google to view your saved reports.',
      401,
      'AUTH_REQUIRED'
    );
  }

  let response: Response;
  const endpoint = buildApiUrl('/me/reports');

  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: buildAuthHeaders(),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and try again.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;
    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 503) {
      throw new ApiError(
        friendlyMessage(
          errorMessage,
          'Your saved reports could not be loaded right now. Please try again later.'
        ),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: MyReportsResponse = await response.json();
  return result;
}

/**
 * Retrieve a private report by UUID using a report access token and/or bearer token.
 * GET /api/v1/reports/{report_id}
 */
export async function fetchReportById(
  reportId: string,
  accessToken?: string | null
): Promise<ReportDetailResponse> {
  const cleanId = (reportId || '').trim();
  const cleanToken = (accessToken || '').trim();

  if (!cleanId) {
    throw new ApiError('Report ID is required.', 400, 'INVALID_REPORT_ID');
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(
      'Please enter your access token or sign in to view this report.',
      401,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  let response: Response;
  const endpoint = buildApiUrl(`/reports/${encodeURIComponent(cleanId)}`);

  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: buildAuthHeaders(cleanToken),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and try again.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;
    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token or sign-in is required to view this report.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: This report could not be accessed with your current credentials.',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (response.status === 503) {
      throw new ApiError(
        friendlyMessage(
          errorMessage,
          'The incident report could not be retrieved right now. Please try again later.'
        ),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: ReportDetailResponse = await response.json();
  return result;
}

/**
 * Analyze an authorized incident report using AI
 * POST /api/v1/reports/{report_id}/analysis
 * Header: X-Report-Access-Token and/or Authorization: Bearer
 * Request has no body.
 */
export async function analyzeReport(
  reportId: string,
  accessToken?: string | null
): Promise<IncidentAnalysisResponse> {
  const cleanId = (reportId || '').trim();
  const cleanToken = (accessToken || '').trim();

  if (!cleanId) {
    throw new ApiError(
      'Report ID is required to request AI analysis.',
      400,
      'INVALID_REPORT_ID'
    );
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(
      'A report access token or Google sign-in is required to analyze this report.',
      401,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  let response: Response;
  const endpoint = buildApiUrl(`/reports/${encodeURIComponent(cleanId)}/analysis`);

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildAuthHeaders(cleanToken),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and retry.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;

    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token is required to analyze this report. Please provide the token received upon submission.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (response.status === 403 || errorCode === 'AI_CONSENT_REQUIRED') {
      throw new ApiError(
        'AI processing consent is required for this report. Analysis cannot proceed without citizen consent.',
        403,
        'AI_CONSENT_REQUIRED'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: The access token is incorrect, expired, or the report does not exist.',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (response.status === 409 || errorCode === 'AI_ANALYSIS_IN_PROGRESS') {
      throw new ApiError(
        'An analysis for this report is already in progress. Please wait a moment and try again.',
        409,
        'AI_ANALYSIS_IN_PROGRESS'
      );
    }

    if (response.status === 502 || errorCode === 'AI_INVALID_RESPONSE') {
      throw new ApiError(
        'The AI provider returned an invalid analysis. Please retry.',
        502,
        'AI_INVALID_RESPONSE'
      );
    }

    if (response.status === 504 || errorCode === 'AI_ANALYSIS_TIMEOUT') {
      throw new ApiError(
        'The incident analysis timed out. Please retry.',
        504,
        'AI_ANALYSIS_TIMEOUT'
      );
    }

    if (
      response.status === 503 ||
      errorCode === 'AI_EVIDENCE_UNAVAILABLE' ||
      errorCode === 'REPORT_RETRIEVAL_FAILED' ||
      errorCode === 'AI_ANALYSIS_FAILED' ||
      errorCode === 'AI_PROVIDER_NOT_CONFIGURED' ||
      errorCode === 'AI_RATE_LIMITED' ||
      errorCode === 'AI_QUOTA_EXHAUSTED' ||
      errorCode === 'AI_ANALYSIS_PERSISTENCE_FAILED'
    ) {
      throw new ApiError(
        friendlyMessage(errorMessage, 'Incident analysis service is temporarily unavailable. Please try again later.'),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: IncidentAnalysisResponse = await response.json();
  return result;
}

/**
 * Generate a deterministic complaint draft from resident-reviewed assessment data.
 * POST /api/v1/reports/{report_id}/complaint-draft
 * Header: X-Report-Access-Token: <access_token>
 */
export async function createComplaintDraft(
  reportId: string,
  accessToken: string | null | undefined,
  body: ComplaintDraftRequest
): Promise<ComplaintDraftResponse> {
  const cleanId = (reportId || '').trim();
  const cleanToken = (accessToken || '').trim();

  if (!cleanId) {
    throw new ApiError(
      'Report ID is required to prepare a complaint draft.',
      400,
      'INVALID_REPORT_ID'
    );
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(
      'A report access token or Google sign-in is required to prepare a complaint draft.',
      401,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  const payload: ComplaintDraftRequest = {
    reviewed_category: body.reviewed_category,
    reviewed_summary: body.reviewed_summary.trim(),
    human_confirmed: body.human_confirmed,
    ...(body.include_coordinates !== undefined
      ? { include_coordinates: body.include_coordinates }
      : {}),
  };

  let response: Response;
  const endpoint = buildApiUrl(`/reports/${encodeURIComponent(cleanId)}/complaint-draft`);

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildAuthHeaders(cleanToken, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(payload),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and try again.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;

    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token is required to prepare this complaint draft. Please provide the token received upon submission.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: The access token is incorrect, expired, or the report does not exist. (Access tokens expire after a limited period; 30 days by default.)',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (response.status === 409 || errorCode === 'ANALYSIS_NOT_READY') {
      throw new ApiError(
        'Complete the AI analysis before preparing a complaint draft.',
        409,
        'ANALYSIS_NOT_READY'
      );
    }

    if (errorCode === 'HUMAN_REVIEW_REQUIRED') {
      throw new ApiError(
        'Please confirm that you have reviewed the assessment before preparing the complaint draft.',
        422,
        'HUMAN_REVIEW_REQUIRED'
      );
    }

    if (response.status === 422 || errorCode === 'VALIDATION_ERROR') {
      throw new ApiError(
        errorMessage ||
          'Please check the reviewed category and summary (10 to 1000 characters) and try again.',
        422,
        errorCode || 'VALIDATION_ERROR'
      );
    }

    if (
      response.status === 503 ||
      errorCode === 'COMPLAINT_DRAFT_PERSISTENCE_FAILED' ||
      errorCode === 'REPORT_RETRIEVAL_FAILED'
    ) {
      throw new ApiError(
        friendlyMessage(errorMessage, 'The complaint draft service is temporarily unavailable. Please try again later.'),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: ComplaintDraftResponse = await response.json();
  return result;
}

/**
 * Create a manual handoff record (Gmail compose or guided official portal).
 * POST /api/v1/reports/{report_id}/handoff
 * Header: X-Report-Access-Token: <access_token>
 * Never sends emails or automates portal submission. Never logs compose URLs.
 */
export async function createHandoff(
  reportId: string,
  accessToken: string | null | undefined,
  body: HandoffRequest
): Promise<HandoffResponse> {
  const cleanId = (reportId || '').trim();
  const cleanToken = (accessToken || '').trim();

  if (!cleanId) {
    throw new ApiError(
      'Report ID is required to open a complaint handoff.',
      400,
      'INVALID_REPORT_ID'
    );
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(
      'A report access token or Google sign-in is required to open this complaint handoff.',
      401,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  const payload: HandoffRequest = {
    contact_id: body.contact_id.trim(),
    subject: body.subject.trim(),
    body: body.body.trim(),
    user_approved: body.user_approved,
  };

  let response: Response;
  const endpoint = buildApiUrl(`/reports/${encodeURIComponent(cleanId)}/handoff`);

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildAuthHeaders(cleanToken, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(payload),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and try again.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;

    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token is required to open this handoff. Please provide the token received upon submission.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: The access token is incorrect, expired, or the report does not exist. (Access tokens expire after a limited period; 30 days by default.)',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (errorCode === 'COMPLAINT_DRAFT_REQUIRED') {
      throw new ApiError(
        'Prepare a complaint draft before opening a handoff destination.',
        409,
        'COMPLAINT_DRAFT_REQUIRED'
      );
    }

    if (errorCode === 'CHANNEL_NOT_AVAILABLE') {
      throw new ApiError(
        'This destination is not currently available. Please choose another verified option.',
        409,
        'CHANNEL_NOT_AVAILABLE'
      );
    }

    if (errorCode === 'USER_APPROVAL_REQUIRED') {
      throw new ApiError(
        'Please approve the complaint text and destination before opening.',
        422,
        'USER_APPROVAL_REQUIRED'
      );
    }

    if (response.status === 422 || errorCode === 'VALIDATION_ERROR') {
      throw new ApiError(
        errorMessage ||
          'Please check the subject (1 to 200 characters) and body (20 to 5000 characters) and try again.',
        422,
        errorCode || 'VALIDATION_ERROR'
      );
    }

    if (response.status === 503 || errorCode === 'HANDOFF_PERSISTENCE_FAILED') {
      throw new ApiError(
        friendlyMessage(errorMessage, 'The handoff service is temporarily unavailable. Please try again later.'),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: HandoffResponse = await response.json();
  return result;
}

/**
 * List private per-channel handoff statuses for this report.
 * GET /api/v1/reports/{report_id}/submissions
 * Header: X-Report-Access-Token: <access_token>
 */
export async function listSubmissions(
  reportId: string,
  accessToken?: string | null
): Promise<SubmissionListResponse> {
  const cleanId = (reportId || '').trim();
  const cleanToken = (accessToken || '').trim();

  if (!cleanId) {
    throw new ApiError(
      'Report ID is required to load handoff statuses.',
      400,
      'INVALID_REPORT_ID'
    );
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(
      'A report access token or Google sign-in is required to load handoff statuses.',
      401,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  let response: Response;
  const endpoint = buildApiUrl(`/reports/${encodeURIComponent(cleanId)}/submissions`);

  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: buildAuthHeaders(cleanToken),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and try again.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;

    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token is required to view handoff statuses.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: The access token is incorrect, expired, or the report does not exist. (Access tokens expire after a limited period; 30 days by default.)',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (response.status === 503 || errorCode === 'REPORT_RETRIEVAL_FAILED') {
      throw new ApiError(
        friendlyMessage(errorMessage, 'Handoff statuses are temporarily unavailable. Please try again later.'),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: SubmissionListResponse = await response.json();
  return result;
}

/**
 * Record self-reported confirmation that the resident sent/submitted a handoff,
 * or add/update an optional resident-provided acknowledgement number.
 * POST /api/v1/reports/{report_id}/submission-confirmation
 * Header: X-Report-Access-Token: <access_token>
 */
export async function confirmSubmission(
  reportId: string,
  accessToken: string | null | undefined,
  body: SubmissionConfirmationRequest
): Promise<SubmissionSummary> {
  const cleanId = (reportId || '').trim();
  const cleanToken = (accessToken || '').trim();

  if (!cleanId) {
    throw new ApiError(
      'Report ID is required to confirm a handoff.',
      400,
      'INVALID_REPORT_ID'
    );
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(
      'A report access token or Google sign-in is required to confirm a handoff.',
      401,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  const ack = body.acknowledgement_reference?.trim();
  const payload: SubmissionConfirmationRequest = {
    submission_id: body.submission_id.trim(),
    ...(ack ? { acknowledgement_reference: ack } : {}),
  };

  let response: Response;
  const endpoint = buildApiUrl(
    `/reports/${encodeURIComponent(cleanId)}/submission-confirmation`
  );

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildAuthHeaders(cleanToken, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(payload),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and try again.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;

    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token is required to confirm this handoff.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (errorCode === 'SUBMISSION_NOT_FOUND') {
      throw new ApiError(
        'This handoff record could not be found for your report.',
        404,
        'SUBMISSION_NOT_FOUND'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: The access token is incorrect, expired, or the report does not exist. (Access tokens expire after a limited period; 30 days by default.)',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (errorCode === 'SUBMISSION_NOT_CONFIRMABLE') {
      throw new ApiError(
        'This handoff cannot be confirmed in its current state.',
        409,
        'SUBMISSION_NOT_CONFIRMABLE'
      );
    }

    if (response.status === 422 || errorCode === 'VALIDATION_ERROR') {
      throw new ApiError(
        errorMessage ||
          'Check the complaint number format (up to 100 characters, starting with a letter or digit).',
        422,
        errorCode || 'VALIDATION_ERROR'
      );
    }

    if (response.status === 503 || errorCode === 'HANDOFF_PERSISTENCE_FAILED') {
      throw new ApiError(
        errorMessage ||
          'Could not save your confirmation right now. Please try again later.',
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: SubmissionSummary = await response.json();
  return result;
}

/**
 * Prepare a draft-only public social awareness post for X or Facebook.
 * POST /api/v1/reports/{report_id}/social-drafts
 * Header: X-Report-Access-Token: <access_token>
 * Never publishes anything; requires separate explicit public-sharing consent.
 */
export async function createSocialDraft(
  reportId: string,
  accessToken: string | null | undefined,
  body: SocialDraftRequest
): Promise<SocialDraftResponse> {
  const cleanId = (reportId || '').trim();
  const cleanToken = (accessToken || '').trim();

  if (!cleanId) {
    throw new ApiError(
      'Report ID is required to prepare a social post draft.',
      400,
      'INVALID_REPORT_ID'
    );
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(
      'A report access token or Google sign-in is required to prepare a social post draft.',
      401,
      'REPORT_ACCESS_TOKEN_REQUIRED'
    );
  }

  const payload: SocialDraftRequest = {
    platform: body.platform,
    consent_public_sharing: body.consent_public_sharing,
  };

  let response: Response;
  const endpoint = buildApiUrl(`/reports/${encodeURIComponent(cleanId)}/social-drafts`);

  try {
    response = await fetch(endpoint, {
      method: 'POST',
      headers: buildAuthHeaders(cleanToken, {
        'Content-Type': 'application/json',
      }),
      body: JSON.stringify(payload),
    });
  } catch (netErr: unknown) {
    const errorMsg = netErr instanceof Error ? netErr.message : 'Network failure';
    throw new ApiError(
      `Unable to connect to Nigrani AI backend service: ${errorMsg}. Please check your connection and try again.`,
      0,
      'NETWORK_ERROR'
    );
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    let errorMessage = `Server error (${response.status})`;

    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      if (response.statusText) {
        errorMessage = `Server returned ${response.status}: ${response.statusText}`;
      }
    }

    throwIfAuthError(errorCode);

    if (response.status === 401 || errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED') {
      throw new ApiError(
        'Access token is required to prepare a social post draft. Please provide the token received upon submission.',
        401,
        'REPORT_ACCESS_TOKEN_REQUIRED'
      );
    }

    if (response.status === 404 || errorCode === 'REPORT_ACCESS_DENIED') {
      throw new ApiError(
        'Report access denied: The access token is incorrect, expired, or the report does not exist. (Access tokens expire after a limited period; 30 days by default.)',
        404,
        'REPORT_ACCESS_DENIED'
      );
    }

    if (errorCode === 'REVIEW_REQUIRED') {
      throw new ApiError(
        'Complete your assessment review and prepare a complaint draft before creating a social post draft.',
        409,
        'REVIEW_REQUIRED'
      );
    }

    if (errorCode === 'PUBLIC_SHARING_CONSENT_REQUIRED') {
      throw new ApiError(
        'Please tick the separate public-sharing consent box before preparing a post draft.',
        422,
        'PUBLIC_SHARING_CONSENT_REQUIRED'
      );
    }

    if (response.status === 422 || errorCode === 'VALIDATION_ERROR') {
      throw new ApiError(
        friendlyMessage(
          errorMessage,
          'Please choose X, Facebook, or Instagram and confirm public-sharing consent.'
        ),
        422,
        errorCode || 'VALIDATION_ERROR'
      );
    }

    if (
      response.status === 503 ||
      errorCode === 'SOCIAL_DRAFT_PERSISTENCE_FAILED' ||
      errorCode === 'REPORT_RETRIEVAL_FAILED'
    ) {
      throw new ApiError(
        friendlyMessage(
          errorMessage,
          'The social post draft service is temporarily unavailable. Please try again later.'
        ),
        503,
        errorCode || 'SERVICE_UNAVAILABLE'
      );
    }

    throw new ApiError(errorMessage, response.status, errorCode);
  }

  const result: SocialDraftResponse = await response.json();
  return result;
}

/**
 * Download the resident's PDF copy of a report.
 * GET /api/v1/reports/{report_id}/pdf
 * Auth: X-Report-Access-Token when supplied, plus Authorization: Bearer when signed in.
 * Never places any token or bearer value in a URL or log.
 */
export async function downloadReportPdf(
  reportId: string,
  reference: string,
  accessToken?: string | null
): Promise<void> {
  const cleanId = (reportId || '').trim();
  const cleanRef = (reference || '').trim().replace(/[^A-Za-z0-9_-]/g, '') || 'report';
  const cleanToken = (accessToken || '').trim();

  const openFailedMessage =
    "We couldn't open this report. Check your reference and key, or sign in.";
  const pdfFailedMessage =
    "The PDF couldn't be created right now. Please try again.";

  if (!cleanId) {
    throw new ApiError(openFailedMessage, 400, 'INVALID_REPORT_ID');
  }

  if (!cleanToken && !getAccessToken()) {
    throw new ApiError(openFailedMessage, 401, 'REPORT_ACCESS_TOKEN_REQUIRED');
  }

  const endpoint = buildApiUrl(`/reports/${encodeURIComponent(cleanId)}/pdf`);

  let response: Response;
  try {
    response = await fetch(endpoint, {
      method: 'GET',
      headers: buildAuthHeaders(cleanToken, {
        Accept: 'application/pdf',
      }),
    });
  } catch {
    throw new ApiError(pdfFailedMessage, 0, 'NETWORK_ERROR');
  }

  if (!response.ok) {
    let errorCode: string | undefined;
    try {
      const errJson = await response.json();
      errorCode = errJson?.error?.code;
    } catch {
      // Response body may be empty or non-JSON.
    }

    throwIfAuthError(errorCode);

    if (
      response.status === 401 ||
      response.status === 404 ||
      errorCode === 'REPORT_ACCESS_TOKEN_REQUIRED' ||
      errorCode === 'REPORT_ACCESS_DENIED'
    ) {
      throw new ApiError(
        openFailedMessage,
        response.status,
        errorCode ||
          (response.status === 401
            ? 'REPORT_ACCESS_TOKEN_REQUIRED'
            : 'REPORT_ACCESS_DENIED')
      );
    }

    if (response.status === 503 || errorCode === 'REPORT_PDF_FAILED') {
      throw new ApiError(
        pdfFailedMessage,
        503,
        errorCode || 'REPORT_PDF_FAILED'
      );
    }

    throw new ApiError(pdfFailedMessage, response.status, errorCode);
  }

  const blob = await response.blob();
  triggerBlobDownload(blob, `nigrani-report-${cleanRef}.pdf`);
}
