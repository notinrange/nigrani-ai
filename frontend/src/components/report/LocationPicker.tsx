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
    <div className="bg-slate-50/80 border border-slate-200 rounded-xl p-4 space-y-3">
      <div className="flex items-start justify-between gap-3">
        <div className="space-y-0.5">
          <label className="text-sm font-semibold text-slate-800 flex items-center gap-1.5">
            <MapPin className="w-4 h-4 text-brand-600 shrink-0" aria-hidden="true" />
            <span>GPS Map Coordinates</span>
            <span className="text-xs font-normal text-slate-500">(Optional)</span>
          </label>
          <p className="text-xs text-slate-500 leading-relaxed">
            Sharing coordinates helps municipal grievance teams locate the spot accurately.
          </p>
        </div>

        {hasCoords && (
          <button
            type="button"
            onClick={handleClearLocation}
            className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors shrink-0"
            title="Remove location coordinates"
            aria-label="Remove coordinates"
          >
            <X className="w-4 h-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Action / Display */}
      {!hasCoords ? (
        <div className="pt-1 space-y-2.5">
          <div className="flex flex-col sm:flex-row sm:items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="sm"
              onClick={handleRequestLocation}
              isLoading={loading}
              leftIcon={<Navigation className="w-3.5 h-3.5 text-brand-600" aria-hidden="true" />}
              className="text-xs border-slate-300 shrink-0"
            >
              {loading ? 'Detecting coordinates...' : 'Fetch Current GPS Pin'}
            </Button>
            <p className="text-[11px] text-slate-500 leading-snug">
              Your approximate location (about 100 m) is looked up with OpenStreetMap to suggest your area.
            </p>
          </div>

          {/* Privacy reassurance note */}
          <div className="flex items-start gap-1.5 text-[11px] text-slate-500">
            <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0 mt-0.5" aria-hidden="true" />
            <span>GPS pin is kept private to your official grievance; it is never shared in public social drafts.</span>
          </div>
        </div>
      ) : (
        <div className="space-y-2.5">
          <div className="bg-white border border-emerald-200 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
                <Check className="w-3.5 h-3.5" aria-hidden="true" />
              </div>
              <div className="min-w-0">
                <p className="font-semibold text-slate-800">Coordinates Attached</p>
                <p className="text-slate-500 text-[11px] font-mono break-all">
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
                className="inline-flex items-center gap-1 text-[11px] font-medium text-brand-700 hover:text-brand-800 bg-brand-50 hover:bg-brand-100 px-2 py-0.5 rounded border border-brand-200 transition-colors disabled:opacity-50"
              >
                <RefreshCw className="w-3 h-3" aria-hidden="true" />
                <span>{loading ? 'Updating…' : 'Update location'}</span>
              </button>
              <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
                Private to grievance
              </span>
            </div>
          </div>

          <p className="text-[11px] text-slate-500 leading-snug">
            Your approximate location (about 100 m) is looked up with OpenStreetMap to suggest your area.
          </p>
        </div>
      )}

      {/* Reverse-geocode lookup status */}
      {(isLookingUpArea || areaStatusMessage) && (
        <div role="status" aria-live="polite" aria-label="Location lookup status">
          {isLookingUpArea ? (
            <p className="text-xs text-slate-600">Finding your area…</p>
          ) : (
            <p className="text-xs text-slate-700 bg-white border border-slate-200 rounded-md px-2.5 py-1.5">
              {areaStatusMessage}
            </p>
          )}
        </div>
      )}

      {/* Suggestion box when existing manual fields differ */}
      {areaSuggestion && !isLookingUpArea && (
        <div className="text-xs text-slate-800 bg-brand-50/70 border border-brand-200 rounded-lg p-2.5 flex flex-wrap items-center justify-between gap-2">
          <span className="leading-snug break-words">
            Detected: <strong className="font-semibold">{areaSuggestion.label}</strong>
          </span>
          <button
            type="button"
            onClick={areaSuggestion.onApply}
            className="text-xs font-semibold text-brand-700 hover:text-brand-800 bg-white hover:bg-brand-50 px-2.5 py-1 rounded border border-brand-300 transition-colors shrink-0"
          >
            Use this
          </button>
        </div>
      )}

      {/* Reverse-geocode error */}
      {areaErrorMessage && !isLookingUpArea && (
        <p
          role="alert"
          aria-live="assertive"
          className="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-md p-2 flex items-start gap-1.5"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
          <span>{areaErrorMessage}</span>
        </p>
      )}

      {/* OpenStreetMap attribution */}
      {areaAttribution && !isLookingUpArea && (
        <p className="text-[11px] text-slate-500">{areaAttribution}</p>
      )}

      {errorMsg && (
        <p
          role="alert"
          aria-live="assertive"
          className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2 flex items-start gap-1.5"
        >
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" aria-hidden="true" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
};
