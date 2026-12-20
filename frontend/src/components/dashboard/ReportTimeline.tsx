import React from 'react';
import { ClipboardCheck, Calendar } from 'lucide-react';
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
    <Card className="p-5 sm:p-6 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 border-b border-line pb-3">
        <h2 className="font-display font-bold text-xl text-ink flex items-center gap-2">
          <ClipboardCheck className="w-5 h-5 text-ink-2 shrink-0" aria-hidden="true" />
          <span>Incident Lifecycle &amp; Event Timeline</span>
        </h2>
        <span className="text-xs text-ink-muted uppercase tracking-[0.06em]">
          Truthful State Tracking
        </span>
      </div>

      {events.length > 0 && (
        <div className="space-y-2.5 bg-paper-sunken border border-line rounded-xl p-4">
          <h3 className="text-xs font-medium text-ink-muted flex items-center gap-1.5 uppercase tracking-[0.06em]">
            <Calendar className="w-3.5 h-3.5 text-ink-2 shrink-0" aria-hidden="true" />
            <span>Recorded Server Events</span>
          </h3>
          <ul className="space-y-2 text-xs">
            {events.map((ev) => (
              <li
                key={ev.id}
                className="bg-surface border border-line rounded-lg p-3 flex flex-col sm:flex-row sm:items-center justify-between gap-1"
              >
                <div className="min-w-0 break-words">
                  <span className="font-semibold text-ink block">
                    {ev.event_type}
                  </span>
                  {ev.message && (
                    <span className="text-ink-muted block mt-0.5">{ev.message}</span>
                  )}
                </div>
                <span className="text-xs text-ink-muted font-mono tabular-nums shrink-0">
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

      <ol className="space-y-4 pt-1">
        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-success-soft text-success font-semibold flex items-center justify-center text-xs shrink-0 border border-success/40"
          >
            ✓
          </div>
          <div className="text-sm leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-ink">1. Evidence Received</p>
            <p className="text-ink-2 text-xs sm:text-sm">
              Observation and photo evidence registered in private object storage.
            </p>
            <span className="text-xs text-ink-muted tabular-nums">
              {submittedAt
                ? new Date(submittedAt).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit',
                  })
                : 'Completed'}
            </span>
          </div>
        </li>

        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className={`w-7 h-7 rounded-full font-semibold flex items-center justify-center text-xs shrink-0 border tabular-nums ${
              hasAnalysis
                ? 'bg-success-soft text-success border-success/40'
                : 'bg-accent-soft text-ink border-accent/50'
            }`}
          >
            {hasAnalysis ? '✓' : '2'}
          </div>
          <div className="text-sm leading-relaxed space-y-1 min-w-0">
            <p className="font-semibold text-ink">2. Advisory AI Assessment</p>
            <p className="text-ink-2 text-xs sm:text-sm">
              AI models analyze visible characteristics with explicit uncertainty bands.
            </p>
            {hasAnalysis ? (
              <Badge variant="success" size="sm">Assessment Completed</Badge>
            ) : (
              <Badge variant="accent" size="sm">Ready to Analyse</Badge>
            )}
          </div>
        </li>

        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-paper-sunken text-ink-muted border border-line font-semibold flex items-center justify-center text-xs shrink-0 tabular-nums"
          >
            3
          </div>
          <div className="text-sm leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-ink-2">3. Grievance Draft Generation</p>
            <p className="text-ink-muted text-xs sm:text-sm">
              Structured subject and body drafted for official CPCB email or MCD portal.
            </p>
            <span className="text-xs text-ink-muted">Pending review</span>
          </div>
        </li>

        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-paper-sunken text-ink-muted border border-line font-semibold flex items-center justify-center text-xs shrink-0 tabular-nums"
          >
            4
          </div>
          <div className="text-sm leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-ink-2">4. Manual Citizen Handoff</p>
            <p className="text-ink-muted text-xs sm:text-sm">
              You open Gmail compose or MCD portal and manually submit the grievance.
            </p>
            <span className="text-xs text-ink-muted">Compose opened != Sent</span>
          </div>
        </li>

        <li className="flex items-start gap-3.5">
          <div
            aria-hidden="true"
            className="w-7 h-7 rounded-full bg-paper-sunken text-ink-muted border border-line font-semibold flex items-center justify-center text-xs shrink-0 tabular-nums"
          >
            5
          </div>
          <div className="text-sm leading-relaxed space-y-0.5 min-w-0">
            <p className="font-semibold text-ink-2">5. Official Acknowledgement</p>
            <p className="text-ink-muted text-xs sm:text-sm">
              Record municipal tracking or registration number when received.
            </p>
            <span className="text-xs text-ink-muted">Official proof required</span>
          </div>
        </li>
      </ol>
    </Card>
  );
};
