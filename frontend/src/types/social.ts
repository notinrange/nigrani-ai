/**
 * Types and schemas for optional resident-posted social media drafts.
 * Strictly matches API_CONTRACT.md section:
 * POST /api/v1/reports/{report_id}/social-drafts
 *
 * Residents post manually from their own accounts (D-004 revised).
 * No X API, no Meta Graph API, no auto-posting.
 */

export type SocialPlatform = 'X' | 'FACEBOOK' | 'INSTAGRAM';

export type SocialChannel = 'SOCIAL_X' | 'SOCIAL_FACEBOOK' | 'SOCIAL_INSTAGRAM';

export interface SocialAuthorityTag {
  authority_name: string;
  handle: string | null;
  profile_url: string;
}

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
  authority_tags: SocialAuthorityTag[];
  share_url: string | null;
  image_included: boolean;
  privacy_notes: string[];
  posting_note: string;
  created_at: string;
}
