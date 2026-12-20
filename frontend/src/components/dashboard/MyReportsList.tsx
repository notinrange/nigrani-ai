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
    <Card className={`p-5 sm:p-6 space-y-4 ${className}`}>
      <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-line">
        <div className="flex items-center gap-2 text-ink">
          <FolderOpen className="w-4 h-4 text-ink-2 shrink-0" aria-hidden="true" />
          <h3 className="font-display font-bold text-lg">My reports</h3>
        </div>
        <span className="text-xs text-ink-muted uppercase tracking-[0.06em]">
          Saved to your account
        </span>
      </div>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 text-xs text-ink-muted py-2"
        >
          <RefreshCw
            className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0"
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
        <p className="text-sm text-ink-muted">No reports yet.</p>
      )}

      {!isLoading && reports.length > 0 && (
        <ul className="divide-y divide-line border-t border-b border-line">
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
                className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 text-sm"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="font-mono font-semibold text-ink break-all tabular-nums">
                      {report.reference}
                    </span>
                    <Badge variant="neutral" size="sm">
                      {report.status}
                    </Badge>
                  </div>
                  <p className="text-ink-2 flex items-start gap-1.5 min-w-0 break-words text-xs sm:text-sm">
                    <MapPin className="w-4 h-4 text-ink-muted shrink-0 mt-0.5" aria-hidden="true" />
                    <span>{locationParts.join(', ')}</span>
                  </p>
                  <p className="text-xs text-ink-muted font-mono tabular-nums flex items-center gap-1.5">
                    <Calendar className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>
                      {new Date(report.submitted_at).toLocaleDateString()}
                    </span>
                  </p>
                </div>

                <Button
                  type="button"
                  variant="secondary"
                  size="sm"
                  disabled={Boolean(openingReportId)}
                  isLoading={isOpeningThis}
                  onClick={() => onSelectReport(report.report_id)}
                  rightIcon={<ArrowRight className="w-4 h-4" aria-hidden="true" />}
                  className="self-start sm:self-auto shrink-0"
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
