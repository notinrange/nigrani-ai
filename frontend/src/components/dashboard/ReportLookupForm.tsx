import React from 'react';
import { Shield, Lock, CheckCircle2 } from 'lucide-react';
import { API_BASE_URL } from '../../services/api';
import { Card } from '../common/Card';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

export interface LookupError {
  type: 'invalid_ref' | 'unauthorized' | 'expired' | 'network' | 'validation' | 'server';
  title: string;
  message: string;
}

export interface ReportLookupFormProps {
  lookupRef: string;
  lookupToken: string;
  isLookingUp: boolean;
  lookupSuccess: string | null;
  lookupError: LookupError | null;
  onLookupRefChange: (value: string) => void;
  onLookupTokenChange: (value: string) => void;
  onSubmit: (e?: React.FormEvent) => void;
  onDismissSuccess: () => void;
  onDismissError: () => void;
}

export const ReportLookupForm: React.FC<ReportLookupFormProps> = ({
  lookupRef,
  lookupToken,
  isLookingUp,
  lookupSuccess,
  lookupError,
  onLookupRefChange,
  onLookupTokenChange,
  onSubmit,
  onDismissSuccess,
  onDismissError,
}) => {
  const refInvalid = lookupError?.type === 'invalid_ref';
  const tokenInvalid = lookupError?.type === 'unauthorized' || lookupError?.type === 'expired';

  return (
    <Card className="p-4 sm:p-6 bg-slate-50 border-slate-200 space-y-4">
      <div className="flex items-center gap-2 text-slate-800 font-semibold text-sm">
        <Shield className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
        <h3>Look Up Existing Report Session</h3>
      </div>

      <p className="text-xs text-slate-500">
        Enter your reference code and secret access token to retrieve live report status and evidence from the backend.
      </p>

      <form onSubmit={onSubmit} aria-busy={isLookingUp} className="space-y-4">
        <span className="sr-only" role="status" aria-live="polite">
          {isLookingUp ? 'Looking up report, please wait.' : ''}
        </span>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <div className="min-w-0">
            <label htmlFor="lookup-ref" className="block text-xs font-medium text-slate-700 mb-1">
              Report Reference <span className="text-rose-500" aria-hidden="true">*</span>
            </label>
            <input
              id="lookup-ref"
              type="text"
              autoComplete="off"
              spellCheck={false}
              aria-required="true"
              aria-invalid={refInvalid || undefined}
              aria-describedby={refInvalid ? 'lookup-feedback-error' : undefined}
              disabled={isLookingUp}
              value={lookupRef}
              onChange={(e) => onLookupRefChange(e.target.value)}
              placeholder="NG-2026-ABC123"
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:border-brand-500 bg-white disabled:bg-slate-100 disabled:cursor-not-allowed"
            />
          </div>

          <div className="min-w-0">
            <label htmlFor="lookup-token" className="block text-xs font-medium text-slate-700 mb-1">
              Access Token <span className="text-rose-500" aria-hidden="true">*</span>
            </label>
            <input
              id="lookup-token"
              type="password"
              autoComplete="off"
              aria-required="true"
              aria-invalid={tokenInvalid || undefined}
              aria-describedby={tokenInvalid ? 'lookup-feedback-error' : undefined}
              disabled={isLookingUp}
              value={lookupToken}
              onChange={(e) => onLookupTokenChange(e.target.value)}
              placeholder="tok_..."
              className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:border-brand-500 bg-white disabled:bg-slate-100 disabled:cursor-not-allowed"
            />
          </div>
        </div>

        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
          <Button
            type="submit"
            variant="secondary"
            size="sm"
            disabled={isLookingUp}
            isLoading={isLookingUp}
            className="text-xs self-start sm:self-auto"
          >
            {isLookingUp ? 'Looking Up Report...' : 'Look Up Report'}
          </Button>
          <span className="text-[11px] text-slate-500 flex items-start sm:items-center gap-1 min-w-0 break-words">
            <Lock className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5 sm:mt-0" aria-hidden="true" />
            <span>Token is sent as X-Report-Access-Token header (never in URL)</span>
          </span>
        </div>

        {/* SUCCESS NOTIFICATION */}
        {lookupSuccess && (
          <Alert
            type="success"
            title="Report Retrieved"
            onDismiss={onDismissSuccess}
            className="text-xs mt-3"
          >
            <div className="flex items-center gap-1.5 min-w-0 break-words">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" aria-hidden="true" />
              <span>{lookupSuccess}</span>
            </div>
          </Alert>
        )}

        {/* ERROR STATES: INVALID REFERENCE, UNAUTHORIZED, EXPIRED, NETWORK, OR VALIDATION */}
        {lookupError && (
          <div id="lookup-feedback-error">
            <Alert
              type={lookupError.type === 'expired' ? 'warning' : 'error'}
              title={lookupError.title}
              onDismiss={onDismissError}
              className="text-xs mt-3"
            >
              <div className="space-y-1 break-words">
                <p>{lookupError.message}</p>
                {lookupError.type === 'invalid_ref' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Format reminder: Reference codes follow the pattern <code className="bg-slate-100 px-1 rounded font-mono">NG-YYYY-XXXXXX</code> (e.g. <code className="bg-slate-100 px-1 rounded font-mono">NG-2026-ABC123</code>).
                  </p>
                )}
                {lookupError.type === 'unauthorized' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tip: The access token is required to verify report ownership and protect citizen grievance records.
                  </p>
                )}
                {lookupError.type === 'expired' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tip: Access tokens expire after a limited period (30 days by default). If your token expired or was lost, you will need to submit a new incident report.
                  </p>
                )}
                {lookupError.type === 'network' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tip: Ensure the FastAPI backend server is reachable at <code className="bg-slate-100 px-1 rounded font-mono break-all">{API_BASE_URL}</code>.
                  </p>
                )}
              </div>
            </Alert>
          </div>
        )}
      </form>
    </Card>
  );
};
