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

  // Update preview when file changes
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
    <div className="space-y-2">
      <label className="block text-sm font-semibold text-slate-800">
        Incident Evidence Photograph <span className="text-rose-500">*</span>
      </label>

      {/* Hidden native input */}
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
        /* Upload Dropzone */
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
          className={`border-2 border-dashed rounded-xl p-6 sm:p-8 text-center cursor-pointer transition-all focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500 focus-visible:ring-offset-2 select-none ${
            dragOver
              ? 'border-brand-500 bg-brand-50/50'
              : activeError
              ? 'border-rose-300 bg-rose-50/30 hover:border-rose-400'
              : 'border-slate-300 hover:border-brand-500 bg-slate-50/50 hover:bg-white'
          }`}
        >
          <div className="w-12 h-12 mx-auto mb-3 rounded-full bg-brand-50 text-brand-700 flex items-center justify-center border border-brand-100">
            <UploadCloud className="w-6 h-6" />
          </div>
          <p className="text-sm font-medium text-slate-800">
            Click to upload or drag & drop photo
          </p>
          <p id="upload-help-text" className="text-xs text-slate-500 mt-1">
            Clear photo of smoke, burning waste, or garbage pile (JPEG, PNG, WebP up to 8 MB)
          </p>
          <div className="mt-4">
            <span className="inline-flex items-center text-xs font-semibold text-brand-700 bg-white border border-slate-200 px-3 py-1.5 rounded-md shadow-2xs">
              Select Photo from Device
            </span>
          </div>
        </div>
      ) : (
        /* Image Preview Box */
        <div className="relative border border-slate-200 rounded-xl overflow-hidden bg-slate-900 group">
          <div className="aspect-video sm:aspect-2/1 w-full flex items-center justify-center overflow-hidden bg-black/40">
            <img
              src={previewUrl}
              alt="Incident evidence preview"
              className="max-h-72 w-full object-contain"
            />
          </div>

          {/* Overlay badge with file specs */}
          <div className="absolute bottom-0 inset-x-0 bg-gradient-to-t from-black/80 via-black/40 to-transparent p-3 sm:p-4 text-white flex items-center justify-between">
            <div className="flex items-center gap-2 truncate pr-2">
              <ImageIcon className="w-4 h-4 text-brand-400 shrink-0" />
              <div className="text-xs truncate">
                <p className="font-medium truncate">{file?.name}</p>
                <p className="text-slate-300 text-[11px]">
                  {file ? `${(file.size / (1024 * 1024)).toFixed(2)} MB · ${file.type.split('/')[1].toUpperCase()}` : ''}
                </p>
              </div>
            </div>

            <div className="flex items-center gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => inputRef.current?.click()}
                className="bg-white/90 text-slate-900 text-xs py-1 px-2.5 hover:bg-white"
              >
                Change
              </Button>
              <button
                type="button"
                onClick={handleRemove}
                className="p-1.5 rounded-lg bg-rose-600/90 hover:bg-rose-600 text-white transition-colors"
                aria-label="Remove uploaded image"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Error display */}
      {activeError && (
        <p className="text-xs text-rose-600 flex items-center gap-1.5 font-medium mt-1">
          <AlertCircle className="w-4 h-4 shrink-0" />
          <span>{activeError}</span>
        </p>
      )}
    </div>
  );
};
