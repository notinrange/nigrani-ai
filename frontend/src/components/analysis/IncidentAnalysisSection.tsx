import React, { useState } from 'react';
import {
  Sparkles,
  Eye,
  AlertTriangle,
  CheckCircle2,
  HelpCircle,
  RefreshCw,
  Layers,
  FileCheck2,
  ShieldAlert,
  Clock,
} from 'lucide-react';
import {
  IncidentAnalysisResponse,
  formatIncidentCategory,
  formatConfidenceLevel,
  getConfidenceBadgeVariant,
} from '../../types/analysis';
import { analyzeReport, ApiError } from '../../services/api';
import { getAccessToken } from '../../services/auth';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

export type AnalysisUIState =
  | 'idle'
  | 'loading'
  | 'success'
  | 'failed'
  | 'unauthorized'
  | 'consent_required'
  | 'unavailable';

export interface IncidentAnalysisSectionProps {
  reportId: string | null | undefined;
  reference: string | null | undefined;
  accessToken: string | null | undefined;
  hasAiConsent?: boolean;
  initialAnalysis?: IncidentAnalysisResponse | null;
  onAnalysisComplete?: (analysis: IncidentAnalysisResponse) => void;
  className?: string;
}

export const IncidentAnalysisSection: React.FC<IncidentAnalysisSectionProps> = ({
  reportId,
  reference,
  accessToken,
  hasAiConsent = true,
  initialAnalysis = null,
  onAnalysisComplete,
  className = '',
}) => {
  const [analysis, setAnalysis] = useState<IncidentAnalysisResponse | null>(initialAnalysis);
  const [uiState, setUiState] = useState<AnalysisUIState>(initialAnalysis ? 'success' : 'idle');
  const [errorMessage, setErrorMessage] = useState<string | null>(null);
  const [errorCode, setErrorCode] = useState<string | null>(null);
  const [isRetryable, setIsRetryable] = useState<boolean>(true);

  // Sync if initialAnalysis changes from parent
  React.useEffect(() => {
    if (initialAnalysis && !analysis) {
      setAnalysis(initialAnalysis);
      setUiState('success');
    }
  }, [initialAnalysis]);

  const handleStartAnalysis = async () => {
    // Prevent duplicate clicks
    if (uiState === 'loading') return;

    // Clear previous error
    setErrorMessage(null);
    setErrorCode(null);

    // 1. Consent check guard: If consent is missing, do not call the API
    if (hasAiConsent === false) {
      setUiState('consent_required');
      setErrorMessage(
        'AI processing consent is required for this report. Analysis cannot proceed without resident consent.'
      );
      setIsRetryable(false);
      return;
    }

    // 2. Report ID validation
    if (!reportId || !reportId.trim()) {
      setUiState('unavailable');
      setErrorMessage('Report ID is unavailable. Please verify the report reference and try again.');
      setIsRetryable(false);
      return;
    }

    // 3. Access token OR Google sign-in validation: Do not weaken authentication
    if ((!accessToken || !accessToken.trim()) && !getAccessToken()) {
      setUiState('unauthorized');
      setErrorMessage(
        'A valid report access token or Google sign-in is required to analyze this report.'
      );
      setIsRetryable(false);
      return;
    }

    // Transition to loading state
    setUiState('loading');

    try {
      const response = await analyzeReport(reportId, accessToken);
      setAnalysis(response);
      setUiState('success');
      if (onAnalysisComplete) {
        onAnalysisComplete(response);
      }
    } catch (err: unknown) {
      if (err instanceof ApiError) {
        setErrorCode(err.code || null);
        setErrorMessage(err.message);

        if (err.statusCode === 401 || err.code === 'REPORT_ACCESS_TOKEN_REQUIRED') {
          setUiState('unauthorized');
          setIsRetryable(false);
        } else if (err.statusCode === 403 || err.code === 'AI_CONSENT_REQUIRED') {
          setUiState('consent_required');
          setIsRetryable(false);
        } else if (err.statusCode === 404 || err.code === 'REPORT_ACCESS_DENIED') {
          setUiState('unauthorized');
          setIsRetryable(false);
        } else if (
          err.statusCode === 503 &&
          (err.code === 'AI_EVIDENCE_UNAVAILABLE' ||
            err.code === 'REPORT_RETRIEVAL_FAILED' ||
            err.code === 'SUPABASE_UNAVAILABLE')
        ) {
          setUiState('unavailable');
          setIsRetryable(true);
        } else {
          setUiState('failed');
          // 409 in progress or 502/504/503 are retryable
          setIsRetryable(true);
        }
      } else {
        const fallbackMsg = err instanceof Error ? err.message : 'An unexpected error occurred during analysis.';
        setErrorMessage(fallbackMsg);
        setUiState('failed');
        setIsRetryable(true);
      }
    }
  };

  return (
    <Card className={`p-5 sm:p-6 border-slate-200/90 bg-white space-y-5 ${className}`}>
      {/* SECTION HEADER */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <span className="p-1 rounded bg-brand-50 text-brand-700 inline-flex">
              <Sparkles className="w-4 h-4" />
            </span>
            <Badge variant="brand" size="sm">
              Advisory AI
            </Badge>
            {uiState === 'success' && (
              <Badge variant="neutral" size="sm">
                AI-Generated
              </Badge>
            )}
          </div>
          <h2 className="text-lg sm:text-xl font-bold text-slate-900 tracking-tight">
            Environmental Incident Analysis
          </h2>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Analyse your submitted photograph and incident description using AI to identify potential environmental issues and visible evidence.
            {reference && (
              <span className="block font-mono text-[11px] text-slate-400 mt-0.5">
                Ref: {reference}
              </span>
            )}
          </p>
        </div>

        {/* Primary CTA (Visible when not yet analyzed or retryable) */}
        {uiState === 'idle' && (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={handleStartAnalysis}
            leftIcon={<Sparkles className="w-4 h-4" />}
            className="shrink-0 self-start sm:self-auto"
          >
            Analyse Incident with AI
          </Button>
        )}
      </div>

      {/* STATE 1: LOADING / ANALYSING */}
      {uiState === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="py-8 px-4 text-center space-y-4 rounded-xl border border-brand-100 bg-brand-50/30"
        >
          <div className="w-12 h-12 mx-auto rounded-full bg-brand-100 text-brand-700 flex items-center justify-center">
            <RefreshCw className="w-6 h-6 animate-spin motion-reduce:animate-none text-brand-700" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-slate-900">
              Analyzing Incident Evidence with AI...
            </h3>
            <p className="text-xs text-slate-600 max-w-md mx-auto">
              Reviewing the photo and your description. This can take up to 30 seconds.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={true}
            isLoading={true}
            className="text-xs"
          >
            Analyzing Incident with AI...
          </Button>
        </div>
      )}

      {/* STATE 2: CONSENT REQUIRED */}
      {uiState === 'consent_required' && (
        <Alert
          type="warning"
          title="AI Processing Consent Required"
          className="text-xs"
        >
          <div className="space-y-2">
            <p>
              {errorMessage ||
                'AI processing consent is required for this report. Nigrani AI never sends incident photos to AI models without explicit resident consent.'}
            </p>
            <p className="text-[11px] text-amber-700">
              When filing reports, enable the AI Advisory Processing Consent checkbox to allow automated visual analysis.
            </p>
          </div>
        </Alert>
      )}

      {/* STATE 3: UNAUTHORIZED / TOKEN EXPIRED */}
      {uiState === 'unauthorized' && (
        <Alert
          type="error"
          title="Unauthorized: Report Access Token Required"
          className="text-xs"
        >
          <div className="space-y-2">
            <p>
              {errorMessage ||
                'Report access unauthorized or token expired. Please provide a valid report access token to view or run analysis.'}
            </p>
            <p className="text-[11px] text-rose-700">
              Access tokens are required to verify report ownership and protect citizen evidence privacy. Access tokens expire after a limited period (30 days by default).
            </p>
          </div>
        </Alert>
      )}

      {/* STATE 4: REPORT OR EVIDENCE UNAVAILABLE */}
      {uiState === 'unavailable' && (
        <Alert
          type="error"
          title="Report or Evidence Temporarily Unavailable"
          className="text-xs"
        >
          <div className="space-y-3">
            <p>
              {errorMessage ||
                'The incident report or evidence photograph is temporarily unavailable in private storage. Please try again shortly.'}
            </p>
            {isRetryable && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleStartAnalysis}
                leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                className="text-xs"
              >
                Retry Analysis
              </Button>
            )}
          </div>
        </Alert>
      )}

      {/* STATE 5: ANALYSIS FAILED (RETRYABLE) */}
      {uiState === 'failed' && (
        <Alert
          type="error"
          title={errorCode === 'AI_ANALYSIS_IN_PROGRESS' ? 'Analysis In Progress' : 'Analysis Request Failed'}
          className="text-xs"
        >
          <div className="space-y-3">
            <p>
              {errorMessage ||
                'The incident analysis could not be completed at this time.'}
            </p>
            {isRetryable && (
              <div className="flex items-center gap-2 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleStartAnalysis}
                  leftIcon={<RefreshCw className="w-3.5 h-3.5" />}
                  className="text-xs"
                >
                  Retry Analysis
                </Button>
                <span className="text-[11px] text-slate-500">
                  {errorCode === 'AI_ANALYSIS_IN_PROGRESS'
                    ? 'Wait a moment if an analysis was recently triggered.'
                    : 'Backend provider failure is retryable.'}
                </span>
              </div>
            )}
          </div>
        </Alert>
      )}

      {/* STATE 6: SUCCESS / ASSESSMENT CARD */}
      {uiState === 'success' && analysis && (
        <div className="space-y-5 animate-fade-in">
          {/* MANDATORY HUMAN REVIEW & ADVISORY BANNER */}
          {analysis.result.requires_human_review && (
            <div className="rounded-xl border border-amber-200 bg-amber-50/90 p-3.5 sm:p-4 text-xs text-amber-900 space-y-1.5 shadow-2xs">
              <div className="flex items-center gap-2 font-semibold text-amber-950">
                <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0" />
                <span>AI Findings Are Advisory &amp; Preliminary</span>
              </div>
              <p className="leading-relaxed text-amber-900">
                AI findings are preliminary and must be reviewed before being used in an official complaint.
              </p>
              <p className="text-[11px] text-amber-800 leading-normal">
                Nigrani AI is an independent reporting tool. AI models describe visible image characteristics and uncertainties only; they cannot legally prove pollutant types, source identity, environmental violations, or health impacts.
              </p>
            </div>
          )}

          {/* ASSESSMENT DETAILS GRID */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-xs">
            {/* 1. Incident Category */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 space-y-1.5">
              <span className="text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider block">
                Incident Category
              </span>
              <div className="flex items-center gap-2">
                <Badge variant="brand" size="md" className="font-semibold text-xs">
                  {formatIncidentCategory(analysis.result.incident_category)}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 pt-1">
                Classified based on visible patterns in evidence photo and description.
              </p>
            </div>

            {/* 2. Confidence Level */}
            <div className="rounded-xl border border-slate-200/90 bg-slate-50/60 p-4 space-y-1.5">
              <span className="text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider block">
                Confidence Level
              </span>
              <div className="flex items-center gap-2">
                <Badge
                  variant={getConfidenceBadgeVariant(analysis.result.confidence_level)}
                  size="md"
                  className="font-semibold text-xs uppercase tracking-wide"
                >
                  {formatConfidenceLevel(analysis.result.confidence_level)}
                </Badge>
              </div>
              <p className="text-[11px] text-slate-500 pt-1">
                Visual analysis reflects probabilistic assessment under real-world conditions.
              </p>
            </div>
          </div>

          {/* 3. Factual Summary */}
          <div className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-1.5">
            <span className="text-[11px] font-mono font-semibold text-slate-500 uppercase tracking-wider flex items-center gap-1.5">
              <FileCheck2 className="w-3.5 h-3.5 text-brand-600" />
              <span>Factual Summary</span>
            </span>
            <p className="text-xs text-slate-800 leading-relaxed font-normal bg-slate-50/70 p-3 rounded-lg border border-slate-200/60">
              {analysis.result.factual_summary}
            </p>
          </div>

          {/* 4. Visual Observations & 5. Visible Evidence */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
            {/* Visual Observations */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-2">
              <span className="text-[11px] font-mono font-semibold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <Eye className="w-3.5 h-3.5 text-slate-600" />
                <span>Visual Observations</span>
              </span>
              <ul className="space-y-1.5 pl-1">
                {analysis.result.visual_observations.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-slate-700">
                    <span className="text-brand-600 font-bold shrink-0 mt-0.5">•</span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            {/* Visible Evidence */}
            <div className="rounded-xl border border-slate-200/90 bg-white p-4 space-y-2">
              <span className="text-[11px] font-mono font-semibold text-slate-600 uppercase tracking-wider flex items-center gap-1.5">
                <Layers className="w-3.5 h-3.5 text-emerald-600" />
                <span>Visible Evidence</span>
              </span>
              <ul className="space-y-1.5 pl-1">
                {analysis.result.visible_evidence.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-slate-700">
                    <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* 6. Uncertainties & Limitations */}
          <div className="rounded-xl border border-amber-200/80 bg-amber-50/40 p-4 space-y-2 text-xs">
            <span className="text-[11px] font-mono font-semibold text-amber-900 uppercase tracking-wider flex items-center gap-1.5">
              <HelpCircle className="w-3.5 h-3.5 text-amber-700" />
              <span>Uncertainties &amp; Visual Limitations</span>
            </span>
            <ul className="space-y-1.5 pl-1">
              {analysis.result.uncertainties.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-amber-900">
                  <span className="text-amber-600 font-bold shrink-0 mt-0.5">⚠</span>
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          {/* 7. Human Review Requirement */}
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs">
            <div className="flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-brand-700 shrink-0" />
              <div>
                <span className="font-semibold text-slate-800 block">
                  Human Review Requirement: Mandatory
                </span>
                <span className="text-slate-500 text-[11px]">
                  All AI findings must be reviewed and confirmed before complaint drafting.
                </span>
              </div>
            </div>
            <Badge variant="warning" size="sm" className="shrink-0 self-start sm:self-auto">
              Review Required
            </Badge>
          </div>

          {/* PROVENANCE METADATA FOOTER */}
          <div className="pt-3 border-t border-slate-100 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-[11px] text-slate-500 font-mono">
            <div className="flex flex-wrap items-center gap-x-3 gap-y-1 min-w-0 break-words">
              <span>Model: {analysis.model_name}</span>
              <span aria-hidden="true">·</span>
              <span>Provider: {analysis.provider}</span>
              <span aria-hidden="true">·</span>
              <span>Prompt: {analysis.prompt_version}</span>
              <span aria-hidden="true">·</span>
              <span>Schema: {analysis.schema_version}</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 shrink-0">
              <Clock className="w-3 h-3 text-slate-400" aria-hidden="true" />
              <span>
                {new Date(analysis.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <button
                type="button"
                onClick={handleStartAnalysis}
                className="sm:ml-2 inline-flex items-center gap-1 text-brand-700 hover:text-brand-800 underline cursor-pointer rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                title="Reload the saved analysis result"
              >
                <RefreshCw className="w-2.5 h-2.5" aria-hidden="true" />
                <span>Reload saved result</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
