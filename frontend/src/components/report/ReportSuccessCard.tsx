import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Check,
  Copy,
  Download,
  FileDown,
} from 'lucide-react';
import { CreateReportResponse } from '../../types/report';
import { ApiError, downloadReportPdf } from '../../services/api';
import { useAuth } from '../../services/auth';
import { Button } from '../common/Button';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';

export interface ReportSuccessCardProps {
  report: CreateReportResponse;
  onNavigateToDashboard: () => void;
  onSubmitAnother: () => void;
}

export const ReportSuccessCard: React.FC<ReportSuccessCardProps> = ({
  report,
  onNavigateToDashboard,
  onSubmitAnother,
}) => {
  const [copiedCredentials, setCopiedCredentials] = useState(false);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfStatus, setPdfStatus] = useState<string | null>(null);
  const [pdfError, setPdfError] = useState<string | null>(null);
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { signedIn } = useAuth();

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const canDownloadPdf = Boolean(report.report_id && (report.access_token || signedIn));
  const showAccessKeyDownload = !signedIn && Boolean(report.access_token);

  const handleCopyCredentials = async () => {
    const text = [
      `Nigrani AI Report Credentials:`,
      `Reference: ${report.reference}`,
      `Access Token: ${report.access_token || '(Replayed submission - refer to original token)'}`,
      `Status: ${report.status}`,
      `Submitted: ${report.created_at}`,
    ].join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 3000);
    } catch {
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 3000);
    }
  };

  const handleDownloadAccessKey = () => {
    if (!report.access_token) return;

    const submittedLocal = new Date(report.created_at).toLocaleString();
    const keyFileContent = [
      'Nigrani AI - report access key',
      'Keep this file private. Anyone with the reference and key can open your report.',
      '',
      `Reference: ${report.reference}`,
      `Access key: ${report.access_token}`,
      `Submitted: ${submittedLocal}`,
      'The key stops working 30 days after the report was submitted.',
      '',
      'To open your report: go to Nigrani AI > My Report and enter the reference and key.',
      'This key is not included in your PDF report.',
    ].join('\n');

    const blob = new Blob([keyFileContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    try {
      const link = document.createElement('a');
      link.href = url;
      link.download = `nigrani-access-key-${report.reference}.txt`;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      URL.revokeObjectURL(url);
    }
  };

  const handleDownloadPdf = async () => {
    if (!canDownloadPdf || isDownloadingPdf) return;
    setIsDownloadingPdf(true);
    setPdfError(null);
    setPdfStatus('Preparing your PDF report…');
    try {
      await downloadReportPdf(
        report.report_id,
        report.reference,
        signedIn ? undefined : report.access_token
      );
      setPdfStatus('PDF download started.');
    } catch (err: unknown) {
      setPdfStatus(null);
      setPdfError(
        err instanceof ApiError
          ? err.message
          : "The PDF couldn't be created right now. Please try again."
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="max-w-2xl mx-auto px-4 py-12 sm:py-16 animate-fade-in">
      <Card className="p-6 sm:p-8 text-center space-y-6">
        <div
          aria-hidden="true"
          className="w-14 h-14 mx-auto rounded-full bg-success-soft text-success flex items-center justify-center border border-success/30"
        >
          <CheckCircle2 className="w-7 h-7" />
        </div>

        <div className="space-y-2" role="status" aria-live="polite">
          <div className="inline-block">
            <Badge variant="success" size="md">Status: {report.status}</Badge>
          </div>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="font-display font-bold text-2xl sm:text-[1.75rem] leading-[1.2] text-ink rounded"
          >
            Incident Report Received
          </h2>
          <p className="text-sm text-ink-2 max-w-[46ch] mx-auto">
            Your observation and evidence photograph have been securely registered.
          </p>
          {signedIn && (
            <p className="text-xs font-medium text-success bg-success-soft border border-success/30 rounded-lg px-3 py-2 max-w-md mx-auto">
              Saved to your account. You can reopen it from My reports.
            </p>
          )}
        </div>

        {/* Confidential credentials */}
        <div className="bg-paper-sunken border border-line rounded-xl p-4 sm:p-5 max-w-md mx-auto space-y-4 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 pb-2.5 border-b border-line">
            <span className="font-medium text-ink-muted uppercase tracking-[0.06em] text-xs">
              Confidential Report Credentials
            </span>
            <Badge variant="warning" size="sm">Save securely</Badge>
          </div>

          <div>
            <span className="text-xs uppercase tracking-[0.06em] text-ink-muted font-medium block mb-1">
              Report Reference
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xl font-semibold text-ink tracking-wide select-all break-all tabular-nums">
                {report.reference}
              </span>
              <span className="text-xs text-ink-muted font-mono tabular-nums shrink-0">
                {new Date(report.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>

          {report.access_token ? (
            <div className="pt-3 border-t border-line space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-xs uppercase tracking-[0.06em] text-ink-muted font-medium block">
                  One-Time Access Token
                </span>
                <span className="text-xs text-ink-muted font-mono">Single disclosure</span>
              </div>
              <div className="p-3 rounded-lg bg-surface border border-line-strong font-mono text-xs text-ink break-all select-all font-semibold">
                {report.access_token}
              </div>
              <p className="text-xs text-ink-muted leading-snug">
                The database stores only a cryptographic hash of this token. If lost, the token cannot be retrieved or regenerated.
              </p>
            </div>
          ) : (
            <div className="pt-3 border-t border-line text-xs text-ink-muted">
              <p>This submission was replayed via idempotency. Please use your original access token to track it.</p>
            </div>
          )}

          <div className="flex flex-col gap-2 pt-3 border-t border-line">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyCredentials}
              leftIcon={
                copiedCredentials
                  ? <Check className="w-4 h-4 text-success" aria-hidden="true" />
                  : <Copy className="w-4 h-4" aria-hidden="true" />
              }
              className="w-full"
            >
              {copiedCredentials ? 'Credentials Copied!' : 'Copy Credentials'}
            </Button>

            {canDownloadPdf && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleDownloadPdf}
                isLoading={isDownloadingPdf}
                leftIcon={<FileDown className="w-4 h-4 text-ink-2" aria-hidden="true" />}
                className="w-full"
              >
                {isDownloadingPdf ? 'Preparing PDF…' : 'Download report (PDF)'}
              </Button>
            )}

            {showAccessKeyDownload && (
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleDownloadAccessKey}
                leftIcon={<Download className="w-4 h-4 text-ink-2" aria-hidden="true" />}
                className="w-full"
              >
                Download access key (.txt)
              </Button>
            )}
          </div>

          {pdfStatus && (
            <p role="status" aria-live="polite" className="text-xs text-ink-2 animate-panel-enter">
              {pdfStatus}
            </p>
          )}
          {pdfError && (
            <p
              role="alert"
              aria-live="assertive"
              className="animate-panel-enter text-xs text-danger bg-danger-soft border border-danger/35 rounded-lg px-3 py-2"
            >
              {pdfError}
            </p>
          )}

          <span className="sr-only" role="status" aria-live="polite">
            {copiedCredentials ? 'Report credentials copied to clipboard.' : ''}
          </span>
        </div>

        <div className="bg-warning-soft border border-warning/35 rounded-xl p-4 text-xs sm:text-sm text-ink text-left max-w-md mx-auto flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-warning shrink-0 mt-0.5" aria-hidden="true" />
          <div className="leading-relaxed">
            <strong>Next Step:</strong> Nigrani AI can generate an advisory AI assessment and a structured grievance draft. Remember, drafts are not automatically sent to authorities until you manually review and submit them.
          </div>
        </div>

        <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2 max-w-md mx-auto">
          <Button
            type="button"
            variant="primary"
            size="lg"
            onClick={onNavigateToDashboard}
            className="w-full sm:w-auto"
          >
            Track in My Report Dashboard
          </Button>
          <Button
            type="button"
            variant="secondary"
            size="lg"
            onClick={onSubmitAnother}
            className="w-full sm:w-auto"
          >
            Submit Another Report
          </Button>
        </div>
      </Card>
    </div>
  );
};
