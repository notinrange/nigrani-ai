import React, { useEffect, useState } from 'react';
import {
  FileText,
  Copy,
  Check,
  AlertTriangle,
  Info,
  Paperclip,
  ArrowLeft,
  ShieldAlert,
  UserCheck,
  UserX,
} from 'lucide-react';
import { formatIncidentCategory } from '../../types/analysis';
import { ComplaintDraftResponse } from '../../types/complaint';
import { HandoffResponse } from '../../types/handoff';
import { getAccessToken } from '../../services/auth';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import {
  BODY_MAX_CHARS,
  BODY_MIN_CHARS,
  HandoffActions,
  SUBJECT_MAX_CHARS,
  SUBJECT_MIN_CHARS,
} from './HandoffActions';

export interface ComplaintPreviewProps {
  draftResponse: ComplaintDraftResponse;
  onEditReview: () => void;
  reportId?: string | null;
  accessToken?: string | null;
  onHandoffCreated?: (handoff: HandoffResponse) => void;
  className?: string;
}

function getInitialSelectedContactId(
  draftResponse: ComplaintDraftResponse
): string {
  if (draftResponse.route.status !== 'SUGGESTED') {
    return '';
  }
  const byRoute = draftResponse.route.recommended_contact_id
    ? draftResponse.channels.find(
        (c) => c.contact_id === draftResponse.route.recommended_contact_id
      )
    : undefined;
  if (byRoute) {
    return byRoute.contact_id;
  }
  const byFlag = draftResponse.channels.find((c) => c.recommended);
  return byFlag ? byFlag.contact_id : '';
}

