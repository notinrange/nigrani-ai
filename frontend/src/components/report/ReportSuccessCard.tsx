import React, { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Check,
  Copy,
  Download,
} from 'lucide-react';
import { CreateReportResponse } from '../../types/report';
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
  const headingRef = useRef<HTMLHeadingElement>(null);
  const { signedIn } = useAuth();

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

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

  const handleDownloadReceipt = () => {
    const receiptContent = [
      '====================================================================',
      'NIGRANI AI — CITIZEN INCIDENT REPORT CREDENTIAL RECEIPT',
      '====================================================================',
      '',
      `Report Reference: ${report.reference}`,
      `Access Token:     ${report.access_token || '(Replayed submission - retain original token)'}`,
      `Status:           ${report.status}`,
      `Submitted At:     ${report.created_at}`,
      '',
      '--------------------------------------------------------------------',
      'IMPORTANT CITIZEN PRIVACY & SECURITY ADVICE:',
      '--------------------------------------------------------------------',
      '1. Your Access Token is required to authorize viewing your report,',
      '   private evidence photo, and grievance timeline.',
      '2. The Nigrani AI database stores only a one-way cryptographic hash',
      '   of your token; the raw token cannot be recovered if lost.',
      '3. Nigrani AI does not store raw tokens in public browser storage.',
      '4. Do not share your Access Token with untrusted parties.',
      '5. Keep this receipt file safe for your personal records.',
      '====================================================================',
    ].join('\n');

    const blob = new Blob([receiptContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nigrani-credentials-${report.reference}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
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

          {/* Copy Credentials and Download Receipt Actions */}
          <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200">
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
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleDownloadReceipt}
              leftIcon={<Download className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />}
              className="w-full text-xs"
            >
              Download Receipt (.txt)
            </Button>
          </div>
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
