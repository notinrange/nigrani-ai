import React, { useEffect, useState } from 'react';
import {
  Megaphone,
  ShieldAlert,
  Lock,
  ImageOff,
  Copy,
  Check,
  RefreshCw,
} from 'lucide-react';
import {
  SocialDraftResponse,
  SocialPlatform,
} from '../../types/social';
import { ApiError, createSocialDraft } from '../../services/api';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

export interface SocialShareSectionProps {
  reportId: string | null | undefined;
  accessToken: string | null | undefined;
  className?: string;
}

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  X: 'X',
  FACEBOOK: 'Facebook',
};

export const SocialShareSection: React.FC<SocialShareSectionProps> = ({
  reportId,
  accessToken,
  className = '',
}) => {
  const [platform, setPlatform] = useState<SocialPlatform | ''>('');
  const [consentPublicSharing, setConsentPublicSharing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<SocialDraftResponse | null>(null);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  useEffect(() => {
    setPlatform('');
    setConsentPublicSharing(false);
    setIsSubmitting(false);
    setErrorMsg(null);
    setDraft(null);
    setCopyState('idle');
  }, [reportId]);

  const handlePlatformChange = (nextPlatform: SocialPlatform) => {
    setPlatform(nextPlatform);
    setConsentPublicSharing(false);
    setErrorMsg(null);
  };

  const canPrepare =
    Boolean(platform) && consentPublicSharing && !isSubmitting;

  const handlePrepareDraft = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canPrepare || !platform) return;

    setErrorMsg(null);
    setCopyState('idle');

    const cleanId = (reportId || '').trim();
    const cleanToken = (accessToken || '').trim();
    if (!cleanId || !cleanToken) {
      setErrorMsg(
        'A valid report session and access token are required to prepare a social post draft.'
      );
      return;
    }

    setIsSubmitting(true);

    try {
      const response = await createSocialDraft(cleanId, cleanToken, {
        platform,
        consent_public_sharing: true,
      });
      setDraft(response);
    } catch (err: unknown) {
      setErrorMsg(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to prepare the social post draft. Please try again.'
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyPostText = async () => {
    if (!draft) return;

    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(draft.text);
        ok = true;
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = draft.text;
        document.body.appendChild(textarea);
        textarea.select();
        ok = document.execCommand('copy');
        document.body.removeChild(textarea);
      }
    } catch {
      ok = false;
    }

    setCopyState(ok ? 'copied' : 'failed');
    setTimeout(() => setCopyState('idle'), 4000);
  };

  const handleSwitchToOtherPlatform = () => {
    if (!draft) return;
    const otherPlatform: SocialPlatform = draft.platform === 'X' ? 'FACEBOOK' : 'X';
    setDraft(null);
    setPlatform(otherPlatform);
    setConsentPublicSharing(false);
    setErrorMsg(null);
    setCopyState('idle');
  };

  const copied = copyState === 'copied';

  return (
    <Card className={`p-4 sm:p-6 border-slate-300 bg-slate-50/40 space-y-5 ${className}`}>
      {/* Clearly separate section header */}
      <div className="space-y-1.5 pb-4 border-b border-slate-200">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="p-1 rounded bg-slate-200 text-slate-700 inline-flex">
            <Megaphone className="w-4 h-4" aria-hidden="true" />
          </span>
          <Badge variant="neutral" size="sm">Optional · Public</Badge>
          {draft && (
            <Badge variant="info" size="sm">Draft ready — not published</Badge>
          )}
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
          Optional: public awareness post
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          Separate from your private complaint. If you choose to opt in, this prepares a <strong>public</strong> awareness draft only. It is posted (if at all) manually by a Nigrani AI operator from Nigrani AI&apos;s own account. It is not a complaint to any authority. Nigrani AI is independent and not affiliated with any government authority.
        </p>
      </div>

      {/* Explicit public sharing scope */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-2 text-xs text-slate-700">
        <p className="font-semibold text-slate-900 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
          <span>What may be shared publicly</span>
        </p>
        <p className="leading-relaxed">
          <strong>May include:</strong> broad area only and your reviewed summary with personal details removed.
        </p>
        <p className="leading-relaxed text-slate-600">
          <strong>Never includes:</strong> your name, phone number, email address, landmark, exact location, or the photo.
        </p>
      </div>

      {errorMsg && (
        <Alert
          type="error"
          title="Could Not Prepare Post Draft"
          onDismiss={() => setErrorMsg(null)}
          className="text-xs"
        >
          <p>{errorMsg}</p>
        </Alert>
      )}

      {!draft ? (
        <form onSubmit={handlePrepareDraft} noValidate aria-busy={isSubmitting} className="space-y-4">
          <span className="sr-only" role="status" aria-live="polite">
            {isSubmitting ? 'Preparing public awareness post draft, please wait.' : ''}
          </span>

          {/* Platform choice (nothing preselected) */}
          <fieldset className="space-y-2">
            <legend className="text-sm font-semibold text-slate-800">
              Choose platform <span className="text-rose-500" aria-hidden="true">*</span>
            </legend>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 pt-1">
              {(['X', 'FACEBOOK'] as SocialPlatform[]).map((option) => {
                const inputId = `social-platform-${option.toLowerCase()}`;
                const isSelected = platform === option;
                return (
                  <label
                    key={option}
                    htmlFor={inputId}
                    className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer transition-colors ${
                      isSelected
                        ? 'border-brand-400 bg-brand-50/30'
                        : 'border-slate-200 bg-white hover:bg-slate-50'
                    }`}
                  >
                    <input
                      id={inputId}
                      type="radio"
                      name="social-platform"
                      value={option}
                      checked={isSelected}
                      disabled={isSubmitting}
                      onChange={() => handlePlatformChange(option)}
                      className="h-4 w-4 text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
                    />
                    <span className="text-sm font-medium text-slate-900">
                      {PLATFORM_LABELS[option]}
                    </span>
                  </label>
                );
              })}
            </div>
          </fieldset>

          {/* Separate public-sharing consent checkbox (unchecked by default) */}
          <div
            className={`rounded-lg border-2 p-3.5 sm:p-4 flex items-start gap-3 transition-colors ${
              consentPublicSharing
                ? 'border-brand-200 bg-brand-50/20'
                : 'border-slate-200 bg-white'
            }`}
          >
            <input
              id="public-sharing-consent-checkbox"
              type="checkbox"
              checked={consentPublicSharing}
              disabled={isSubmitting}
              onChange={(e) => setConsentPublicSharing(e.target.checked)}
              aria-required="true"
              className="mt-0.5 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
            />
            <label
              htmlFor="public-sharing-consent-checkbox"
              className="text-xs text-slate-700 leading-relaxed cursor-pointer select-none min-w-0"
            >
              <span className="font-semibold text-slate-900 block">
                I consent to public sharing of this incident on Nigrani AI&apos;s social accounts{' '}
                <span className="text-rose-500" aria-hidden="true">*</span>
              </span>
              <span className="text-slate-500 block mt-0.5">
                This consent is separate from AI analysis and private complaint preparation. Skipping this section leaves your report private.
              </span>
            </label>
          </div>

          <Button
            type="submit"
            variant="secondary"
            size="md"
            disabled={!canPrepare}
            isLoading={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? 'Preparing post draft...' : 'Prepare post draft'}
          </Button>
        </form>
      ) : (
        <div role="region" aria-label="Social post draft preview" className="space-y-4">
          {/* Platform, locality, and character count */}
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-600">
            <div className="flex flex-wrap items-center gap-2">
              <span className="font-semibold text-slate-900">
                Platform: {PLATFORM_LABELS[draft.platform]}
              </span>
              <span aria-hidden="true">·</span>
              <span>Broad area: {draft.public_locality}</span>
            </div>
            <span className="font-mono text-slate-700">
              {draft.character_limit !== null
                ? `${draft.character_count} / ${draft.character_limit}`
                : `${draft.character_count} characters`}
            </span>
          </div>

          {/* Exact read-only post text preserving line breaks */}
          <div className="space-y-1.5">
            <span className="block text-xs font-semibold text-slate-800">
              Exact post draft text (read-only)
            </span>
            <pre
              aria-label="Social post draft text"
              className="rounded-xl border border-slate-300 bg-white p-4 text-sm text-slate-900 font-sans leading-relaxed whitespace-pre-wrap break-words"
            >
              {draft.text}
            </pre>
          </div>

          {/* No photo notice (never renders evidence photo) */}
          {!draft.image_included && (
            <div className="rounded-lg border border-slate-200 bg-white p-3 flex items-center gap-2 text-xs font-medium text-slate-800">
              <ImageOff className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
              <span>No photo will be posted</span>
            </div>
          )}

          {/* Privacy notes */}
          {draft.privacy_notes.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-2 text-xs">
              <h3 className="font-semibold text-slate-900">Privacy checks</h3>
              <ul className="space-y-1.5 text-slate-700 list-disc pl-4">
                {draft.privacy_notes.map((note, idx) => (
                  <li key={idx} className="leading-relaxed break-words">
                    {note}
                  </li>
                ))}
              </ul>
            </div>
          )}

          {/* Prominent publishing note */}
          <div
            role="note"
            className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 sm:p-4 flex items-start gap-2.5 text-xs text-amber-950"
          >
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed font-medium break-words">
              {draft.publishing_note}
            </p>
          </div>

          {/* Actions: Copy post text & Prepare for the other platform only */}
          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <Button
              type="button"
              variant="primary"
              size="md"
              onClick={handleCopyPostText}
              leftIcon={
                copied ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )
              }
              className="w-full sm:w-auto"
            >
              {copied ? 'Copied post text' : 'Copy post text'}
            </Button>

            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleSwitchToOtherPlatform}
              leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Prepare for the other platform
            </Button>

            <span
              role="status"
              aria-live="polite"
              className={
                copyState === 'failed' ? 'text-xs text-rose-700' : 'sr-only'
              }
            >
              {copyState === 'copied' && 'Post text copied to clipboard.'}
              {copyState === 'failed' &&
                'Copy failed. Select the post draft text above and copy it manually.'}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
};
