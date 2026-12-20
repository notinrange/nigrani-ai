import React, { useState } from 'react';
import { FileEdit, AlertTriangle } from 'lucide-react';
import {
  INCIDENT_CATEGORY_LABELS,
  IncidentAnalysisResponse,
  IncidentCategory,
  formatIncidentCategory,
} from '../../types/analysis';
import {
  ComplaintDraftRequest,
  ComplaintDraftResponse,
} from '../../types/complaint';
import { ApiError, createComplaintDraft } from '../../services/api';
import { getAccessToken } from '../../services/auth';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

const SUMMARY_MIN_CHARS = 10;
const SUMMARY_MAX_CHARS = 1000;

const INCIDENT_CATEGORIES = Object.keys(
  INCIDENT_CATEGORY_LABELS
) as IncidentCategory[];

export interface AssessmentReviewFormProps {
  reportId: string | null | undefined;
  reference: string | null | undefined;
  accessToken: string | null | undefined;
  analysis: IncidentAnalysisResponse;
  hasCoordinates: boolean;
  initialValues?: ComplaintDraftRequest | null;
  onDraftCreated: (
    draft: ComplaintDraftResponse,
    reviewValues: ComplaintDraftRequest
  ) => void;
  className?: string;
}

export const AssessmentReviewForm: React.FC<AssessmentReviewFormProps> = ({
  reportId,
  reference,
  accessToken,
  analysis,
  hasCoordinates,
  initialValues = null,
  onDraftCreated,
  className = '',
}) => {
  const [category, setCategory] = useState<IncidentCategory>(
    () => initialValues?.reviewed_category ?? analysis.result.incident_category
  );
  const [summary, setSummary] = useState<string>(
    () => initialValues?.reviewed_summary ?? analysis.result.factual_summary
  );
  // Always start unconfirmed: after "Edit review" the resident must confirm again.
  const [humanConfirmed, setHumanConfirmed] = useState<boolean>(false);
  const [includeCoordinates, setIncludeCoordinates] = useState<boolean>(
    () => (hasCoordinates ? initialValues?.include_coordinates ?? false : false)
  );
  const [summaryError, setSummaryError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const trimmedSummaryLength = summary.trim().length;

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting || !humanConfirmed) return;

    setSummaryError(null);
    setSubmitError(null);

    const trimmedSummary = summary.trim();
    if (trimmedSummary.length < SUMMARY_MIN_CHARS) {
      setSummaryError(
        `Summary is too short (${trimmedSummary.length}/${SUMMARY_MIN_CHARS} characters minimum).`
      );
      return;
    }
    if (trimmedSummary.length > SUMMARY_MAX_CHARS) {
      setSummaryError(
        `Summary exceeds the ${SUMMARY_MAX_CHARS} character limit (${trimmedSummary.length}/${SUMMARY_MAX_CHARS}).`
      );
      return;
    }

    if (!reportId || !reportId.trim()) {
      setSubmitError(
        'Report ID is unavailable. Please look up the report again before preparing a complaint draft.'
      );
      return;
    }

    if ((!accessToken || !accessToken.trim()) && !getAccessToken()) {
      setSubmitError(
        'A report access token or Google sign-in is required to prepare this complaint draft.'
      );
      return;
    }

    const requestBody: ComplaintDraftRequest = {
      reviewed_category: category,
      reviewed_summary: trimmedSummary,
      human_confirmed: true,
      ...(hasCoordinates ? { include_coordinates: includeCoordinates } : {}),
    };

    setIsSubmitting(true);

    try {
      const response = await createComplaintDraft(
        reportId,
        accessToken,
        requestBody
      );
      onDraftCreated(response, requestBody);
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setSubmitError(err.message);
      } else {
        setSubmitError(
          err instanceof Error
            ? err.message
            : 'Unable to prepare the complaint draft. Please try again.'
        );
      }
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <Card className={`p-5 sm:p-6 space-y-5 ${className}`}>
      <div className="space-y-1.5 pb-4 border-b border-line">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <FileEdit className="w-4 h-4 text-ink-2" aria-hidden="true" />
          <Badge variant="accent" size="sm">Resident Review</Badge>
        </div>
        <h2 className="font-display font-bold text-xl sm:text-2xl text-ink tracking-tight">
          Review Assessment &amp; Prepare Draft
        </h2>
        <p className="text-xs sm:text-sm text-ink-2 max-w-[60ch]">
          Edit the category and factual summary to match what you observed. Your reviewed values—not the AI output—will be used to prepare the complaint draft.
          {reference && (
            <span className="block font-mono text-xs text-ink-muted mt-0.5 break-all tabular-nums">
              Ref: {reference}
            </span>
          )}
        </p>
      </div>

      {submitError && (
        <Alert
          type="error"
          title="Could Not Prepare Complaint Draft"
          onDismiss={() => setSubmitError(null)}
          className="text-xs sm:text-sm"
        >
          <p>{submitError}</p>
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate aria-busy={isSubmitting} className="space-y-5">
        <span className="sr-only" role="status" aria-live="polite">
          {isSubmitting ? 'Preparing complaint draft, please wait.' : ''}
        </span>

        <div className="min-w-0">
          <label
            htmlFor="reviewed-category"
            className="block text-sm font-semibold text-ink mb-1.5"
          >
            Reviewed Incident Category <span className="text-danger" aria-hidden="true">*</span>
          </label>
          <select
            id="reviewed-category"
            value={category}
            disabled={isSubmitting}
            onChange={(e) => setCategory(e.target.value as IncidentCategory)}
            aria-required="true"
            className="w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border border-line-strong bg-surface text-ink disabled:bg-paper-sunken disabled:cursor-not-allowed"
          >
            {INCIDENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {formatIncidentCategory(cat)}
              </option>
            ))}
          </select>
          <p className="text-xs text-ink-muted mt-1.5">
            Prefilled from the AI assessment. Change it if another category better describes what you observed.
          </p>
        </div>

        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
            <label
              htmlFor="reviewed-summary"
              className="block text-sm font-semibold text-ink"
            >
              Reviewed Factual Summary <span className="text-danger" aria-hidden="true">*</span>
            </label>
            <span
              className={`text-xs font-mono tabular-nums ${
                summary.length > SUMMARY_MAX_CHARS
                  ? 'text-danger font-semibold'
                  : trimmedSummaryLength < SUMMARY_MIN_CHARS
                  ? 'text-ink-muted'
                  : 'text-ink-muted'
              }`}
            >
              {summary.length}/{SUMMARY_MAX_CHARS} chars
            </span>
          </div>

          <textarea
            id="reviewed-summary"
            rows={4}
            value={summary}
            disabled={isSubmitting}
            onChange={(e) => {
              setSummary(e.target.value);
              if (summaryError) setSummaryError(null);
            }}
            aria-required="true"
            aria-invalid={Boolean(summaryError) || undefined}
            aria-describedby={summaryError ? 'reviewed-summary-error' : 'reviewed-summary-help'}
            className={`w-full px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink transition-colors disabled:bg-paper-sunken disabled:cursor-not-allowed ${
              summaryError
                ? 'border-danger bg-danger-soft/40'
                : 'border-line-strong'
            }`}
          />

          {summaryError ? (
            <p
              id="reviewed-summary-error"
              role="alert"
              className="text-xs text-danger mt-1.5 font-medium flex items-start gap-1.5"
            >
              <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{summaryError}</span>
            </p>
          ) : (
            <p id="reviewed-summary-help" className="text-xs text-ink-muted mt-1.5">
              Keep this factual and focused on visible evidence ({SUMMARY_MIN_CHARS}–{SUMMARY_MAX_CHARS} characters).
            </p>
          )}
        </div>

        {hasCoordinates && (
          <div className="rounded-lg border border-line bg-paper-sunken p-4 flex items-start gap-3">
            <input
              id="include-coordinates-checkbox"
              type="checkbox"
              checked={includeCoordinates}
              disabled={isSubmitting}
              onChange={(e) => setIncludeCoordinates(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-line-strong accent-ink shrink-0"
            />
            <label
              htmlFor="include-coordinates-checkbox"
              className="text-sm text-ink-2 leading-relaxed cursor-pointer min-w-0"
            >
              <span className="font-semibold text-ink block">
                Include map coordinates in the complaint
              </span>
              <span className="text-xs text-ink-muted block mt-0.5">
                Off by default. When checked, the stored latitude and longitude are added to this private complaint draft.
              </span>
            </label>
          </div>
        )}

        <div
          className={`rounded-xl border p-4 flex items-start gap-3 transition-colors ${
            humanConfirmed
              ? 'border-accent bg-accent-soft'
              : 'border-line-strong bg-surface'
          }`}
        >
          <input
            id="human-confirmed-checkbox"
            type="checkbox"
            checked={humanConfirmed}
            disabled={isSubmitting}
            onChange={(e) => setHumanConfirmed(e.target.checked)}
            aria-required="true"
            className="mt-1 h-4 w-4 rounded border-line-strong accent-ink shrink-0"
          />
          <label
            htmlFor="human-confirmed-checkbox"
            className="text-sm text-ink-2 leading-relaxed cursor-pointer select-none min-w-0"
          >
            <span className="font-semibold text-ink block">
              I have reviewed this assessment and it reflects what I saw{' '}
              <span className="text-danger" aria-hidden="true">*</span>
            </span>
            <span className="text-xs text-ink-muted block mt-0.5">
              Preparing a draft does not send or submit a complaint to any authority.
            </span>
          </label>
        </div>

        <div className="pt-1 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <Button
            type="submit"
            variant="primary"
            size="md"
            disabled={!humanConfirmed || isSubmitting}
            isLoading={isSubmitting}
            className="w-full sm:w-auto"
          >
            {isSubmitting ? 'Preparing complaint draft...' : 'Prepare complaint draft'}
          </Button>
          <span className="text-xs text-ink-muted">
            Creates a preview draft only · Nothing is sent automatically
          </span>
        </div>
      </form>
    </Card>
  );
};
