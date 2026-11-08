import React, { useState } from 'react';
import {
  FileText,
  MapPin,
  Clock,
  Shield,
  PlusCircle,
  Lock,
  Trash2,
  HelpCircle,
  Sparkles,
} from 'lucide-react';
import { StoredReportSession } from '../../types/report';
import { getActiveReportSession, clearActiveReportSession } from '../../services/api';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

interface DashboardShellProps {
  onNavigateToReport: () => void;
  activeSession: StoredReportSession | null;
  onClearSession: () => void;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  onNavigateToReport,
  activeSession,
  onClearSession,
}) => {
  const [lookupRef, setLookupRef] = useState('');
  const [lookupToken, setLookupToken] = useState('');
  const [lookupMessage, setLookupMessage] = useState<string | null>(null);

  const report = activeSession || getActiveReportSession();

  const handleLookup = (e: React.FormEvent) => {
    e.preventDefault();
    setLookupMessage(null);

    if (!lookupRef.trim()) {
      setLookupMessage('Please enter your Report Reference code (e.g., NG-2026-ABC123).');
      return;
    }

    if (!lookupToken.trim()) {
      setLookupMessage('Please enter your one-time Access Token provided upon report submission.');
      return;
    }

    // In mock mode / shell:
    setLookupMessage('Looking up report... If this report was filed in this browser session, it will appear above. Otherwise, live token verification will be available once backend endpoint M1.6 is deployed.');
  };

  const handleClear = () => {
    clearActiveReportSession();
    onClearSession();
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 space-y-8 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="brand" size="sm">Resident Tracking</Badge>
            <span className="text-xs text-slate-500 font-mono">Private Session</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            My Report Status & Timeline
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track your submitted incident and verify complaint progress with truthful status tracking.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={onNavigateToReport}
          leftIcon={<PlusCircle className="w-4 h-4" />}
          className="shrink-0"
        >
          New Incident
        </Button>
      </div>

      {/* ACTIVE REPORT CARD OR EMPTY STATE */}
      {report ? (
        <div className="space-y-6">
          {/* Main Status Banner */}
          <Card className="p-5 sm:p-6 border-brand-200 bg-white space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-mono font-semibold text-slate-400 tracking-wider uppercase block">
                  Report Reference
                </span>
                <span className="text-xl sm:text-2xl font-bold font-mono text-brand-800 tracking-tight">
                  {report.reference}
                </span>
              </div>

              <div className="flex items-center gap-2">
                <Badge variant="success" size="md">
                  Status: {report.status}
                </Badge>
                <button
                  onClick={handleClear}
                  title="Clear active session from this browser"
                  className="p-1.5 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-slate-100 transition-colors"
                  aria-label="Clear active report session"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Incident Details Summary Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2.5">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800 block">Location</span>
                    <span className="text-slate-600">{report.locality}</span>
                    {report.landmark && (
                      <span className="text-slate-500 block text-[11px]">Landmark: {report.landmark}</span>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800 block">Registered At</span>
                    <span className="text-slate-600">
                      {new Date(report.created_at).toLocaleDateString()} at{' '}
                      {new Date(report.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2">
                  <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800 block">Privacy Protections</span>
                    <span className="text-slate-600">
                      {report.has_coordinates
                        ? 'GPS pin attached (private to official grievance)'
                        : 'No GPS pin attached'}
                    </span>
                    <span className="text-slate-500 block text-[11px]">
                      {report.include_contact_in_complaint
                        ? 'Contact included in complaint'
                        : 'Contact details kept confidential'}
                    </span>
                  </div>
                </div>

                {report.image_preview_url && (
                  <div className="flex items-start gap-2">
                    <FileText className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                    <div>
                      <span className="font-semibold text-slate-800 block">Evidence Preview</span>
                      <img
                        src={report.image_preview_url}
                        alt="Submitted evidence preview"
                        className="w-24 h-16 object-cover rounded-md border border-slate-200 mt-1"
                      />
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Observation block */}
            <div className="bg-slate-50 rounded-lg p-3 text-xs space-y-1 border border-slate-200/80">
              <span className="font-semibold text-slate-700 block">Resident Observation:</span>
              <p className="text-slate-600 leading-relaxed italic">
                "{report.description}"
              </p>
            </div>
          </Card>

          {/* TRUTHFUL WORKFLOW TIMELINE */}
          <Card className="p-5 sm:p-6 space-y-4">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-600" />
                <span>Incident Lifecycle Timeline</span>
              </h2>
              <span className="text-xs text-slate-500 font-mono">Truthful State Tracking</span>
            </div>

            {/* Timeline Steps */}
            <div className="space-y-4 pt-2">
              {/* Step 1: Completed */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-xs shrink-0 border border-emerald-300">
                  ✓
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-900">1. Evidence Received</p>
                  <p className="text-slate-600">
                    Observation and photo evidence registered in private session.
                  </p>
                  <span className="text-[11px] text-slate-400">
                    {new Date(report.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                  </span>
                </div>
              </div>

              {/* Step 2: Next */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-brand-50 text-brand-700 font-bold flex items-center justify-center text-xs shrink-0 border border-brand-200">
                  2
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-900">2. Advisory AI Assessment</p>
                  <p className="text-slate-600">
                    AI models analyze visible characteristics with explicit uncertainty bands.
                  </p>
                  <Badge variant="brand" size="sm">Scheduled for M2</Badge>
                </div>
              </div>

              {/* Step 3 */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0">
                  3
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-700">3. Grievance Draft Generation</p>
                  <p className="text-slate-500">
                    Structured subject and body drafted for official CPCB email or MCD portal.
                  </p>
                  <span className="text-[11px] text-slate-400">Pending review</span>
                </div>
              </div>

              {/* Step 4 */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0">
                  4
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-700">4. Manual Citizen Handoff</p>
                  <p className="text-slate-500">
                    You open Gmail compose or MCD portal and manually submit the grievance.
                  </p>
                  <span className="text-[11px] text-slate-400">Compose opened != Sent</span>
                </div>
              </div>

              {/* Step 5 */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0">
                  5
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-700">5. Official Acknowledgement</p>
                  <p className="text-slate-500">
                    Record municipal tracking or registration number when received.
                  </p>
                  <span className="text-[11px] text-slate-400">Official proof required</span>
                </div>
              </div>
            </div>
          </Card>
        </div>
      ) : (
        /* Empty State */
        <Card className="p-8 text-center space-y-4 border-dashed border-slate-300 bg-white">
          <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1">
            <h3 className="text-lg font-semibold text-slate-900">No Active Incident Report in this Browser</h3>
            <p className="text-xs text-slate-500 max-w-sm mx-auto">
              If you recently submitted a report, it will show here. You can also file a new report or restore a report using its access credentials.
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={onNavigateToReport}
            leftIcon={<PlusCircle className="w-4 h-4" />}
          >
            File New Incident Report
          </Button>
        </Card>
      )}

      {/* LOOKUP FORM ACCORDION / CARD */}
      <Card className="p-5 sm:p-6 bg-slate-50 border-slate-200 space-y-4">
        <div className="flex items-center gap-2 text-slate-800 font-semibold text-sm">
          <Shield className="w-4 h-4 text-brand-600" />
          <h3>Look Up Existing Report Session</h3>
        </div>

        <p className="text-xs text-slate-500">
          Enter your reference code and secret access token to check report events.
        </p>

        <form onSubmit={handleLookup} className="space-y-3">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lookup-ref" className="block text-xs font-medium text-slate-700 mb-1">
                Report Reference
              </label>
              <input
                id="lookup-ref"
                type="text"
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                placeholder="NG-2026-ABC123"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:border-brand-500 bg-white"
              />
            </div>

            <div>
              <label htmlFor="lookup-token" className="block text-xs font-medium text-slate-700 mb-1">
                Access Token
              </label>
              <input
                id="lookup-token"
                type="password"
                value={lookupToken}
                onChange={(e) => setLookupToken(e.target.value)}
                placeholder="tok_..."
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:border-brand-500 bg-white"
              />
            </div>
          </div>

          <div className="flex items-center justify-between pt-1">
            <Button type="submit" variant="secondary" size="sm" className="text-xs">
              Look Up Report
            </Button>
            <span className="text-[11px] text-slate-400">Tokens are never saved in URLs</span>
          </div>

          {lookupMessage && (
            <Alert type="info" className="text-xs mt-2" onDismiss={() => setLookupMessage(null)}>
              {lookupMessage}
            </Alert>
          )}
        </form>
      </Card>

      {/* CIVIC PRIVACY DISCLOSURE */}
      <div className="bg-slate-100 rounded-xl p-4 sm:p-5 flex items-start gap-3 text-xs text-slate-600">
        <HelpCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="font-semibold text-slate-800">Why is there no public dashboard of all reports?</h4>
          <p className="leading-relaxed">
            Nigrani AI protects citizen safety and privacy. Displaying all reports publicly could expose residents to harassment or property disputes. Only you, holding your private session access token, can view your incident details.
          </p>
        </div>
      </div>
    </div>
  );
};
