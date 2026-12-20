import React, { useState } from 'react';
import {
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

  React.useEffect(() => {
    if (initialAnalysis && !analysis) {
      setAnalysis(initialAnalysis);
      setUiState('success');
    }
  }, [initialAnalysis]);

  const handleStartAnalysis = async () => {
    if (uiState === 'loading') return;

    setErrorMessage(null);
    setErrorCode(null);

    if (hasAiConsent === false) {
      setUiState('consent_required');
      setErrorMessage(
        'AI processing consent is required for this report. Analysis cannot proceed without resident consent.'
      );
      setIsRetryable(false);
      return;
    }

    if (!reportId || !reportId.trim()) {
      setUiState('unavailable');
      setErrorMessage('Report ID is unavailable. Please verify the report reference and try again.');
      setIsRetryable(false);
      return;
    }

    if ((!accessToken || !accessToken.trim()) && !getAccessToken()) {
      setUiState('unauthorized');
      setErrorMessage(
        'A valid report access token or Google sign-in is required to analyze this report.'
      );
      setIsRetryable(false);
      return;
    }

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
    <Card className={`p-5 sm:p-6 space-y-5 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line">
        <div>
          <div className="flex flex-wrap items-center gap-2 mb-1.5">
            <Badge variant="accent" size="sm">Advisory AI</Badge>
            {uiState === 'success' && (
              <Badge variant="neutral" size="sm">AI-Generated</Badge>
            )}
          </div>
          <h2 className="font-display font-bold text-xl sm:text-2xl text-ink tracking-tight">
            Environmental Incident Analysis
          </h2>
          <p className="text-xs sm:text-sm text-ink-2 mt-1 max-w-[60ch]">
            Analyse your submitted photograph and incident description using AI to identify potential environmental issues and visible evidence.
            {reference && (
              <span className="block font-mono text-xs text-ink-muted mt-0.5 tabular-nums">
                Ref: {reference}
              </span>
            )}
          </p>
        </div>

        {uiState === 'idle' && (
          <Button
            type="button"
            variant="primary"
            size="md"
            onClick={handleStartAnalysis}
            leftIcon={<Eye className="w-4 h-4" aria-hidden="true" />}
            className="shrink-0 self-start sm:self-auto"
          >
            Analyse Incident with AI
          </Button>
        )}
      </div>

      {uiState === 'loading' && (
        <div
          role="status"
          aria-live="polite"
          aria-busy="true"
          className="animate-panel-enter py-8 px-4 text-center space-y-4 rounded-xl border border-line bg-paper-sunken"
        >
          <div className="w-12 h-12 mx-auto rounded-full bg-accent-soft text-ink flex items-center justify-center border border-accent/45">
            <RefreshCw className="w-5 h-5 animate-spin motion-reduce:animate-none" aria-hidden="true" />
          </div>
          <div className="space-y-1">
            <h3 className="text-sm font-semibold text-ink">
              Analyzing Incident Evidence with AI...
            </h3>
            <p className="text-xs sm:text-sm text-ink-muted max-w-md mx-auto">
              Reviewing the photo and your description. This can take up to 30 seconds.
            </p>
          </div>
          <Button
            type="button"
            variant="primary"
            size="sm"
            disabled={true}
            isLoading={true}
          >
            Analyzing Incident with AI...
          </Button>
        </div>
      )}

      {uiState === 'consent_required' && (
        <Alert
          type="warning"
          title="AI Processing Consent Required"
          className="text-xs sm:text-sm"
        >
          <div className="space-y-2">
            <p>
              {errorMessage ||
                'AI processing consent is required for this report. Nigrani AI never sends incident photos to AI models without explicit resident consent.'}
            </p>
            <p className="text-xs text-ink-muted">
              When filing reports, enable the AI Advisory Processing Consent checkbox to allow automated visual analysis.
            </p>
          </div>
        </Alert>
      )}

      {uiState === 'unauthorized' && (
        <Alert
          type="error"
          title="Unauthorized: Report Access Token Required"
          className="text-xs sm:text-sm"
        >
          <div className="space-y-2">
            <p>
              {errorMessage ||
                'Report access unauthorized or token expired. Please provide a valid report access token to view or run analysis.'}
            </p>
            <p className="text-xs text-danger">
              Access tokens are required to verify report ownership and protect citizen evidence privacy. Access tokens expire after a limited period (30 days by default).
            </p>
          </div>
        </Alert>
      )}

      {uiState === 'unavailable' && (
        <Alert
          type="error"
          title="Report or Evidence Temporarily Unavailable"
          className="text-xs sm:text-sm"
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
                leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
              >
                Retry Analysis
              </Button>
            )}
          </div>
        </Alert>
      )}

      {uiState === 'failed' && (
        <Alert
          type="error"
          title={errorCode === 'AI_ANALYSIS_IN_PROGRESS' ? 'Analysis In Progress' : 'Analysis Request Failed'}
          className="text-xs sm:text-sm"
        >
          <div className="space-y-3">
            <p>
              {errorMessage ||
                'The incident analysis could not be completed at this time.'}
            </p>
            {isRetryable && (
              <div className="flex flex-wrap items-center gap-3 pt-1">
                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  onClick={handleStartAnalysis}
                  leftIcon={<RefreshCw className="w-4 h-4" aria-hidden="true" />}
                >
                  Retry Analysis
                </Button>
                <span className="text-xs text-ink-muted">
                  {errorCode === 'AI_ANALYSIS_IN_PROGRESS'
                    ? 'Wait a moment if an analysis was recently triggered.'
                    : 'Backend provider failure is retryable.'}
                </span>
              </div>
            )}
          </div>
        </Alert>
      )}

      {uiState === 'success' && analysis && (
        <div className="space-y-5 animate-panel-enter">
          {analysis.result.requires_human_review && (
            <div className="rounded-xl border border-warning/40 bg-warning-soft p-4 text-xs sm:text-sm text-ink space-y-1.5">
              <div className="flex items-center gap-2 font-semibold text-ink">
                <AlertTriangle className="w-4 h-4 text-warning shrink-0" aria-hidden="true" />
                <span>AI Findings Are Advisory &amp; Preliminary</span>
              </div>
              <p className="leading-relaxed text-ink">
                AI findings are preliminary and must be reviewed before being used in an official complaint.
              </p>
              <p className="text-xs text-ink-2 leading-normal">
                Nigrani AI is an independent reporting tool. AI models describe visible image characteristics and uncertainties only; they cannot legally prove pollutant types, source identity, environmental violations, or health impacts.
              </p>
            </div>
          )}

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-sm">
            <div className="rounded-xl border border-line bg-paper-sunken p-4 space-y-2">
              <span className="text-xs font-medium text-ink-muted uppercase tracking-[0.06em] block">
                Incident Category
              </span>
              <Badge variant="accent" size="md">
                {formatIncidentCategory(analysis.result.incident_category)}
              </Badge>
              <p className="text-xs text-ink-muted">
                Classified based on visible patterns in evidence photo and description.
              </p>
            </div>

            <div className="rounded-xl border border-line bg-paper-sunken p-4 space-y-2">
              <span className="text-xs font-medium text-ink-muted uppercase tracking-[0.06em] block">
                Confidence Level
              </span>
              <Badge
                variant={getConfidenceBadgeVariant(analysis.result.confidence_level)}
                size="md"
              >
                {formatConfidenceLevel(analysis.result.confidence_level)}
              </Badge>
              <p className="text-xs text-ink-muted">
                Visual analysis reflects probabilistic assessment under real-world conditions.
              </p>
            </div>
          </div>

          <div className="rounded-xl border border-line bg-surface p-4 space-y-2">
            <span className="text-xs font-medium text-ink-muted uppercase tracking-[0.06em] flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-ink-2" aria-hidden="true" />
              <span>Factual Summary</span>
            </span>
            <p className="text-sm text-ink leading-relaxed bg-paper-sunken p-3.5 rounded-lg border border-line">
              {analysis.result.factual_summary}
            </p>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
            <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
              <span className="text-xs font-medium text-ink-muted uppercase tracking-[0.06em] flex items-center gap-1.5">
                <Eye className="w-4 h-4 text-ink-2" aria-hidden="true" />
                <span>Visual Observations</span>
              </span>
              <ul className="space-y-1.5">
                {analysis.result.visual_observations.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-ink-2 text-xs sm:text-sm">
                    <span className="text-accent-strong font-bold shrink-0 mt-0.5" aria-hidden="true">•</span>
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="rounded-xl border border-line bg-surface p-4 space-y-2.5">
              <span className="text-xs font-medium text-ink-muted uppercase tracking-[0.06em] flex items-center gap-1.5">
                <Layers className="w-4 h-4 text-success" aria-hidden="true" />
                <span>Visible Evidence</span>
              </span>
              <ul className="space-y-1.5">
                {analysis.result.visible_evidence.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2 text-ink-2 text-xs sm:text-sm">
                    <CheckCircle2 className="w-4 h-4 text-success shrink-0 mt-0.5" aria-hidden="true" />
                    <span className="leading-relaxed">{item}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          <div className="rounded-xl border border-warning/35 bg-warning-soft p-4 space-y-2 text-sm">
            <span className="text-xs font-medium text-warning uppercase tracking-[0.06em] flex items-center gap-1.5">
              <HelpCircle className="w-4 h-4 text-warning" aria-hidden="true" />
              <span>Uncertainties &amp; Visual Limitations</span>
            </span>
            <ul className="space-y-1.5">
              {analysis.result.uncertainties.map((item, idx) => (
                <li key={idx} className="flex items-start gap-2 text-ink text-xs sm:text-sm">
                  <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
                  <span className="leading-relaxed">{item}</span>
                </li>
              ))}
            </ul>
          </div>

          <div className="rounded-xl border border-line bg-paper-sunken p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm">
            <div className="flex items-start gap-2.5">
              <ShieldAlert className="w-4 h-4 text-ink-2 shrink-0 mt-0.5" aria-hidden="true" />
              <div>
                <span className="font-semibold text-ink block">
                  Human Review Requirement: Mandatory
                </span>
                <span className="text-ink-muted text-xs">
                  All AI findings must be reviewed and confirmed before complaint drafting.
                </span>
              </div>
            </div>
            <Badge variant="warning" size="sm" className="shrink-0 self-start sm:self-auto">
              Review Required
            </Badge>
          </div>

          <div className="pt-3 border-t border-line flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-ink-muted font-mono tabular-nums">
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
              <Clock className="w-3.5 h-3.5 text-ink-muted" aria-hidden="true" />
              <span>
                {new Date(analysis.created_at).toLocaleTimeString([], {
                  hour: '2-digit',
                  minute: '2-digit',
                })}
              </span>
              <button
                type="button"
                onClick={handleStartAnalysis}
                className="btn-press min-h-[36px] sm:ml-2 inline-flex items-center gap-1 text-ink-2 hover-underline-link underline cursor-pointer rounded"
                title="Reload the saved analysis result"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>Reload saved result</span>
              </button>
            </div>
          </div>
        </div>
      )}
    </Card>
  );
};
