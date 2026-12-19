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
    <Card className="p-4 sm:p-6 border-brand-200 bg-white space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
        <div className="min-w-0">
          <span className="text-[11px] font-mono font-semibold text-slate-400 tracking-wider uppercase block">
            Report Reference
          </span>
          <span className="text-xl sm:text-2xl font-bold font-mono text-brand-800 tracking-tight break-all">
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
              variant="outline"
              size="sm"
              onClick={onDownloadPdf}
              isLoading={isDownloadingPdf}
              leftIcon={<FileDown className="w-3.5 h-3.5 text-slate-600" aria-hidden="true" />}
              className="text-xs text-slate-700 border-slate-300"
            >
              {isDownloadingPdf ? 'Preparing PDF…' : 'Download PDF'}
            </Button>
          )}
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={onOpenRemoveConfirm}
            leftIcon={<LogOut className="w-3.5 h-3.5 text-slate-500" aria-hidden="true" />}
            className="text-xs text-slate-600 hover:text-slate-800 border-slate-300"
          >
            Remove from this device
          </Button>
        </div>
      </div>

      {pdfStatusMessage && (
        <p role="status" aria-live="polite" className="text-xs text-slate-600 -mt-2">
          {pdfStatusMessage}
        </p>
      )}
      {pdfErrorMessage && (
        <p
          role="alert"
          aria-live="assertive"
          className="text-xs text-rose-700 bg-rose-50 border border-rose-200 rounded-md px-3 py-2 -mt-2"
        >
          {pdfErrorMessage}
        </p>
      )}

      {/* Inline Confirmation for Device Removal */}
      {showRemoveConfirm && (
        <div
          role="region"
          aria-labelledby="remove-report-confirm-title"
          aria-live="polite"
          className="rounded-xl border border-amber-200 bg-amber-50/95 p-4 sm:p-5 space-y-3"
        >
          <div className="flex items-start gap-3">
            <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-xs space-y-1.5 min-w-0">
              <h4
                id="remove-report-confirm-title"
                ref={confirmHeadingRef}
                tabIndex={-1}
                className="font-semibold text-amber-900 text-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 rounded"
              >
                Remove report from this device?
              </h4>
              <p className="text-amber-800 leading-relaxed">
                This action clears your active incident session from this browser memory only.
                <strong> It does not delete your incident report or evidence from the Nigrani AI server.</strong>
              </p>
              <p className="text-amber-700 text-[11px] leading-relaxed break-words">
                Your report data remains safely stored on the server. To view or track this report again on this or another device,
                use the Look Up tool below with your Report Reference (<code className="font-mono">{reference}</code>) and secret Access Token.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2.5 pt-1">
            <Button
              type="button"
              variant="danger"
              size="sm"
              onClick={onConfirmRemove}
              className="text-xs"
            >
              Confirm Removal
            </Button>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onCancelRemoveConfirm}
              className="text-xs"
            >
              Cancel
            </Button>
          </div>
        </div>
      )}

      {/* Incident Details Summary Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
        <div className="space-y-2.5 min-w-0">
          <div className="flex items-start gap-2 min-w-0">
            <MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 break-words">
              <span className="font-semibold text-slate-800 block">Incident Location</span>
              <span className="text-slate-600">{locality}</span>
              {(city || stateName) && (
                <span className="text-slate-500 block text-[11px]">
                  {[city, stateName].filter(Boolean).join(', ')}
                </span>
              )}
              {landmark && (
                <span className="text-slate-500 block text-[11px]">
                  Landmark: {landmark}
                </span>
              )}
              {hasCoordinates && latitude !== null && latitude !== undefined && longitude !== null && longitude !== undefined && (
                <span className="text-[11px] font-mono text-slate-500 block mt-0.5">
                  GPS: {latitude}, {longitude}
                </span>
              )}
            </div>
          </div>

          <div className="flex items-start gap-2 min-w-0">
            <Clock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0">
              <span className="font-semibold text-slate-800 block">Submission Timestamp</span>
              <span className="text-slate-600">
                {submittedAt
                  ? `${new Date(submittedAt).toLocaleDateString()} at ${new Date(
                      submittedAt
                    ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                  : 'Recorded'}
              </span>
            </div>
          </div>
        </div>

        <div className="space-y-2.5 min-w-0">
          <div className="flex items-start gap-2 min-w-0">
            <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <div className="min-w-0 break-words">
              <span className="font-semibold text-slate-800 block">Privacy Protections</span>
              <span className="text-slate-600">
                {hasCoordinates
                  ? 'GPS pin attached (private to official grievance)'
                  : 'No GPS pin attached'}
              </span>
              <span className="text-slate-500 block text-[11px]">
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

      {/* Observation block */}
      <div className="bg-slate-50 rounded-lg p-3.5 text-xs space-y-1 border border-slate-200/80">
        <span className="font-semibold text-slate-700 block">Incident Description:</span>
        <p className="text-slate-700 leading-relaxed italic whitespace-pre-wrap break-words">
          "{description}"
        </p>
      </div>
    </Card>
  );
};