export const ComplaintPreview: React.FC<ComplaintPreviewProps> = ({
  draftResponse,
  onEditReview,
  reportId = null,
  accessToken = null,
  onHandoffCreated,
  className = '',
}) => {
  const [selectedContactId, setSelectedContactId] = useState<string>(() =>
    getInitialSelectedContactId(draftResponse)
  );
  const [subject, setSubject] = useState<string>(draftResponse.draft.subject);
  const [body, setBody] = useState<string>(draftResponse.draft.body);
  const [copyState, setCopyState] = useState<'idle' | 'copied' | 'failed'>('idle');
  const [hasHandoffResult, setHasHandoffResult] = useState(false);
  const copied = copyState === 'copied';

  useEffect(() => {
    setSelectedContactId(getInitialSelectedContactId(draftResponse));
    setSubject(draftResponse.draft.subject);
    setBody(draftResponse.draft.body);
    setCopyState('idle');
    setHasHandoffResult(false);
  }, [draftResponse]);

  const handleCopyComplaintText = async () => {
    const textToCopy = `${subject}\n\n${body}`;

    let ok = false;
    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(textToCopy);
        ok = true;
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = textToCopy;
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

  const needsManualReview =
    draftResponse.route.status === 'NEEDS_MANUAL_REVIEW';
  const hasChannels = draftResponse.channels.length > 0;
  const selectedOption = selectedContactId
    ? draftResponse.channels.find((c) => c.contact_id === selectedContactId) ?? null
    : null;
  const hasAuth = Boolean((accessToken && accessToken.trim()) || getAccessToken());
  const canRenderHandoff = Boolean(
    hasChannels &&
      reportId &&
      reportId.trim() &&
      hasAuth &&
      onHandoffCreated
  );

  const trimmedSubjectLength = subject.trim().length;
  const trimmedBodyLength = body.trim().length;
  const subjectError =
    trimmedSubjectLength < SUBJECT_MIN_CHARS
      ? 'Subject is required (1 to 200 characters).'
      : trimmedSubjectLength > SUBJECT_MAX_CHARS
      ? `Subject exceeds ${SUBJECT_MAX_CHARS} characters (${trimmedSubjectLength}/${SUBJECT_MAX_CHARS}).`
      : null;
  const bodyError =
    trimmedBodyLength < BODY_MIN_CHARS
      ? `Body is too short (${trimmedBodyLength}/${BODY_MIN_CHARS} characters minimum).`
      : trimmedBodyLength > BODY_MAX_CHARS
      ? `Body exceeds ${BODY_MAX_CHARS} characters (${trimmedBodyLength}/${BODY_MAX_CHARS}).`
      : null;

  return (
    <Card className={`p-5 sm:p-6 space-y-5 ${className}`}>
      <div className="pb-4 border-b border-line space-y-1.5">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <FileText className="w-4 h-4 text-ink-2" aria-hidden="true" />
          <Badge variant="neutral" size="sm">Draft Preview</Badge>
          <Badge variant="accent" size="sm">
            {formatIncidentCategory(draftResponse.reviewed_category)}
          </Badge>
        </div>
        <h2 className="font-display font-bold text-xl sm:text-2xl text-ink tracking-tight">
          Complaint Draft Preview
        </h2>
        <p className="text-xs sm:text-sm text-ink-2 max-w-[60ch]">
          Review and edit the draft text below. Your edits are kept on this page only and are not saved.
          <span className="block font-mono text-xs text-ink-muted mt-0.5 break-all tabular-nums">
            Ref: {draftResponse.reference}
          </span>
        </p>
      </div>

      <div
        role="note"
        className="rounded-xl border border-warning/35 bg-warning-soft p-4 flex items-start gap-2.5 text-xs sm:text-sm text-ink"
      >
        <ShieldAlert className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed font-medium break-words">
          {draftResponse.disclaimer}
        </p>
      </div>

      <div className="rounded-xl border border-line bg-paper-sunken p-4 space-y-2.5 text-sm">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-xs font-medium text-ink-muted uppercase tracking-[0.06em]">
            Routing Information
          </span>
          <Badge variant={needsManualReview ? 'warning' : 'info'} size="sm">
            {needsManualReview ? 'Manual choice needed' : 'Suggestion only'}
          </Badge>
        </div>

        <p className="text-ink-2 text-xs sm:text-sm leading-relaxed break-words">
          {draftResponse.route.reason}
        </p>

        {needsManualReview && (
          <div className="rounded-lg border border-line bg-surface p-3 flex items-start gap-2 text-ink-2 text-xs sm:text-sm">
            <Info className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              No destination is suggested for this report. Please review any available options below and choose the destination yourself.
            </p>
          </div>
        )}
      </div>

      {hasChannels ? (
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-semibold text-ink">
            Choose a destination
          </legend>
          <p className="text-xs text-ink-muted">
            Select where you intend to file this complaint. Listing a destination does not imply government affiliation or endorsement.
          </p>
          <div className="space-y-2 pt-1">
            {draftResponse.channels.map((option) => {
              const inputId = `destination-${option.contact_id}`;
              const isSelected = selectedContactId === option.contact_id;
              return (
                <label
                  key={option.contact_id}
                  htmlFor={inputId}
                  className={`flex items-start gap-3 p-3.5 rounded-xl border transition-colors cursor-pointer ${
                    isSelected
                      ? 'border-accent bg-accent-soft'
                      : 'border-line bg-surface hover-surface'
                  }`}
                >
                  <input
                    id={inputId}
                    type="radio"
                    name="complaint-destination"
                    value={option.contact_id}
                    checked={isSelected}
                    onChange={() => setSelectedContactId(option.contact_id)}
                    className="mt-1 h-4 w-4 accent-ink shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1 text-sm">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">
                        {option.label}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {option.kind === 'EMAIL' ? 'Email' : 'Portal'}
                      </Badge>
                      {option.recommended && !needsManualReview && (
                        <Badge variant="info" size="sm">Suggested</Badge>
                      )}
                    </div>
                    <p className="font-mono text-xs text-ink-muted break-all">
                      {option.destination}
                    </p>
                  </div>
                </label>
              );
            })}
          </div>
        </fieldset>
      ) : (
        <div
          role="status"
          className="rounded-xl border border-line bg-paper-sunken p-4 text-sm text-ink-2 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" aria-hidden="true" />
          <p>No verified destinations are configured yet.</p>
        </div>
      )}

      <div className="space-y-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="complaint-subject"
              className="block text-sm font-semibold text-ink"
            >
              Complaint Subject
            </label>
            <span
              className={`text-xs font-mono tabular-nums ${
                trimmedSubjectLength > SUBJECT_MAX_CHARS
                  ? 'text-danger font-semibold'
                  : 'text-ink-muted'
              }`}
            >
              {trimmedSubjectLength}/{SUBJECT_MAX_CHARS} chars
            </span>
          </div>
          <input
            id="complaint-subject"
            type="text"
            value={subject}
            onChange={(e) => setSubject(e.target.value)}
            aria-invalid={Boolean(subjectError) || undefined}
            aria-describedby={subjectError ? 'complaint-subject-error' : undefined}
            className={`w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink ${
              subjectError
                ? 'border-danger bg-danger-soft/40'
                : 'border-line-strong'
            }`}
          />
          {subjectError && (
            <p
              id="complaint-subject-error"
              role="alert"
              className="text-xs text-danger mt-1.5 font-medium"
            >
              {subjectError}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="complaint-body"
              className="block text-sm font-semibold text-ink"
            >
              Complaint Body
            </label>
            <span
              className={`text-xs font-mono tabular-nums ${
                trimmedBodyLength > BODY_MAX_CHARS
                  ? 'text-danger font-semibold'
                  : 'text-ink-muted'
              }`}
            >
              {trimmedBodyLength}/{BODY_MAX_CHARS} chars
            </span>
          </div>
          <textarea
            id="complaint-body"
            rows={10}
            value={body}
            onChange={(e) => setBody(e.target.value)}
            aria-invalid={Boolean(bodyError) || undefined}
            aria-describedby={bodyError ? 'complaint-body-error' : undefined}
            className={`w-full px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink font-sans leading-relaxed ${
              bodyError
                ? 'border-danger bg-danger-soft/40'
                : 'border-line-strong'
            }`}
          />
          {bodyError && (
            <p
              id="complaint-body-error"
              role="alert"
              className="text-xs text-danger mt-1.5 font-medium"
            >
              {bodyError}
            </p>
          )}
        </div>
      </div>

      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-line bg-paper-sunken px-3.5 py-2.5 text-xs sm:text-sm text-ink-2">
        {draftResponse.contact_included ? (
          <UserCheck className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
        ) : (
          <UserX className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
        )}
        <span>
          {draftResponse.contact_included
            ? 'Your contact details are included'
            : 'Your contact details are not included'}
        </span>
      </div>

      <div
        role="note"
        className="rounded-xl border border-info/30 bg-info-soft p-4 flex items-start gap-2.5 text-xs sm:text-sm text-ink"
      >
        <Paperclip className="w-4 h-4 text-info shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed font-medium break-words">
          {draftResponse.attachment_instruction}
        </p>
      </div>

      {canRenderHandoff && reportId && onHandoffCreated && (
        <HandoffActions
          reportId={reportId}
          accessToken={accessToken}
          selectedOption={selectedOption}
          subject={subject}
          body={body}
          onHandoffCreated={onHandoffCreated}
          onResultVisibilityChange={setHasHandoffResult}
        />
      )}

      <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-3 border-t border-line">
        {!hasHandoffResult && (
          <Button
            type="button"
            variant={canRenderHandoff ? 'secondary' : 'primary'}
            size="md"
            onClick={handleCopyComplaintText}
            leftIcon={
              copied
                ? <Check className="w-4 h-4" aria-hidden="true" />
                : <Copy className="w-4 h-4" aria-hidden="true" />
            }
            className="w-full sm:w-auto"
          >
            {copied ? 'Copied complaint text' : 'Copy complaint text'}
          </Button>
        )}

        <Button
          type="button"
          variant="secondary"
          size="md"
          onClick={onEditReview}
          leftIcon={<ArrowLeft className="w-4 h-4" aria-hidden="true" />}
          className="w-full sm:w-auto"
        >
          Edit review
        </Button>

        {!hasHandoffResult && (
          <span
            role="status"
            aria-live="polite"
            className={copyState === 'failed' ? 'text-xs text-danger' : 'sr-only'}
          >
            {copyState === 'copied' && 'Complaint text copied to clipboard.'}
            {copyState === 'failed' &&
              'Copy failed. Select the subject and body above and copy them manually.'}
          </span>
        )}
      </div>
    </Card>
  );
};
