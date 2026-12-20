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
    <div className="flex items-start gap-2.5 min-w-0">
      <ImageIcon className="w-4 h-4 text-ink-2 shrink-0 mt-1" aria-hidden="true" />
      <div className="space-y-1.5 min-w-0 flex-1">
        <div className="flex flex-wrap items-center gap-2">
          <span className="font-semibold text-ink block text-sm">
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
            className="rounded-lg border border-warning/35 bg-warning-soft p-3 max-w-xs space-y-2.5 text-xs"
          >
            <p className="text-ink leading-snug">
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
          <div className="relative">
            <img
              src={photoUrl}
              alt="Incident evidence photo"
              onError={onImageError}
              className="evidence-frame w-36 h-24 max-w-full object-cover bg-paper-sunken"
            />
            {evidence && (
              <div className="text-xs text-ink-muted mt-1.5 space-y-0.5">
                <span className="block font-mono break-words tabular-nums">
                  {evidence.mime_type.toUpperCase()} ·{' '}
                  {(evidence.size_bytes / 1024).toFixed(1)} KB
                </span>
                <a
                  href={photoUrl}
                  target="_blank"
                  rel="noreferrer noopener"
                  className="inline-flex items-center gap-1 text-ink-2 hover-underline-link underline rounded"
                >
                  <span>View full size</span>
                  <ExternalLink className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                </a>
              </div>
            )}
          </div>
        )}
      </div>
    </div>
  );
};
