/**
 * Types and schemas for Environmental Incident AI Analysis
 * Strictly matches backend app/schemas/analysis.py and API_CONTRACT.md
 */

import { BadgeVariant } from '../components/common/Badge';

export type IncidentCategory =
  | 'garbage_accumulation'
  | 'suspected_open_waste_burning'
  | 'visible_smoke_or_haze'
  | 'sewage_or_stagnant_water'
  | 'construction_dust_or_debris'
  | 'other'
  | 'unclear';

export type ConfidenceLevel = 'low' | 'medium' | 'high' | 'unknown';

export interface IncidentAnalysisResult {
  incident_category: IncidentCategory;
  factual_summary: string;
  visual_observations: string[];
  visible_evidence: string[];
  uncertainties: string[];
  confidence_level: ConfidenceLevel;
  requires_human_review: boolean;
}

export interface IncidentAnalysisResponse {
  report_id: string;
  analysis_id: string;
  provider: 'mock' | 'adk_gemini' | string;
  model_name: string;
  prompt_version: string;
  schema_version: string;
  created_at: string;
  result: IncidentAnalysisResult;
}

export const INCIDENT_CATEGORY_LABELS: Record<IncidentCategory, string> = {
  garbage_accumulation: 'Garbage Accumulation',
  suspected_open_waste_burning: 'Suspected Open Waste Burning',
  visible_smoke_or_haze: 'Visible Smoke or Haze',
  sewage_or_stagnant_water: 'Sewage or Stagnant Water',
  construction_dust_or_debris: 'Construction Dust or Debris',
  other: 'Other Waste Incident',
  unclear: 'Unclear / Inconclusive Evidence',
};

export function formatIncidentCategory(category: IncidentCategory | string): string {
  if (category in INCIDENT_CATEGORY_LABELS) {
    return INCIDENT_CATEGORY_LABELS[category as IncidentCategory];
  }
  return category
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export const CONFIDENCE_LEVEL_LABELS: Record<ConfidenceLevel, string> = {
  low: 'Low Confidence',
  medium: 'Medium Confidence',
  high: 'High Confidence',
  unknown: 'Unknown Confidence',
};

export function formatConfidenceLevel(level: ConfidenceLevel | string): string {
  if (level in CONFIDENCE_LEVEL_LABELS) {
    return CONFIDENCE_LEVEL_LABELS[level as ConfidenceLevel];
  }
  return level
    .replace(/_/g, ' ')
    .replace(/\b\w/g, (char) => char.toUpperCase());
}

export function getConfidenceBadgeVariant(level: ConfidenceLevel | string): BadgeVariant {
  switch (level) {
    case 'high':
      return 'success';
    case 'medium':
      return 'brand';
    case 'low':
      return 'warning';
    case 'unknown':
    default:
      return 'neutral';
  }
}
