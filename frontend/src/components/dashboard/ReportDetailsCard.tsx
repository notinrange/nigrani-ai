import React, { useEffect, useRef } from 'react';
import {
  MapPin,
  Clock,
  Lock,
  LogOut,
  AlertTriangle,
  FileDown,
} from 'lucide-react';
import { ReportEvidence, ReportStatus } from '../../types/report';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { EvidencePhoto } from './EvidencePhoto';

export interface ReportDetailsCardProps {
  reference: string;
  status?: ReportStatus | string;
  isLiveBackendData: boolean;
  locality?: string;
  landmark?: string;
  city?: string;
  stateName?: string;
  description?: string;
  submittedAt?: string;
  hasCoordinates?: boolean;
  latitude?: number | null;
  longitude?: number | null;
  photoUrl?: string;
  evidence?: ReportEvidence;
  isPhotoExpiredOrFailed: boolean;
  isRefreshingPhoto: boolean;
  showRemoveConfirm: boolean;
  onOpenRemoveConfirm: () => void;
  onCancelRemoveConfirm: () => void;
  onConfirmRemove: () => void;
  onImageError: () => void;
  onRefreshImage: () => void;
  canDownloadPdf?: boolean;
  isDownloadingPdf?: boolean;
  pdfStatusMessage?: string | null;
  pdfErrorMessage?: string | null;
  onDownloadPdf?: () => void;
}

export const ReportDetailsCard: React.FC<ReportDetailsCardProps> = ({
  reference,
  status,
  isLiveBackendData,
  locality,
  landmark,
  city,
  stateName,
  description,
  submittedAt,
  hasCoordinates,
  latitude,
  longitude,
  photoUrl,
  evidence,
  isPhotoExpiredOrFailed,
  isRefreshingPhoto,
  showRemoveConfirm,
  onOpenRemoveConfirm,
  onCancelRemoveConfirm,
  onConfirmRemove,
  onImageError,
  onRefreshImage,
  canDownloadPdf = false,
  isDownloadingPdf = false,
  pdfStatusMessage = null,
  pdfErrorMessage = null,
  onDownloadPdf,
}) => {
  const confirmHeadingRef = useRef<HTMLHeadingElement>(null);

  useEffect(() => {
    if (showRemoveConfirm) {
      confirmHeadingRef.current?.focus();
    }
  }, [showRemoveConfirm]);

  return (
    <Card className="p-5 sm:p-6 space-y-5 border-t-2 border-t-accent">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-line">
        <div className="min-w-0">
          <span className="text-xs font-medium text-ink-muted tracking-[0.06em] uppercase block">
            Report Reference
          </span>
          <span className="text-xl sm:text-2xl font-display font-bold text-ink tracking-tight break-all tabular-nums">
            {reference}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <Badge variant="success" size="md">
            Status: {status}
          </Badge>
          {isLiveBackendData && (
            <Badge variant="info" size="sm">Live Backend Data</Badge>
          )}
          {canDownloadPdf && onDownloadPdf && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onDownloadPdf}
              isLoading={isDownloadingPdf}
              leftIcon={<FileDown className="w-4 h-4 text-ink-2" aria-hidden="true" />}
            >
              {isDownloadingPdf ? 'Preparing PDF…' : 'Download PDF'}
            </Button>
          )}
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={onOpenRemoveConfirm}
            leftIcon={<LogOut className="w-4 h-4 text-ink-muted" aria-hidden="true" />}
          >
            Remove from this device
          </Button>
        </div>
      </div>

      {pdfStatusMessage && (
        <p role="status" aria-live="polite" className="text-xs text-ink-2 -mt-2 animate-panel-enter">
          {pdfStatusMessage}
        </p>
      )}
      {pdfErrorMessage && (
        <p
          role="alert"
          aria-live="assertive"
          className="animate-panel-enter text-xs text-danger bg-danger-soft border border-danger/35 rounded-lg px-3 py-2 -mt-2"
        >
          {pdfErrorMessage}
        </p>
      )}

      {showRemoveConfirm && (
        <div
          role="region"
          aria-labelledby="remove-report-confirm-title"
          aria-live="polite"
          className="animate-panel-enter rounded-xl border border-warning/35 bg-warning-soft p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-warning shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs sm:text-sm space-y-1.5 min-w-0">
              <h4
                id="remove-report-confirm-title"
                ref={confirmHeadingRef}
                tabIndex={-1}
                className="font-semibold text-ink rounded"
              >
                Remove report from this device?
              </h4>
              <p className="text-ink-2 leading-relaxed">
                This action clears your active incident session from this browser memory only.
                <strong> It does not delete your incident report or evidence from the Nigrani AI server.</strong>
              </p>
              <p className="text-ink-muted text-xs leading-relaxed break-words">
                Your report data remains safely stored on the server. To view or track this report again on this or another device,
                use the Look Up tool below with your Report Reference (<code className="font-mono tabular-nums">{reference}</code>) and secret Access Token.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={onConfirmRemove}
            >
              Confirm Removal
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onCancelRemoveConfirm}
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-2 gap-5 text-sm">
        <div className="space-y-3 min-w-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <MapPin className="w-4 h-4 text-ink-2 shrink-0 mt-1" aria-hidden="true" />
            <div className="min-w-0 break-words">
              <span className="font-semibold text-ink block">Incident Location</span>
              <span className="text-ink-2">{locality}</span>
              {(city || stateName) && (
                <span className="text-ink-muted block text-xs">
                  {[city, stateName].filter(Boolean).join(', ')}
                </span>
              )}
              {landmark && (
                <span className="text-ink-muted block text-xs">
                  Landmark: {landmark}
                </span>
              )}
              {hasCoordinates && latitude !== null && latitude !== undefined && longitude !== null && longitude !== undefined && (
                <span className="text-xs font-mono text-ink-muted block mt-0.5 tabular-nums">
                  GPS: {latitude}, {longitude}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2.5 min-w-0">
            <Clock className="w-4 h-4 text-ink-muted shrink-0 mt-1" aria-hidden="true" />
            <div className="min-w-0">
              <span className="font-semibold text-ink block">Submission Timestamp</span>
              <span className="text-ink-2 tabular-nums">
                {submittedAt
                  ? `${new Date(submittedAt).toLocaleDateString()} at ${new Date(
                      submittedAt
                    ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Recorded'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-3 min-w-0">
          <div className="flex items-start gap-2.5 min-w-0">
            <Lock className="w-4 h-4 text-success shrink-0 mt-1" aria-hidden="true" />
            <div className="min-w-0 break-words">
              <span className="font-semibold text-ink block">Privacy Protections</span>
              <span className="text-ink-2">
                {hasCoordinates
                  ? 'GPS pin attached (private to official grievance)'
                  : 'No GPS pin attached'}
              </span>
              <span className="text-ink-muted block text-xs">
                Evidence stored in private bucket · Omitted from public feeds
              </span>
            </div>
          </div>

          {photoUrl && (
            <EvidencePhoto
              photoUrl={photoUrl}
              evidence={evidence}
              isExpiredOrFailed={isPhotoExpiredOrFailed}
              isRefreshing={isRefreshingPhoto}
              onImageError={onImageError}
              onRefreshImage={onRefreshImage}
            />
          )}
        </div>
      </div>

      <div className="bg-paper-sunken rounded-lg p-4 text-sm space-y-1 border border-line">
        <span className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted block">
          Incident Description
        </span>
        <p className="text-ink leading-relaxed whitespace-pre-wrap break-words">
          &ldquo;{description}&rdquo;
        </p>
      </div>
    </Card>
  );
};
