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
import { ApiError, downloadReportPdf, triggerBlobDownload } from '../../services/api';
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
      // Fallback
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
    triggerBlobDownload(blob, `nigrani-access-key-${report.reference}.txt`);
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
    <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 animate-fade-in">
      <Card className="p-5 sm:p-8 text-center space-y-6 border-emerald-200 bg-white">
        <div
          aria-hidden="true"
          className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center border-4 border-emerald-50"
        >
          <CheckCircle2 className="w-8 h-8" />
        </div>

        <div className="space-y-2" role="status" aria-live="polite">
          <div className="inline-block">
            <Badge variant="success" size="md">Status: {report.status}</Badge>
          </div>
          <h2
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-bold text-slate-900 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
          >
            Incident Report Received
          </h2>
          <p className="text-sm text-slate-600 max-w-md mx-auto">
            Your observation and evidence photograph have been securely registered.
          </p>
          {signedIn && (
            <p className="text-xs font-medium text-emerald-800 bg-emerald-50 border border-emerald-200 rounded-lg px-3 py-2 max-w-md mx-auto">
              Saved to your account. You can reopen it from My reports.
            </p>
          )}
        </div>

        {/* Confidential credentials card with Reference & Access Token */}
        <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 max-w-md mx-auto space-y-3.5 text-left">
          <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 font-medium pb-2 border-b border-slate-200">
            <span className="font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
              Confidential Report Credentials
            </span>
            <span className="font-mono text-[10px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded font-semibold shrink-0">
              Save Securely
            </span>
          </div>

          {/* Reference */}
          <div>
            <span className="text-[11px] font-mono uppercase text-slate-500 font-semibold block mb-0.5">
              Report Reference
            </span>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-mono text-xl font-bold text-brand-800 tracking-wider select-all break-all">
                {report.reference}
              </span>
              <span className="text-xs text-slate-400 font-mono shrink-0">
                {new Date(report.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
              </span>
            </div>
          </div>

          {/* Access Token */}
          {report.access_token ? (
            <div className="pt-2 border-t border-slate-200 space-y-1">
              <div className="flex flex-wrap items-center justify-between gap-1">
                <span className="text-[11px] font-mono uppercase text-slate-500 font-semibold block">
                  One-Time Access Token
                </span>
                <span className="text-[10px] text-slate-500 font-mono">Single disclosure</span>
              </div>
              <div className="p-2.5 rounded bg-white border border-slate-300 font-mono text-xs text-slate-900 break-all select-all font-semibold shadow-2xs">
                {report.access_token}
              </div>
              <p className="text-[11px] text-slate-500 pt-0.5 leading-snug">
                The database stores only a cryptographic hash of this token. If lost, the token cannot be retrieved or regenerated.
              </p>
            </div>
          ) : (
            <div className="pt-2 border-t border-slate-200 text-xs text-slate-500">
              <p>This submission was replayed via idempotency. Please use your original access token to track it.</p>
            </div>
          )}

          {/* Copy Credentials, PDF Report, and Anonymous Access Key (.txt) Actions */}
          <div className="flex flex-col gap-2 pt-2 border-t border-slate-200">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleCopyCredentials}
              leftIcon={
                copiedCredentials
                  ? <Check className="w-3.5 h-3.5 text-emerald-400" aria-hidden="true" />
                  : <Copy className="w-3.5 h-3.5" aria-hidden="true" />
              }
              className="w-full text-xs"
            >
              {copiedCredentials ? 'Credentials Copied!' : 'Copy Credentials'}
            </Button>

            {canDownloadPdf && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadPdf}
                isLoading={isDownloadingPdf}
                leftIcon={<FileDown className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />}
                className="w-full text-xs"
              >
                {isDownloadingPdf ? 'Preparing PDF…' : 'Download report (PDF)'}
              </Button>
            )}

            {showAccessKeyDownload && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadAccessKey}
                leftIcon={<Download className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />}
                className="w-full text-xs"
              >
                Download access key (.txt)
              </Button>
            )}
          </div>

          {pdfStatus && (
            <p role="status" aria-live="polite" className="text-xs text-slate-600">
              {pdfStatus}
            </p>
          )}
          {pdfError && (
            <p
              role="alert"
              aria-live="assertive"
              className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-2.5 py-1.5"
            >
              {pdfError}
            </p>
          )}

          <span className="sr-only" role="status" aria-live="polite">
            {copiedCredentials ? 'Report credentials copied to clipboard.' : ''}
          </span>
        </div>

        {/* Transparent civic guidance */}
        <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900 text-left max-w-md mx-auto flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" aria-hidden="true" />
          <div className="leading-relaxed">
            <strong>Next Step:</strong> Nigrani AI can generate an advisory AI assessment and a structured grievance draft. Remember, drafts are not automatically sent to authorities until you manually review and submit them.
          </div>
        </div>

        {/* Actions */}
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
            variant="outline"
            size="lg"
            onClick={onSubmitAnother}
            className="w-full sm:w-auto text-slate-700"
          >
            Submit Another Report
          </Button>
        </div>
      </Card>
    </div>
  );
};
