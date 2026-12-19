import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Megaphone,
  ShieldAlert,
  Lock,
  Copy,
  Check,
  ExternalLink,
  RefreshCw,
  AlertTriangle,
  AtSign,
  Download,
  Share2,
} from 'lucide-react';
import {
  SocialDraftResponse,
  SocialPlatform,
} from '../../types/social';
import { ApiError, createSocialDraft } from '../../services/api';
import { getAccessToken } from '../../services/auth';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import {
  SHARE_CARD_FILENAME,
  ShareCardInput,
  drawShareCard,
  extractCategoryPhrase,
  formatHandlesList,
  generateShareCardBlob,
  generateShareCardFile,
} from './shareCard';

export interface SocialShareSectionProps {
  reportId: string | null | undefined;
  accessToken: string | null | undefined;
  reviewedCategory?: string | null;
  className?: string;
}

const PLATFORM_OPTIONS: SocialPlatform[] = ['X', 'FACEBOOK', 'INSTAGRAM'];

const PLATFORM_LABELS: Record<SocialPlatform, string> = {
  X: 'X',
  FACEBOOK: 'Facebook',
  INSTAGRAM: 'Instagram',
};

function canUseFileShare(): boolean {
  if (
    typeof navigator === 'undefined' ||
    typeof navigator.share !== 'function' ||
    typeof navigator.canShare !== 'function'
  ) {
    return false;
  }
  try {
    const probe = new File([''], 'probe.png', { type: 'image/png' });
    return navigator.canShare({ files: [probe] });
  } catch {
    return false;
  }
}

async function copyTextToClipboard(text: string): Promise<boolean> {
  try {
    if (navigator.clipboard && navigator.clipboard.writeText) {
      await navigator.clipboard.writeText(text);
      return true;
    }
    const textarea = document.createElement('textarea');
    textarea.value = text;
    document.body.appendChild(textarea);
    textarea.select();
    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);
    return ok;
  } catch {
    return false;
  }
}

function openExternalSafely(url: string): boolean {
  // Passing "noopener" makes window.open return null even on success, which
  // would wrongly report a blocked popup. Open, then sever the opener link.
  const openedWindow = window.open(url, '_blank');
  if (openedWindow) {
    openedWindow.opener = null;
    return true;
  }
  return false;
}

