import React from 'react';
import { Image as ImageIcon, ExternalLink } from 'lucide-react';
import { ReportEvidence } from '../../types/report';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';

export interface EvidencePhotoProps {
  photoUrl: string;
  evidence?: ReportEvidence;
  isExpiredOrFailed: boolean;
  isRefreshing: boolean;
  onImageError: () => void;
  onRefreshImage: () => void;
}

export const EvidencePhoto: React.FC<EvidencePhotoProps> = ({
  photoUrl,
  evidence,
  isExpiredOrFailed,
  isRefreshing,
  onImageError,
  onRefreshImage,
}) => {
  return (
    <div className="flex items-start gap-2 min-w-0">
      <ImageIcon className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" aria-hidden="true" />
      <div className="space-y-1.5 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-slate-800 block">
            Evidence Photograph
          </span>
          {isExpiredOrFailed && (
            <Badge variant="warning" size="sm">URL Expired</Badge>
          )}
        </div>

        {isExpiredOrFailed ? (
          <div
            role="status"
            aria-live="polite"
            className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 max-w-xs space-y-2 text-xs"
          >
            <p className="text-amber-800 text-[11px] leading-snug">
              The signed photograph link has expired (temporary private links expire after 15 minutes for citizen privacy).
            </p>
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={onRefreshImage}
              disabled={isRefreshing}
              isLoading={isRefreshing}
            >
              Refresh Image Link
            </Button>
          </div>
        ) : (
          <div className="relative group">
            <img
              src={photoUrl}
              alt="Incident evidence photo"
              onError={onImageError}
              className="w-32 h-20 max-w-full object-cover rounded-lg border border-slate-200 shadow-2xs"
            />
            {evidence && (
              <div className="text-[10px] text-slate-500 mt-1 space-y-0.5">
                <span className="block font-mono break-words">
                  {evidence.mime_type.toUpperCase()} ·{' '}
                  {(evidence.size_bytes / 1024).toFixed(1)} KB
                </span>
                <a
                  href={photoUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 text-brand-700 hover:text-brand-800 underline rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2"
                >
                  <span>View full size</span>
                  <ExternalLink className="w-3 h-3 shrink-0" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
