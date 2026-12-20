import React, { useState } from 'react';
import { MapPin, Navigation, X, Check, AlertCircle, Shield, RefreshCw } from 'lucide-react';
import { Button } from '../common/Button';

export interface AreaSuggestion {
  label: string;
  onApply: () => void;
}

interface LocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number | null, lng: number | null) => void;
  isLookingUpArea?: boolean;
  areaStatusMessage?: string | null;
  areaErrorMessage?: string | null;
  areaAttribution?: string | null;
  areaSuggestion?: AreaSuggestion | null;
}

export const LocationPicker: React.FC<LocationPickerProps> = ({
  latitude,
  longitude,
  onChange,
  isLookingUpArea = false,
  areaStatusMessage = null,
  areaErrorMessage = null,
  areaAttribution = null,
  areaSuggestion = null,
}) => {
  const [loading, setLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const hasCoords = latitude !== null && longitude !== null;

  const handleRequestLocation = () => {
    setErrorMsg(null);

    if (!('geolocation' in navigator)) {
      setErrorMsg('Geolocation is not supported by your browser.');
      return;
    }

    setLoading(true);

    navigator.geolocation.getCurrentPosition(
      (position) => {
        setLoading(false);
        // Round to 5 decimal places (~1.1 meter precision)
        const lat = parseFloat(position.coords.latitude.toFixed(5));
        const lng = parseFloat(position.coords.longitude.toFixed(5));
        onChange(lat, lng);
      },
      (err) => {
        setLoading(false);
        switch (err.code) {
          case err.PERMISSION_DENIED:
            setErrorMsg('Location permission was denied. You can still submit with locality description.');
            break;
          case err.POSITION_UNAVAILABLE:
            setErrorMsg('Location information is currently unavailable.');
            break;
          case err.TIMEOUT:
            setErrorMsg('Location request timed out. Please retry or enter landmark.');
            break;
          default:
            setErrorMsg('Unable to retrieve location.');
        }
      },
      {
        enableHighAccuracy: true,
        timeout: 10000,
        maximumAge: 30000,
      }
    );
  };

  const handleClearLocation = () => {
    onChange(null, null);
    setErrorMsg(null);
  };

  return (
    <div className="bg-paper-sunken border border-line rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5 min-w-0">
          <label className="text-sm font-semibold text-ink flex flex-wrap items-center gap-1.5">
            <MapPin className="w-4 h-4 text-ink-2 shrink-0" aria-hidden="true" />
            <span>GPS Map Coordinates</span>
            <span className="text-xs font-normal text-ink-muted">(Optional)</span>
          </label>
          <p className="text-xs text-ink-muted leading-relaxed">
            Sharing coordinates helps municipal grievance teams locate the spot accurately.
          </p>
        </div>

        {hasCoords && (
          <button
            type="button"
            onClick={handleClearLocation}
            className="btn-press min-h-[36px] min-w-[36px] inline-flex items-center justify-center text-ink-muted hover-surface rounded-lg shrink-0"
            title="Remove location coordinates"
            aria-label="Remove coordinates"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {!hasCoords ? (
        <div className="pt-1 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-3">
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={handleRequestLocation}
              isLoading={loading}
              leftIcon={<Navigation className="w-4 h-4 text-ink-2" aria-hidden="true" />}
              className="shrink-0"
            >
              {loading ? 'Detecting coordinates...' : 'Fetch Current GPS Pin'}
            </Button>
            <p className="text-xs text-ink-muted leading-snug">
              Your approximate location (about 100 m) is looked up with OpenStreetMap to suggest your area.
            </p>
          </div>

          <div className="flex items-start gap-2 text-xs text-ink-muted">
            <Shield className="w-4 h-4 text-success shrink-0 mt-0.5" aria-hidden="true" />
            <span>GPS pin is kept private to your official grievance; it is never shared in public social drafts.</span>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="bg-surface border border-success/35 rounded-lg p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2.5 min-w-0">
              <div className="w-7 h-7 rounded-full bg-success-soft text-success flex items-center justify-center shrink-0">
                <Check className="w-4 h-4" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-ink">Coordinates Attached</p>
                <p className="text-ink-muted font-mono tabular-nums break-all">
                  Lat: {latitude}, Lng: {longitude}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 flex-wrap">
              <button
                type="button"
                onClick={handleRequestLocation}
                disabled={loading}
                aria-label="Refresh GPS location"
                className="btn-press min-h-[36px] inline-flex items-center gap-1.5 text-xs font-medium text-ink bg-paper-sunken hover-surface px-2.5 py-1 rounded-lg border border-line-strong disabled:opacity-50"
              >
                <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{loading ? 'Updating…' : 'Update location'}</span>
              </button>
              <span className="text-xs font-medium text-success bg-success-soft px-2.5 py-1 rounded-full border border-success/30">
                Private to grievance
              </span>
            </div>
          </div>

          <p className="text-xs text-ink-muted leading-snug">
            Your approximate location (about 100 m) is looked up with OpenStreetMap to suggest your area.
          </p>
        </div>
      )}

      {(isLookingUpArea || areaStatusMessage) && (
        <div role="status" aria-live="polite" aria-label="Location lookup status" className="animate-panel-enter">
          {isLookingUpArea ? (
            <p className="text-xs text-ink-2">Finding your area…</p>
          ) : (
            <p className="text-xs text-ink bg-surface border border-line rounded-lg px-3 py-2">
              {areaStatusMessage}
            </p>
          )}
        </div>
      )}

      {areaSuggestion && !isLookingUpArea && (
        <div className="animate-panel-enter text-xs text-ink bg-accent-soft border border-accent/45 rounded-lg p-3 flex flex-wrap items-center justify-between gap-3">
          <span className="leading-snug break-words">
            Detected: <strong className="font-semibold">{areaSuggestion.label}</strong>
          </span>
          <button
            type="button"
            onClick={areaSuggestion.onApply}
            className="btn-press min-h-[36px] text-xs font-medium text-ink bg-surface hover-surface px-3 py-1.5 rounded-lg border border-line-strong shrink-0"
          >
            Use this
          </button>
        </div>
      )}

      {areaErrorMessage && !isLookingUpArea && (
        <p
          role="alert"
          aria-live="assertive"
          className="animate-panel-enter text-xs text-warning bg-warning-soft border border-warning/35 rounded-lg p-2.5 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
          <span className="text-ink">{areaErrorMessage}</span>
        </p>
      )}

      {areaAttribution && !isLookingUpArea && (
        <p className="text-xs text-ink-muted">{areaAttribution}</p>
      )}

      {errorMsg && (
        <p
          role="alert"
          aria-live="assertive"
          className="animate-panel-enter text-xs text-ink bg-warning-soft border border-warning/35 rounded-lg p-2.5 flex items-start gap-2"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-warning" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
};
