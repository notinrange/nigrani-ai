import React, { useEffect, useState } from 'react';
import {
  ExternalLink,
  Mail,
  Copy,
  Check,
  Paperclip,
  Info,
  AlertTriangle,
} from 'lucide-react';
import { ComplaintChannelOption } from '../../types/complaint';
import { HandoffResponse } from '../../types/handoff';
import { ApiError, createHandoff } from '../../services/api';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

export const SUBJECT_MIN_CHARS = 1;
export const SUBJECT_MAX_CHARS = 200;
export const BODY_MIN_CHARS = 20;
export const BODY_MAX_CHARS = 5000;

export interface HandoffActionsProps {
  reportId: string;
  accessToken?: string | null;
  selectedOption: ComplaintChannelOption | null;
  subject: string;
  body: string;
  onHandoffCreated: (handoff: HandoffResponse) => void;
  onResultVisibilityChange?: (visible: boolean) => void;
}

export const HandoffActions: React.FC<HandoffActionsProps> = ({
  reportId,
  accessToken,
  selectedOption,
  subject,
  body,
  onHandoffCreated,
  onResultVisibilityChange,
}) => {
  const [userApproved, setUserApproved] = useState(false);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [handoffResult, setHandoffResult] = useState<HandoffResponse | null>(null);
  const [popupBlocked, setPopupBlocked] = useState(false);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');

  const trimmedSubject = subject.trim();
  const trimmedBody = body.trim();
  const isSubjectValid =
    trimmedSubject.length >= SUBJECT_MIN_CHARS &&
    trimmedSubject.length <= SUBJECT_MAX_CHARS;
  const isBodyValid =
    trimmedBody.length >= BODY_MIN_CHARS &&
    trimmedBody.length <= BODY_MAX_CHARS;

  // Require fresh approval whenever the selected destination or edited text changes.
  useEffect(() => {
    setUserApproved(false);
    setErrorMsg(null);
  }, [selectedOption?.contact_id, subject, body]);

  // Clear the previous handoff status panel if the resident switches destination.
  useEffect(() => {
    setHandoffResult(null);
    setPopupBlocked(false);
    setCopyState('idle');
  }, [selectedOption?.contact_id]);

  useEffect(() => {
    onResultVisibilityChange?.(Boolean(handoffResult));
  }, [handoffResult, onResultVisibilityChange]);

  const isEmail = selectedOption?.kind === 'EMAIL';
  const canOpen =
    Boolean(selectedOption) &&
    userApproved &&
    isSubjectValid &&
    isBodyValid &&
    !isSubmitting;

  const buttonLabel = isSubmitting
    ? 'Preparing handoff...'
    : !selectedOption
    ? 'Select a destination to open'
    : isEmail
    ? 'Open Gmail compose'
    : 'Open official portal';

  const handleOpenHandoff = async () => {
    if (!canOpen || !selectedOption) return;

    setErrorMsg(null);
    setPopupBlocked(false);
    setCopyState('idle');
    setIsSubmitting(true);

    try {
      const result = await createHandoff(reportId, accessToken, {
        contact_id: selectedOption.contact_id,
        subject: trimmedSubject,
        body: trimmedBody,
        user_approved: true,
      });

      const targetUrl =
        result.kind === 'EMAIL' ? result.compose_url : result.official_url;
      let blocked = false;

      if (targetUrl) {
        // Passing "noopener" makes window.open return null even on success, which
        // would wrongly report a blocked popup. Open, then sever the opener link.
        const openedWindow = window.open(targetUrl, '_blank');
        if (openedWindow) {
          openedWindow.opener = null;
        } else {
          blocked = true;
        }
      }

      setHandoffResult(result);
      setPopupBlocked(blocked);
      onHandoffCreated(result);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorMsg(err.message);
      } else {
        setErrorMsg(
          err instanceof Error
            ? err.message
            : 'Unable to open this handoff right now. Please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleCopyResultText = async () => {
    if (!handoffResult) return;

    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(handoffResult.copy_text);
        ok = true;
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = handoffResult.copy_text;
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

  const resultTargetUrl = handoffResult
    ? handoffResult.kind === 'EMAIL'
      ? handoffResult.compose_url
      : handoffResult.official_url
    : null;
  const resultIsEmail = handoffResult?.kind === 'EMAIL';

  return (
    <div className="space-y-4 pt-3 border-t border-slate-100">
      {/* Explicit Approval Checkbox */}
      <div
        className={`rounded-lg border-2 p-3.5 sm:p-4 flex items-start gap-3 transition-colors ${
          userApproved
            ? 'border-brand-200 bg-brand-50/20'
            : 'border-slate-200 bg-white'
        }`}
      >
        <input
          id="handoff-approval-checkbox"
          type="checkbox"
          checked={userApproved}
          disabled={isSubmitting}
          onChange={(e) => setUserApproved(e.target.checked)}
          aria-required="true"
          className="mt-0.5 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
        />
        <label
          htmlFor="handoff-approval-checkbox"
          className="text-xs text-slate-700 leading-relaxed cursor-pointer select-none min-w-0"
        >
          <span className="font-semibold text-slate-900 block">
            I approve this complaint text and destination{' '}
            <span className="text-rose-500" aria-hidden="true">*</span>
          </span>
          <span className="text-slate-500 block mt-0.5">
            Opening Gmail or a portal does not send anything automatically. You complete the final step yourself.
          </span>
        </label>
      </div>

      {/* Validation hints when approval is checked or button cannot enable */}
      {!selectedOption && (
        <p className="text-xs text-slate-600 flex items-center gap-1.5">
          <Info className="w-3.5 h-3.5 text-slate-500 shrink-0" aria-hidden="true" />
          <span>Select a destination above before opening.</span>
        </p>
      )}

      {errorMsg && (
        <Alert
          type="error"
          title="Could Not Open Handoff"
          onDismiss={() => setErrorMsg(null)}
          className="text-xs"
        >
          <p>{errorMsg}</p>
        </Alert>
      )}

      {/* Primary Handoff Action */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3">
        <Button
          type="button"
          variant="primary"
          size="md"
          disabled={!canOpen}
          isLoading={isSubmitting}
          onClick={handleOpenHandoff}
          leftIcon={
            isEmail ? (
              <Mail className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ExternalLink className="w-4 h-4" aria-hidden="true" />
            )
          }
          className="w-full sm:w-auto"
        >
          {buttonLabel}
        </Button>

        <span className="sr-only" role="status" aria-live="polite">
          {isSubmitting ? 'Preparing handoff, please wait.' : ''}
        </span>
      </div>

      {/* Truthful Post-Open Guidance */}
      {handoffResult && (
        <div
          role="status"
          aria-live="polite"
          className="rounded-xl border border-sky-200 bg-sky-50/80 p-4 space-y-3 text-xs text-sky-950"
        >
          <div className="flex flex-wrap items-center gap-2">
            <span className="inline-flex items-center gap-1.5 px-2.5 py-1 rounded-full bg-white border border-sky-300 font-semibold text-sky-900">
              {resultIsEmail
                ? 'Compose opened — not sent yet'
                : 'Portal opened — submit it there'}
            </span>
          </div>

          <p className="leading-relaxed break-words">{handoffResult.next_step}</p>

          <div className="rounded-lg border border-sky-200 bg-white/90 p-3 flex items-start gap-2 text-sky-950">
            <Paperclip
              className="w-4 h-4 text-sky-700 shrink-0 mt-0.5"
              aria-hidden="true"
            />
            <p className="leading-relaxed font-medium break-words">
              {handoffResult.attachment_instruction}
            </p>
          </div>

          {popupBlocked && resultTargetUrl && (
            <div className="rounded-lg border border-amber-200 bg-amber-50/90 p-3 flex items-start gap-2 text-amber-950">
              <AlertTriangle
                className="w-4 h-4 text-amber-700 shrink-0 mt-0.5"
                aria-hidden="true"
              />
              <div className="space-y-1 min-w-0">
                <p className="leading-relaxed">
                  Your browser blocked the new tab. Tap the link below to open it directly:
                </p>
                <a
                  href={resultTargetUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="inline-flex items-center gap-1.5 font-semibold text-brand-800 underline hover:text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
                >
                  <span>
                    {resultIsEmail
                      ? 'Open Gmail compose'
                      : 'Open official portal'}
                  </span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            </div>
          )}

          <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-1">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyResultText}
              leftIcon={
                copyState === 'copied' ? (
                  <Check className="w-3.5 h-3.5" aria-hidden="true" />
                ) : (
                  <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                )
              }
              className="w-full sm:w-auto text-xs"
            >
              {copyState === 'copied'
                ? 'Copied complaint text'
                : 'Copy complaint text'}
            </Button>

            {resultIsEmail && handoffResult.fallback_url && (
              <a
                href={handoffResult.fallback_url}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-brand-800 underline hover:text-brand-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
              >
                <Mail className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>Use my default email app instead</span>
              </a>
            )}

            <span
              role="status"
              aria-live="polite"
              className={
                copyState === 'failed' ? 'text-xs text-rose-700' : 'sr-only'
              }
            >
              {copyState === 'copied' && 'Complaint text copied to clipboard.'}
              {copyState === 'failed' &&
                'Copy failed. Select the subject and body above and copy them manually.'}
            </span>
          </div>
        </div>
      )}
    </div>
  );
};
