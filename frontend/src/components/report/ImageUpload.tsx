import React, { useRef, useState } from 'react';
import { UploadCloud, Image as ImageIcon, X, AlertCircle } from 'lucide-react';
import { Button } from '../common/Button';

interface ImageUploadProps {
  file: File | null;
  onChange: (file: File | null) => void;
  error?: string;
}

const MAX_BYTES = 8 * 1024 * 1024; // 8 MB limit per API_CONTRACT.md
const ALLOWED_TYPES = ['image/jpeg', 'image/png', 'image/webp'];

export const ImageUpload: React.FC<ImageUploadProps> = ({ file, onChange, error }) => {
  const inputRef = useRef<HTMLInputElement>(null);
  const [dragOver, setDragOver] = useState(false);
  const [clientError, setClientError] = useState<string | null>(null);
  const [previewUrl, setPreviewUrl] = useState<string | null>(null);

  React.useEffect(() => {
    if (!file) {
      setPreviewUrl(null);
      return;
    }
    const url = URL.createObjectURL(file);
    setPreviewUrl(url);
    return () => {
      URL.revokeObjectURL(url);
    };
  }, [file]);

  const validateAndSetFile = (candidate: File) => {
    setClientError(null);

    if (!ALLOWED_TYPES.includes(candidate.type)) {
      setClientError('Invalid file type. Please upload a JPEG, PNG, or WebP photo.');
      return;
    }

    if (candidate.size > MAX_BYTES) {
      const sizeMb = (candidate.size / (1024 * 1024)).toFixed(1);
      setClientError(`File size (${sizeMb} MB) exceeds the 8 MB maximum limit.`);
      return;
    }

    onChange(candidate);
  };

  const handleFileSelect = (e: React.ChangeEvent<HTMLInputElement>) => {
    const selected = e.target.files?.[0];
    if (selected) {
      validateAndSetFile(selected);
    }
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragOver(false);
    const dropped = e.dataTransfer.files?.[0];
    if (dropped) {
      validateAndSetFile(dropped);
    }
  };

  const handleRemove = (e: React.MouseEvent) => {
    e.stopPropagation();
    onChange(null);
    setClientError(null);
    if (inputRef.current) {
      inputRef.current.value = '';
    }
  };

  const activeError = clientError || error;

  return (
    <div className="space-y-2.5">
      <label className="block text-sm font-semibold text-ink">
        Incident Evidence Photograph <span className="text-danger" aria-hidden="true">*</span>
      </label>

      <input
        ref={inputRef}
        type="file"
        accept="image/jpeg,image/png,image/webp"
        onChange={handleFileSelect}
        className="hidden"
        id="incident-photo-input"
        aria-describedby="upload-help-text"
      />

      {!previewUrl ? (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragOver(true);
          }}
          onDragLeave={() => setDragOver(false)}
          onDrop={handleDrop}
          onClick={() => inputRef.current?.click()}
          role="button"
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'Enter' || e.key === ' ') {
              e.preventDefault();
              inputRef.current?.click();
            }
          }}
          className={`btn-press border-2 border-dashed rounded-xl p-6 sm:p-8 text-center cursor-pointer select-none ${
            dragOver
              ? 'border-accent bg-accent-soft'
              : activeError
              ? 'border-danger bg-danger-soft'
              : 'border-line-strong bg-surface hover-surface'
          }`}
        >
          <div className="w-12 h-12 mx-auto mb-3 rounded-lg bg-paper-sunken text-ink flex items-center justify-center border border-line">
            <UploadCloud className="w-6 h-6" aria-hidden="true" />
          </div>
          <p className="text-sm font-medium text-ink">
            Click to upload or drag &amp; drop photo
          </p>
          <p id="upload-help-text" className="text-xs text-ink-muted mt-1">
            Clear photo of smoke, burning waste, or garbage pile (JPEG, PNG, WebP up to 8 MB)
          </p>
          <div className="mt-4">
            <span className="inline-flex items-center min-h-[36px] text-xs font-medium text-ink bg-paper-sunken border border-line-strong px-3.5 py-1.5 rounded-lg">
              Select Photo from Device
            </span>
          </div>
        </div>
      ) : (
        <div className="border border-line rounded-xl overflow-hidden bg-surface">
          <div className="w-full flex items-center justify-center overflow-hidden bg-paper-sunken p-2">
            <img
              src={previewUrl}
              alt="Incident evidence preview"
              className="evidence-frame max-h-72 w-full object-contain bg-ink"
            />
          </div>

          <div className="p-3 sm:p-4 border-t border-line flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              <ImageIcon className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
              <div className="text-xs min-w-0">
                <p className="font-medium text-ink truncate">{file?.name}</p>
                <p className="text-ink-muted tabular-nums">
                  {file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB · ${file.type.split('/')[1].toUpperCase()}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2 shrink-0">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={() => inputRef.current?.click()}
              >
                Change
              </Button>
              <button
                type="button"
                onClick={handleRemove}
                className="btn-press min-h-[44px] min-w-[44px] inline-flex items-center justify-center rounded-lg border border-danger/35 bg-danger-soft text-danger"
                aria-label="Remove uploaded image"
              >
                <X className="w-4 h-4" aria-hidden="true" />
              </button>
            </div>
          </div>
        </div>
      )}

      {activeError && (
        <p role="alert" className="text-xs text-danger flex items-center gap-1.5 font-medium mt-1">
          <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>{activeError}</span>
        </p>
      )}
    </div>
  );
};
