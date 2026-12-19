import React from 'react';
import { Sparkles, Calendar } from 'lucide-react';
import { ReportEvent } from '../../types/report';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';

export interface ReportTimelineProps {
  events: ReportEvent[];
  submittedAt?: string;
  hasAnalysis: boolean;
}

export const ReportTimeline: React.FC<ReportTimelineProps> = ({
  events,
  submittedAt,
  hasAnalysis,
}) => {
  return (
    <Card className="p-4 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-slate-100 pb-3">
        <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
          <span>Incident Lifecycle &amp; Event Timeline</span>
        </h2>
        <span className="text-xs text-slate-500 font-mono">Truthful State Tracking</span>
      </div>

      {/* Actual Backend Audit Events (if retrieved from server) */}
      {events.length > 0 && (
        <div className="space-y-2.5 bg-brand-50/40 border border-brand-100 rounded-xl p-3.5 sm:p-4">
          <h3 className="text-xs font-semibold text-brand-900 flex items-center gap-1.5 uppercase tracking-wider">
            <Calendar className="w-3.5 h-3.5 text-brand-700 shrink-0" aria-hidden="true" />
            <span>Recorded Server Events</span>
          </h3>
          <ul className="space-y-2 text-xs">
            {events.map((ev) => (
              <li
                key={ev.id}
                className="bg-white border border-brand-200/80 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 shadow-2xs"
              >
                <div className="min-w-0 break-words">
                  <span className="font-semibold text-slate-800 block">
                    {ev.event_type}
                  </span>
                  {ev.message && (
                    <span className="text-slate-600 text-[11px] block">{ev.message}</span>
                  )}
                </div>
                <span className="text-[10px] text-slate-400 font-mono shrink-0">
                  {new Date(ev.created_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                    second: '2-digit',
                  })}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      {/* Standard Truthful Workflow Progression */}
      <ol className="space-y-4 pt-1">
        {/* Step 1: Completed */}
        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-xs shrink-0 border border-emerald-300"
          >
            ✓
          </div>
          <div className="text-xs leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-slate-900">1. Evidence Received</p>
            <p className="text-slate-600">
              Observation and photo evidence registered in private object storage.
            </p>
            <span className="text-[11px] text-slate-400">
              {submittedAt
                ? new Date(submittedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Completed'}
            </span>
          </div>
        </li>

        {/* Step 2: AI Assessment */}
        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className={`w-7 h-7 rounded-full font-bold flex items-center justify-center text-xs shrink-0 border ${
              hasAnalysis
                ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                : 'bg-brand-50 text-brand-700 border-brand-200'
            }`}
          >
            {hasAnalysis ? '✓' : '2'}
          </div>
          <div className="text-xs leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-slate-900">2. Advisory AI Assessment</p>
            <p className="text-slate-600">
              AI models analyze visible characteristics with explicit uncertainty bands.
            </p>
            {hasAnalysis ? (
              <Badge variant="success" size="sm">Assessment Completed</Badge>
            ) : (
              <Badge variant="brand" size="sm">Ready to Analyse</Badge>
            )}
          </div>
        </li>

        {/* Step 3 */}
        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0"
          >
            3
          </div>
          <div className="text-xs leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-slate-700">3. Grievance Draft Generation</p>
            <p className="text-slate-500">
              Structured subject and body drafted for official CPCB email or MCD portal.
            </p>
            <span className="text-[11px] text-slate-400">Pending review</span>
          </div>
        </li>

        {/* Step 4 */}
        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0"
          >
            4
          </div>
          <div className="text-xs leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-slate-700">4. Manual Citizen Handoff</p>
            <p className="text-slate-500">
              You open Gmail compose or MCD portal and manually submit the grievance.
            </p>
            <span className="text-[11px] text-slate-400">Compose opened != Sent</span>
          </div>
        </li>

        {/* Step 5 */}
        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0"
          >
            5
          </div>
          <div className="text-xs leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-slate-700">5. Official Acknowledgement</p>
            <p className="text-slate-500">
              Record municipal tracking or registration number when received.
            </p>
            <span className="text-[11px] text-slate-400">Official proof required</span>
          </div>
        </li>
      </ol>
    </Card>
  );
};
