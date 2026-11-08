/**
 * API client for Nigrani AI frontend
 * Adheres strictly to API_CONTRACT.md
 * Never calls Supabase or Gemini directly.
 * Uses mock data by default for offline/testable frontend development.
 */

import { CreateReportFormData, CreateReportResponse, StoredReportSession } from '../types/report';

const SESSION_STORAGE_KEY = 'nigrani_active_report';
const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || '/api/v1';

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
 * Generate a mock reference code adhering to format NG-YYYY-XXXXXX
 */
function generateMockReference(): string {
  const chars = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  let rand = '';
  for (let i = 0; i < 6; i++) {
    rand += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return `NG-2026-${rand}`;
}

/**
 * Generate mock access token
 */
function generateMockAccessToken(): string {
  const chars = 'abcdefghijklmnopqrstuvwxyzABCDEFGHIJKLMNOPQRSTUVWXYZ0123456789';
  let token = 'tok_';
  for (let i = 0; i < 32; i++) {
    token += chars.charAt(Math.floor(Math.random() * chars.length));
  }
  return token;
}

/**
 * Submit incident report
 * Supports mock simulation and real backend API
 */
export async function submitReport(
  data: CreateReportFormData,
  options?: { forceMock?: boolean }
): Promise<CreateReportResponse> {
  const useMock = options?.forceMock ?? (import.meta.env.VITE_USE_MOCK !== 'false');

  if (useMock) {
    // Simulate network delay for realistic UI states
    await new Promise((resolve) => setTimeout(resolve, 800));

    // Basic client-side validation
    if (!data.image) {
      throw new Error('An evidence photograph is required.');
    }
    if (!data.description || data.description.trim().length < 10) {
      throw new Error('Description must be at least 10 characters.');
    }
    if (data.description.length > 2000) {
      throw new Error('Description must not exceed 2000 characters.');
    }
    if (!data.locality || data.locality.trim().length === 0) {
      throw new Error('Locality is required.');
    }
    if (!data.consent_ai_processing) {
      throw new Error('AI processing consent is required to proceed.');
    }

    const mockResponse: CreateReportResponse = {
      report_id: `rep_${Date.now()}_${Math.random().toString(36).substring(2, 9)}`,
      reference: generateMockReference(),
      access_token: generateMockAccessToken(),
      status: 'RECEIVED',
      created_at: new Date().toISOString(),
    };

    // Store in active session
    let imagePreviewUrl: string | undefined;
    try {
      imagePreviewUrl = URL.createObjectURL(data.image);
    } catch {
      // ignore
    }

    const session: StoredReportSession = {
      report_id: mockResponse.report_id,
      reference: mockResponse.reference,
      access_token: mockResponse.access_token,
      status: mockResponse.status,
      created_at: mockResponse.created_at,
      locality: data.locality.trim(),
      landmark: data.landmark.trim() || undefined,
      description: data.description.trim(),
      has_coordinates: data.latitude !== null && data.longitude !== null,
      latitude: data.latitude ?? undefined,
      longitude: data.longitude ?? undefined,
      include_contact_in_complaint: data.include_contact_in_complaint,
      image_preview_url: imagePreviewUrl,
    };
    saveActiveReportSession(session);

    return mockResponse;
  }

  // Real backend submission according to API_CONTRACT.md
  const formData = new FormData();
  if (data.image) {
    formData.append('image', data.image);
  }
  formData.append('description', data.description);
  formData.append('locality', data.locality);
  if (data.landmark) formData.append('landmark', data.landmark);
  if (data.latitude !== null) formData.append('latitude', data.latitude.toString());
  if (data.longitude !== null) formData.append('longitude', data.longitude.toString());
  if (data.contact_name) formData.append('contact_name', data.contact_name);
  if (data.contact_email) formData.append('contact_email', data.contact_email);
  if (data.contact_phone) formData.append('contact_phone', data.contact_phone);
  formData.append('include_contact_in_complaint', String(data.include_contact_in_complaint));
  formData.append('consent_ai_processing', String(data.consent_ai_processing));

  const response = await fetch(`${API_BASE_URL}/reports`, {
    method: 'POST',
    body: formData,
  });

  if (!response.ok) {
    let errorMessage = 'Failed to submit incident report';
    try {
      const errJson = await response.json();
      if (errJson?.error?.message) {
        errorMessage = errJson.error.message;
      }
    } catch {
      // fallback
    }
    throw new Error(errorMessage);
  }

  const result: CreateReportResponse = await response.json();
  return result;
}
