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
    // Never claim a copy that did not happen.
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
    <Card className={`p-4 sm:p-6 border-slate-200/90 bg-white space-y-5 ${className}`}>
      {/* Header */}
      <div className="pb-4 border-b border-slate-100 space-y-1">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="p-1 rounded bg-brand-50 text-brand-700 inline-flex">
            <FileText className="w-4 h-4" aria-hidden="true" />
          </span>
          <Badge variant="neutral" size="sm">Draft Preview</Badge>
          <Badge variant="brand" size="sm">
            {formatIncidentCategory(draftResponse.reviewed_category)}
          </Badge>
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
          Complaint Draft Preview
        </h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Review and edit the draft text below. Your edits are kept on this page only and are not saved.
          <span className="block font-mono text-[11px] text-slate-400 mt-0.5 break-all">
            Ref: {draftResponse.reference}
          </span>
        </p>
      </div>

      {/* Prominent Disclaimer */}
      <div
        role="note"
        className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 sm:p-4 flex items-start gap-2.5 text-xs text-amber-950"
      >
        <ShieldAlert className="w-4 h-4 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed font-medium break-words">
          {draftResponse.disclaimer}
        </p>
      </div>

      {/* Routing Suggestion / Manual Review Notice */}
      <div className="rounded-xl border border-slate-200 bg-slate-50/70 p-4 space-y-2.5 text-xs">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <span className="text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider">
            Routing Information
          </span>
          <Badge variant={needsManualReview ? 'warning' : 'info'} size="sm">
            {needsManualReview ? 'Manual choice needed' : 'Suggestion only'}
          </Badge>
        </div>

        <p className="text-slate-700 leading-relaxed break-words">
          {draftResponse.route.reason}
        </p>

        {needsManualReview && (
          <div className="rounded-lg border border-slate-200 bg-white p-3 flex items-start gap-2 text-slate-700">
            <Info className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
            <p className="leading-relaxed">
              No destination is suggested for this report. Please review any available options below and choose the destination yourself.
            </p>
          </div>
        )}
      </div>

      {/* Destination Selector */}
      {hasChannels ? (
        <fieldset className="space-y-2.5">
          <legend className="text-sm font-semibold text-slate-800">
            Choose a destination
          </legend>
          <p className="text-xs text-slate-500">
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
                      ? 'border-brand-400 bg-brand-50/30'
                      : 'border-slate-200 bg-white hover:bg-slate-50'
                  }`}
                >
                  <input
                    id={inputId}
                    type="radio"
                    name="complaint-destination"
                    value={option.contact_id}
                    checked={isSelected}
                    onChange={() => setSelectedContactId(option.contact_id)}
                    className="mt-0.5 h-4 w-4 text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
                  />
                  <div className="min-w-0 flex-1 space-y-1 text-xs">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-slate-900">
                        {option.label}
                      </span>
                      <Badge variant="neutral" size="sm">
                        {option.kind === 'EMAIL' ? 'Email' : 'Portal'}
                      </Badge>
                      {option.recommended && !needsManualReview && (
                        <Badge variant="info" size="sm">Suggested</Badge>
                      )}
                    </div>
                    <p className="font-mono text-[11px] text-slate-600 break-all">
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
          className="rounded-xl border border-slate-200 bg-slate-50 p-4 text-xs text-slate-700 flex items-start gap-2.5"
        >
          <AlertTriangle className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
          <p>No verified destinations are configured yet.</p>
        </div>
      )}

      {/* Editable Subject & Body */}
      <div className="space-y-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
            <label
              htmlFor="complaint-subject"
              className="block text-sm font-semibold text-slate-800"
            >
              Complaint Subject
            </label>
            <span
              className={`text-xs font-mono ${
                trimmedSubjectLength > SUBJECT_MAX_CHARS
                  ? 'text-rose-600 font-bold'
                  : trimmedSubjectLength < SUBJECT_MIN_CHARS
                  ? 'text-slate-400'
                  : 'text-slate-500'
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
            className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-white focus:ring-1 ${
              subjectError
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500'
                : 'border-slate-300 focus:border-brand-500 focus:ring-brand-500'
            }`}
          />
          {subjectError && (
            <p
              id="complaint-subject-error"
              role="alert"
              className="text-xs text-rose-600 mt-1 font-medium"
            >
              {subjectError}
            </p>
          )}
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
            <label
              htmlFor="complaint-body"
              className="block text-sm font-semibold text-slate-800"
            >
              Complaint Body
            </label>
            <span
              className={`text-xs font-mono ${
                trimmedBodyLength > BODY_MAX_CHARS
                  ? 'text-rose-600 font-bold'
                  : trimmedBodyLength < BODY_MIN_CHARS
                  ? 'text-slate-400'
                  : 'text-slate-500'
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
            className={`w-full px-3.5 py-2.5 text-sm rounded-lg border bg-white focus:ring-1 font-sans leading-relaxed ${
              bodyError
                ? 'border-rose-300 focus:border-rose-500 focus:ring-rose-500'
                : 'border-slate-300 focus:border-brand-500 focus:ring-brand-500'
            }`}
          />
          {bodyError && (
            <p
              id="complaint-body-error"
              role="alert"
              className="text-xs text-rose-600 mt-1 font-medium"
            >
              {bodyError}
            </p>
          )}
        </div>
      </div>

      {/* Contact Details Status */}
      <div className="flex flex-wrap items-center gap-2 rounded-lg border border-slate-200 bg-slate-50 px-3.5 py-2.5 text-xs text-slate-700">
        {draftResponse.contact_included ? (
          <UserCheck className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
        ) : (
          <UserX className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
        )}
        <span>
          {draftResponse.contact_included
            ? 'Your contact details are included'
            : 'Your contact details are not included'}
        </span>
      </div>

      {/* Prominent Attachment Instruction */}
      <div
        role="note"
        className="rounded-xl border border-sky-200 bg-sky-50/80 p-3.5 sm:p-4 flex items-start gap-2.5 text-xs text-sky-950"
      >
        <Paperclip className="w-4 h-4 text-sky-700 shrink-0 mt-0.5" aria-hidden="true" />
        <p className="leading-relaxed font-medium break-words">
          {draftResponse.attachment_instruction}
        </p>
      </div>

      {/* Manual Handoff Approval & Open Action (FE-3) */}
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

      {/* Actions: Copy complaint text (hidden once HandoffActions displays its copy button) & Edit review */}
      <div className="flex flex-col sm:flex-row sm:items-center gap-3 pt-2 border-t border-slate-100">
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
          variant="outline"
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
            className={copyState === 'failed' ? 'text-xs text-rose-700' : 'sr-only'}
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
