/**
 * Indian state / union territory codes for routing jurisdiction selection.
 * Matches backend/app/core/jurisdictions.py STATE_NAMES exactly (ISO 3166-2:IN without "IN-").
 * "IN" (national) is intentionally excluded from the resident picker.
 */

export interface JurisdictionState {
  code: string;
  name: string;
  cities: string[];
}

export interface JurisdictionsResponse {
  states: JurisdictionState[];
}

/**
 * Response from GET /api/v1/geo/reverse?lat=...&lon=... (public, no token).
 * Matches API_CONTRACT.md exactly.
 */
export interface ReverseGeocodeResponse {
  in_india: boolean;
  state_code: string | null;
  state_name: string | null;
  city: string | null;
  locality: string | null;
  attribution: string;
}

export const INDIAN_STATE_NAMES: Record<string, string> = {
  AN: 'Andaman and Nicobar Islands',
  AP: 'Andhra Pradesh',
  AR: 'Arunachal Pradesh',
  AS: 'Assam',
  BR: 'Bihar',
  CH: 'Chandigarh',
  CG: 'Chhattisgarh',
  DH: 'Dadra and Nagar Haveli and Daman and Diu',
  DL: 'Delhi',
  GA: 'Goa',
  GJ: 'Gujarat',
  HR: 'Haryana',
  HP: 'Himachal Pradesh',
  JK: 'Jammu and Kashmir',
  JH: 'Jharkhand',
  KA: 'Karnataka',
  KL: 'Kerala',
  LA: 'Ladakh',
  LD: 'Lakshadweep',
  MP: 'Madhya Pradesh',
  MH: 'Maharashtra',
  MN: 'Manipur',
  ML: 'Meghalaya',
  MZ: 'Mizoram',
  NL: 'Nagaland',
  OD: 'Odisha',
  PY: 'Puducherry',
  PB: 'Punjab',
  RJ: 'Rajasthan',
  SK: 'Sikkim',
  TN: 'Tamil Nadu',
  TG: 'Telangana',
  TR: 'Tripura',
  UP: 'Uttar Pradesh',
  UK: 'Uttarakhand',
  WB: 'West Bengal',
};

export interface StateOption {
  code: string;
  name: string;
}

export const ALL_INDIAN_STATES: StateOption[] = Object.entries(INDIAN_STATE_NAMES).map(
  ([code, name]) => ({ code, name })
);

export function getStateName(code?: string | null): string | null {
  if (!code) return null;
  return INDIAN_STATE_NAMES[code.trim().toUpperCase()] ?? null;
}