export const SocialShareSection: React.FC<SocialShareSectionProps> = ({
  reportId,
  accessToken,
  reviewedCategory = null,
  className = '',
}) => {
  const [platform, setPlatform] = useState<SocialPlatform | ''>('');
  const [consentPublicSharing, setConsentPublicSharing] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [draft, setDraft] = useState<SocialDraftResponse | null>(null);
  const [popupBlockedUrl, setPopupBlockedUrl] = useState<string | null>(null);
  const [popupBlockedLabel, setPopupBlockedLabel] = useState<string>('');
  const [copyState, setCopyState] = useState<
    'idle' | 'copied' | 'copied_paste' | 'failed'
  >('idle');
  const [isDownloadingCard, setIsDownloadingCard] = useState(false);
  const [isSharingNative, setIsSharingNative] = useState(false);
  const [cardError, setCardError] = useState<string | null>(null);

  const draftTextRef = useRef<HTMLPreElement>(null);
  const cardCanvasRef = useRef<HTMLCanvasElement>(null);

  const fileShareSupported = useMemo(() => canUseFileShare(), []);

  const shareCardInput = useMemo<ShareCardInput | null>(() => {
    if (!draft) return null;
    return {
      categoryPhrase: extractCategoryPhrase(draft.text, reviewedCategory),
      publicLocality: draft.public_locality,
      handles: formatHandlesList(draft.authority_tags.map((t) => t.handle)),
    };
  }, [draft, reviewedCategory]);

  useEffect(() => {
    setPlatform('');
    setConsentPublicSharing(false);
    setIsSubmitting(false);
    setErrorMsg(null);
    setDraft(null);
    setPopupBlockedUrl(null);
    setPopupBlockedLabel('');
    setCopyState('idle');
    setCardError(null);
  }, [reportId]);

  useEffect(() => {
    if (cardCanvasRef.current && shareCardInput) {
      drawShareCard(cardCanvasRef.current, shareCardInput);
    }
  }, [shareCardInput]);

  // Prepare the share card file ahead of the tap: Safari only allows
  // navigator.share() directly inside the user's click, with no awaits before it.
  const [cardFile, setCardFile] = useState<File | null>(null);
  useEffect(() => {
    setCardFile(null);
    if (!shareCardInput || !fileShareSupported) return;
    let cancelled = false;
    generateShareCardFile(shareCardInput)
      .then((file) => {
        if (!cancelled) setCardFile(file);
      })
      .catch(() => {
        if (!cancelled) setCardFile(null);
      });
    return () => {
      cancelled = true;
    };
  }, [shareCardInput, fileShareSupported]);

  const selectDraftTextForManualCopy = () => {
    const el = draftTextRef.current;
    if (!el || typeof window.getSelection !== 'function') return;
    try {
      const range = document.createRange();
      range.selectNodeContents(el);
      const selection = window.getSelection();
      selection?.removeAllRanges();
      selection?.addRange(range);
    } catch {
      // Ignore selection API failures in restricted environments.
    }
  };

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
    setPopupBlockedUrl(null);
    setPopupBlockedLabel('');
    setCopyState('idle');
    setCardError(null);

    const cleanId = (reportId || '').trim();
    const cleanToken = (accessToken || '').trim();
    if (!cleanId || (!cleanToken && !getAccessToken())) {
      setErrorMsg(
        'A valid report session with an access token or Google sign-in is required to prepare a social post draft.'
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

  const handleOpenX = () => {
    if (!draft || draft.platform !== 'X' || !draft.share_url) return;
    const opened = openExternalSafely(draft.share_url);
    if (opened) {
      setPopupBlockedUrl(null);
      setPopupBlockedLabel('');
    } else {
      setPopupBlockedUrl(draft.share_url);
      setPopupBlockedLabel('Open X to post');
    }
  };

  const handleShareToPageWithAutoCopy = async (
    targetUrl: string,
    fallbackLabel: string
  ) => {
    if (!draft) return;

    // Start the clipboard write while this page still has focus (browsers reject it
    // once the new tab takes focus), then open synchronously so popup blockers keep
    // the user activation. Await the copy result afterwards.
    const copyPromise = copyTextToClipboard(draft.text);
    const opened = openExternalSafely(targetUrl);
    if (opened) {
      setPopupBlockedUrl(null);
      setPopupBlockedLabel('');
    } else {
      setPopupBlockedUrl(targetUrl);
      setPopupBlockedLabel(fallbackLabel);
    }

    const ok = await copyPromise;
    if (ok) {
      setCopyState('copied_paste');
    } else {
      selectDraftTextForManualCopy();
      setCopyState('failed');
    }
  };

  const handleNativeShare = async () => {
    if (!draft || !shareCardInput || isSharingNative) return;
    setCardError(null);
    setIsSharingNative(true);

    // Start the copy and open the share sheet in the same tick as the tap.
    const copyPromise = copyTextToClipboard(draft.text).then((copiedOk) => {
      if (copiedOk) {
        setCopyState('copied_paste');
      } else {
        selectDraftTextForManualCopy();
        setCopyState('failed');
      }
    });

    try {
      const file = cardFile ?? (await generateShareCardFile(shareCardInput));
      await navigator.share({
        files: [file],
        text: draft.text,
        title: shareCardInput.categoryPhrase,
      });
      await copyPromise;
    } catch (err: unknown) {
      const isAbort =
        typeof err === 'object' &&
        err !== null &&
        'name' in err &&
        (err as { name?: unknown }).name === 'AbortError';
      if (isAbort) {
        // User cancelled the native share sheet; stay silent.
        return;
      }
      // Fall back to step 1 (open X share_url or first authority profile page + copy status).
      const fallbackUrl =
        draft.platform === 'X'
          ? draft.share_url
          : draft.authority_tags[0]?.profile_url ?? null;
      const fallbackLabel =
        draft.platform === 'X'
          ? 'Open X to post'
          : `Share to ${PLATFORM_LABELS[draft.platform]}`;
      if (fallbackUrl) {
        const opened = openExternalSafely(fallbackUrl);
        if (!opened) {
          setPopupBlockedUrl(fallbackUrl);
          setPopupBlockedLabel(fallbackLabel);
        }
      }
    } finally {
      setIsSharingNative(false);
    }
  };

  const handleCopyPostText = async () => {
    if (!draft) return;
    const ok = await copyTextToClipboard(draft.text);
    if (ok) {
      setCopyState('copied');
      setTimeout(() => setCopyState('idle'), 4000);
    } else {
      selectDraftTextForManualCopy();
      setCopyState('failed');
    }
  };

  const handleDownloadCard = async () => {
    if (!shareCardInput || isDownloadingCard) return;
    setCardError(null);
    setIsDownloadingCard(true);

    try {
      const blob = await generateShareCardBlob(shareCardInput);
      const url = URL.createObjectURL(blob);
      const link = document.createElement('a');
      link.href = url;
      link.download = SHARE_CARD_FILENAME;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
      URL.revokeObjectURL(url);
    } catch (err: unknown) {
      setCardError(
        err instanceof Error
          ? err.message
          : 'Could not download the share card image.'
      );
    } finally {
      setIsDownloadingCard(false);
    }
  };

  const handleChooseAnotherPlatform = () => {
    setDraft(null);
    setPlatform('');
    setConsentPublicSharing(false);
    setErrorMsg(null);
    setPopupBlockedUrl(null);
    setPopupBlockedLabel('');
    setCopyState('idle');
    setCardError(null);
  };

  const isCopiedButton = copyState === 'copied' || copyState === 'copied_paste';
  const isXWithShareUrl = Boolean(
    draft && draft.platform === 'X' && draft.share_url
  );
  const primaryPageTag =
    draft && draft.platform !== 'X' && draft.authority_tags.length > 0
      ? draft.authority_tags[0]
      : null;
  const extraPageTags =
    draft && draft.platform !== 'X' && draft.authority_tags.length > 1
      ? draft.authority_tags.slice(1)
      : [];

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
            <Badge variant="info" size="sm">
              Draft ready — you post it yourself
            </Badge>
          )}
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
          Optional: public awareness post
        </h2>
        <p className="text-xs sm:text-sm text-slate-600 leading-relaxed">
          Optional: post about this on your own social media account. Nigrani AI never posts for you. A social post is not an official complaint. Nigrani AI is independent and not affiliated with any government authority.
        </p>
      </div>

      {/* Explicit public sharing scope */}
      <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-2 text-xs text-slate-700">
        <p className="font-semibold text-slate-900 flex items-center gap-1.5">
          <Lock className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
          <span>What goes into the draft</span>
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
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5 pt-1">
              {PLATFORM_OPTIONS.map((option) => {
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
                I understand this draft is for public sharing on my own social media account{' '}
                <span className="text-rose-500" aria-hidden="true">*</span>
              </span>
              <span className="text-slate-500 block mt-0.5">
                This choice is separate from AI analysis and private complaint preparation. Skipping this section keeps your report private.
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
              ref={draftTextRef}
              aria-label="Social post draft text"
              className="rounded-xl border border-slate-300 bg-white p-4 text-sm text-slate-900 font-sans leading-relaxed whitespace-pre-wrap break-words select-all"
            >
              {draft.text}
            </pre>
          </div>

          {/* Copy / paste status feedback */}
          {copyState === 'copied_paste' && (
            <div
              role="status"
              aria-live="polite"
              className="rounded-lg border border-emerald-200 bg-emerald-50/80 px-3.5 py-2.5 text-xs text-emerald-900 font-medium"
            >
              Text copied — paste it into your post (Ctrl+V or long-press → Paste)
            </div>
          )}
          {copyState === 'failed' && (
            <div
              role="alert"
              aria-live="assertive"
              className="rounded-lg border border-rose-200 bg-rose-50 px-3.5 py-2.5 text-xs text-rose-800 font-medium"
            >
              Copy failed. The text is selected above — press Ctrl+C or long-press to copy it manually.
            </div>
          )}

          {/* Safe generated share card preview & download */}
          {shareCardInput && (
            <div className="rounded-xl border border-slate-200 bg-white p-4 space-y-3">
              <div className="space-y-0.5">
                <h3 className="text-xs font-semibold text-slate-900">
                  Safe awareness image (optional)
                </h3>
                <p className="text-[11px] text-slate-600 leading-snug">
                  Contains only the incident type, broad area, tagged handles, and Nigrani AI attribution — never your photo, contact details, landmark, coordinates, or report reference.
                </p>
              </div>
              <div className="flex flex-col sm:flex-row sm:items-center gap-4">
                <canvas
                  ref={cardCanvasRef}
                  role="img"
                  aria-label={`Safe share card preview: ${shareCardInput.categoryPhrase}, ${shareCardInput.publicLocality}`}
                  className="w-full max-w-[220px] aspect-square rounded-xl border border-slate-200 bg-slate-900 shrink-0"
                />
                <div className="space-y-2">
                  <Button
                    type="button"
                    variant="outline"
                    size="sm"
                    onClick={handleDownloadCard}
                    disabled={isDownloadingCard}
                    isLoading={isDownloadingCard}
                    leftIcon={<Download className="w-3.5 h-3.5" aria-hidden="true" />}
                    className="w-full sm:w-auto text-xs"
                  >
                    Download image
                  </Button>
                  {cardError && (
                    <p role="alert" className="text-xs text-rose-700">
                      {cardError}
                    </p>
                  )}
                </div>
              </div>
            </div>
          )}

          {/* Tagged authorities */}
          {draft.authority_tags.length > 0 && (
            <div className="rounded-xl border border-slate-200 bg-white p-3.5 sm:p-4 space-y-2 text-xs">
              <h3 className="font-semibold text-slate-900 flex items-center gap-1.5">
                <AtSign className="w-3.5 h-3.5 text-slate-600 shrink-0" aria-hidden="true" />
                <span>Tagged authorities</span>
              </h3>
              <ul className="space-y-1.5 text-slate-700">
                {draft.authority_tags.map((tag) => (
                  <li
                    key={`${tag.authority_name}-${tag.profile_url}`}
                    className="flex flex-wrap items-center gap-x-2 gap-y-0.5 break-words"
                  >
                    <span className="font-medium text-slate-900">
                      {tag.authority_name}
                    </span>
                    {tag.handle && (
                      <span className="font-mono text-slate-600">
                        @{tag.handle.replace(/^@/, '')}
                      </span>
                    )}
                  </li>
                ))}
              </ul>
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

          {/* Prominent posting note */}
          <div
            role="note"
            className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 sm:p-4 flex items-start gap-2.5 text-xs text-amber-950"
          >
            <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed font-medium break-words">
              {draft.posting_note}
            </p>
          </div>

          {/* Popup blocked fallback link */}
          {popupBlockedUrl && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/90 p-3 flex items-start gap-2 text-xs text-amber-950">
              <AlertTriangle
                className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <p className="leading-relaxed">
                  Your browser blocked the new tab. Tap the link below to open it directly:
                </p>
                <a
                  href={popupBlockedUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-800 underline hover:text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
                >
                  <span>{popupBlockedLabel}</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}

          {/* Actions */}
          <div className="flex flex-col sm:flex-row sm:flex-wrap sm:items-center gap-3 pt-1">
            {fileShareSupported && (
              <Button
                type="button"
                variant="primary"
                size="md"
                onClick={handleNativeShare}
                disabled={isSharingNative}
                isLoading={isSharingNative}
                leftIcon={<Share2 className="w-4 h-4" aria-hidden="true" />}
                className="w-full sm:w-auto"
              >
                Share…
              </Button>
            )}

            {isXWithShareUrl && (
              <Button
                type="button"
                variant={fileShareSupported ? 'secondary' : 'primary'}
                size="md"
                onClick={handleOpenX}
                leftIcon={<ExternalLink className="w-4 h-4" aria-hidden="true" />}
                className="w-full sm:w-auto"
              >
                Open X to post
              </Button>
            )}

            {primaryPageTag && (
              <Button
                type="button"
                variant={fileShareSupported ? 'secondary' : 'primary'}
                size="md"
                onClick={() =>
                  handleShareToPageWithAutoCopy(
                    primaryPageTag.profile_url,
                    `Share to ${PLATFORM_LABELS[draft.platform]}`
                  )
                }
                leftIcon={<ExternalLink className="w-4 h-4" aria-hidden="true" />}
                className="w-full sm:w-auto"
              >
                Share to {PLATFORM_LABELS[draft.platform]}
              </Button>
            )}

            <Button
              type="button"
              variant={
                fileShareSupported || isXWithShareUrl || primaryPageTag
                  ? 'secondary'
                  : 'primary'
              }
              size="md"
              onClick={handleCopyPostText}
              leftIcon={
                isCopiedButton ? (
                  <Check className="w-4 h-4" aria-hidden="true" />
                ) : (
                  <Copy className="w-4 h-4" aria-hidden="true" />
                )
              }
              className="w-full sm:w-auto"
            >
              {isCopiedButton ? 'Copied post text' : 'Copy post text'}
            </Button>

            {extraPageTags.map((tag) => (
              <a
                key={`link-${tag.authority_name}-${tag.profile_url}`}
                href={tag.profile_url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center justify-center gap-1.5 px-4 py-2.5 text-sm font-medium rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-50 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 w-full sm:w-auto"
              >
                <span>Open {tag.authority_name} page</span>
                <ExternalLink className="w-4 h-4 shrink-0" aria-hidden="true" />
              </a>
            ))}

            <Button
              type="button"
              variant="outline"
              size="md"
              onClick={handleChooseAnotherPlatform}
              leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
              className="w-full sm:w-auto"
            >
              Prepare for another platform
            </Button>

            <span role="status" aria-live="polite" className="sr-only">
              {copyState === 'copied' && 'Post text copied to clipboard.'}
            </span>
          </div>
        </div>
      )}
    </Card>
  );
};
