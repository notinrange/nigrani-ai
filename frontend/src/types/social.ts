/**
 * Types and schemas for optional public social awareness post drafts.
 * Strictly matches API_CONTRACT.md section:
 * POST /api/v1/reports/{report_id}/social-drafts
 *
 * Draft-only in MVP: no X API, no Meta Graph API, no auto-publishing.
 */

export type SocialPlatform = 'X' | 'FACEBOOK';

export type SocialChannel = 'CPCB_SOCIAL_X' | 'CPCB_SOCIAL_FACEBOOK';

export interface SocialDraftRequest {
  platform: SocialPlatform;
  consent_public_sharing: boolean;
}

export interface SocialDraftResponse {
  submission_id: string;
  platform: SocialPlatform;
  channel: SocialChannel;
  status: 'SOCIAL_READY' | string;
  text: string;
  character_count: number;
  character_limit: number | null;
  public_locality: string;
  image_included: boolean;
  privacy_notes: string[];
  publishing_note: string;
  created_at: string;
}
