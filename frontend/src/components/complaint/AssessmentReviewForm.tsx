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
    <Card className={`p-4 sm:p-6 border-slate-200/90 bg-white space-y-5 ${className}`}>
      <div className="space-y-1 pb-4 border-b border-slate-100">
        <div className="flex flex-wrap items-center gap-2 mb-1">
          <span className="p-1 rounded bg-brand-50 text-brand-700 inline-flex">
            <FileEdit className="w-4 h-4" aria-hidden="true" />
          </span>
          <Badge variant="brand" size="sm">Resident Review</Badge>
        </div>
        <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
          Review Assessment &amp; Prepare Draft
        </h2>
        <p className="text-xs sm:text-sm text-slate-600">
          Edit the category and factual summary to match what you observed. Your reviewed values—not the AI output—will be used to prepare the complaint draft.
          {reference && (
            <span className="block font-mono text-[11px] text-slate-400 mt-0.5 break-all">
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
          className="text-xs"
        >
          <p>{submitError}</p>
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate aria-busy={isSubmitting} className="space-y-5">
        <span className="sr-only" role="status" aria-live="polite">
          {isSubmitting ? 'Preparing complaint draft, please wait.' : ''}
        </span>

        {/* Category Select */}
        <div className="min-w-0">
          <label
            htmlFor="reviewed-category"
            className="block text-sm font-semibold text-slate-800 mb-1.5"
          >
            Reviewed Incident Category <span className="text-rose-500" aria-hidden="true">*</span>
          </label>
          <select
            id="reviewed-category"
            value={category}
            disabled={isSubmitting}
            onChange={(e) => setCategory(e.target.value as IncidentCategory)}
            aria-required="true"
            className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 bg-white focus:border-brand-500 focus:ring-1 focus:ring-brand-500 disabled:bg-slate-100 disabled:cursor-not-allowed"
          >
            {INCIDENT_CATEGORIES.map((cat) => (
              <option key={cat} value={cat}>
                {formatIncidentCategory(cat)}
              </option>
            ))}
          </select>
          <p className="text-xs text-slate-500 mt-1">
            Prefilled from the AI assessment. Change it if another category better describes what you observed.
          </p>
        </div>

        {/* Summary Textarea */}
        <div className="min-w-0">
          <div className="flex flex-wrap items-center justify-between gap-1 mb-1.5">
            <label
              htmlFor="reviewed-summary"
              className="block text-sm font-semibold text-slate-800"
            >
              Reviewed Factual Summary <span className="text-rose-500" aria-hidden="true">*</span>
            </label>
            <span
              className={`text-xs font-mono ${
                summary.length > SUMMARY_MAX_CHARS
                  ? 'text-rose-600 font-bold'
                  : trimmedSummaryLength < SUMMARY_MIN_CHARS
                  ? 'text-slate-400'
                  : 'text-slate-500'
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
            className={`w-full px-3.5 py-2.5 text-sm rounded-lg border transition-colors disabled:bg-slate-100 disabled:cursor-not-allowed ${
              summaryError
                ? 'border-rose-300 focus:border-rose-500 bg-rose-50/20'
                : 'border-slate-300 focus:border-brand-500 focus:ring-1 focus:ring-brand-500'
            }`}
          />

          {summaryError ? (
            <p
              id="reviewed-summary-error"
              role="alert"
              className="text-xs text-rose-600 mt-1 font-medium flex items-start gap-1.5"
            >
              <AlertTriangle className="w-3.5 h-3.5 shrink-0 mt-0.5" aria-hidden="true" />
              <span>{summaryError}</span>
            </p>
          ) : (
            <p id="reviewed-summary-help" className="text-xs text-slate-500 mt-1">
              Keep this factual and focused on visible evidence ({SUMMARY_MIN_CHARS}–{SUMMARY_MAX_CHARS} characters).
            </p>
          )}
        </div>

        {/* Optional Coordinates Checkbox (only when report has stored coordinates) */}
        {hasCoordinates && (
          <div className="rounded-lg border border-slate-200 bg-slate-50/70 p-3.5 flex items-start gap-3">
            <input
              id="include-coordinates-checkbox"
              type="checkbox"
              checked={includeCoordinates}
              disabled={isSubmitting}
              onChange={(e) => setIncludeCoordinates(e.target.checked)}
              className="mt-0.5 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
            />
            <label
              htmlFor="include-coordinates-checkbox"
              className="text-xs text-slate-700 leading-relaxed cursor-pointer min-w-0"
            >
              <span className="font-semibold text-slate-900 block">
                Include map coordinates in the complaint
              </span>
              <span className="text-slate-500 block mt-0.5">
                Off by default. When checked, the stored latitude and longitude are added to this private complaint draft.
              </span>
            </label>
          </div>
        )}

        {/* Mandatory Human Confirmation Checkbox */}
        <div
          className={`rounded-lg border-2 p-3.5 sm:p-4 flex items-start gap-3 transition-colors ${
            humanConfirmed
              ? 'border-brand-200 bg-brand-50/20'
              : 'border-slate-200 bg-white'
          }`}
        >
          <input
            id="human-confirmed-checkbox"
            type="checkbox"
            checked={humanConfirmed}
            disabled={isSubmitting}
            onChange={(e) => setHumanConfirmed(e.target.checked)}
            aria-required="true"
            className="mt-0.5 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
          />
          <label
            htmlFor="human-confirmed-checkbox"
            className="text-xs text-slate-700 leading-relaxed cursor-pointer select-none min-w-0"
          >
            <span className="font-semibold text-slate-900 block">
              I have reviewed this assessment and it reflects what I saw{' '}
              <span className="text-rose-500" aria-hidden="true">*</span>
            </span>
            <span className="text-slate-500 block mt-0.5">
              Preparing a draft does not send or submit a complaint to any authority.
            </span>
          </label>
        </div>

        {/* Prepare Draft Button */}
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
          <span className="text-[11px] text-slate-500">
            Creates a preview draft only · Nothing is sent automatically
          </span>
        </div>
      </form>
    </Card>
  );
};
