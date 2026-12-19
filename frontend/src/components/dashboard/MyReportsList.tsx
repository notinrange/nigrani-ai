import React, { useEffect, useState } from 'react';
import { FolderOpen, RefreshCw, MapPin, Calendar, ArrowRight } from 'lucide-react';
import { MyReportSummary } from '../../types/report';
import { ApiError, getMyReports } from '../../services/api';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

export interface MyReportsListProps {
  onSelectReport: (reportId: string) => void;
  openingReportId?: string | null;
  openError?: string | null;
  onDismissOpenError?: () => void;
  refreshTrigger?: number;
  className?: string;
}

export const MyReportsList: React.FC<MyReportsListProps> = ({
  onSelectReport,
  openingReportId = null,
  openError = null,
  onDismissOpenError,
  refreshTrigger = 0,
  className = '',
}) => {
  const [reports, setReports] = useState<MyReportSummary[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [loadError, setLoadError] = useState<string | null>(null);

  useEffect(() => {
    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);

    getMyReports()
      .then((res) => {
        if (!cancelled) {
          setReports(res.reports);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : err instanceof Error
              ? err.message
              : 'Unable to load your saved reports right now.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [refreshTrigger]);

  return (
    <Card className={`p-4 sm:p-6 bg-white border-brand-200/80 space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100">
        <div className="flex items-center gap-2 text-slate-900 font-semibold text-sm">
          <FolderOpen className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
          <h3>My reports</h3>
        </div>
        <span className="text-[11px] text-slate-500 font-mono">
          Saved to your account
        </span>
      </div>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 text-xs text-slate-600 py-2"
        >
          <RefreshCw
            className="w-3.5 h-3.5 animate-spin motion-reduce:animate-none shrink-0"
            aria-hidden="true"
          />
          <span>Loading your reports...</span>
        </div>
      )}

      {loadError && (
        <Alert type="error" title="Could Not Load My Reports" className="text-xs">
          <p>{loadError}</p>
        </Alert>
      )}

      {openError && (
        <Alert
          type="error"
          title="Could Not Open Report"
          onDismiss={onDismissOpenError}
          className="text-xs"
        >
          <p>{openError}</p>
        </Alert>
      )}

      {!isLoading && !loadError && reports.length === 0 && (
        <p className="text-xs text-slate-500">No reports yet.</p>
      )}

      {!isLoading && reports.length > 0 && (
        <ul className="space-y-2.5">
          {reports.map((report) => {
            const locationParts = [
              report.locality,
              report.city,
              report.state_name,
            ].filter(Boolean);
            const isOpeningThis = openingReportId === report.report_id;

            return (
              <li
                key={report.report_id}
                className="rounded-xl border border-slate-200 bg-slate-50/60 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-xs"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-bold text-brand-800 break-all">
                      {report.reference}
                    </span>
                    <Badge variant="neutral" size="sm">
                      {report.status}
                    </Badge>
                  </div>
                  <p className="text-slate-700 flex items-start gap-1.5 min-w-0 break-words">
                    <MapPin className="w-3.5 h-3.5 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{locationParts.join(', ')}</span>
                  </p>
                  <p className="text-[11px] text-slate-500 font-mono flex items-center gap-1.5">
                    <Calendar className="w-3 h-3 shrink-0" aria-hidden="true" />
                    <span>
                      {new Date(report.submitted_at).toLocaleDateString()}
                    </span>
                  </p>
                </div>

                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  disabled={Boolean(openingReportId)}
                  isLoading={isOpeningThis}
                  onClick={() => onSelectReport(report.report_id)}
                  rightIcon={<ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />}
                  className="text-xs self-start sm:self-auto shrink-0"
                >
                  {isOpeningThis ? 'Opening...' : 'Open report'}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};
