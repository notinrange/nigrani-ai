import React, { useState } from 'react';
import { MapPin, Navigation, X, Check, AlertCircle, Shield } from 'lucide-react';
import { Button } from '../common/Button';

interface LocationPickerProps {
  latitude: number | null;
  longitude: number | null;
  onChange: (lat: number | null, lng: number | null) => void;
}

export const LocationPicker: React.FC<LocationPickerProps> = ({
  latitude,
  longitude,
  onChange,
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
            <MapPin className="w-4 h-4 text-brand-600" />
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
            className="text-slate-400 hover:text-rose-600 p-1 rounded-md transition-colors"
            title="Remove location coordinates"
            aria-label="Remove coordinates"
          >
            <X className="w-4 h-4" />
          </button>
        )}
      </div>

      {/* Action / Display */}
      {!hasCoords ? (
        <div className="pt-1">
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={handleRequestLocation}
            isLoading={loading}
            leftIcon={<Navigation className="w-3.5 h-3.5 text-brand-600" />}
            className="text-xs border-slate-300"
          >
            {loading ? 'Detecting coordinates...' : 'Fetch Current GPS Pin'}
          </Button>

          {/* Privacy reassurance note */}
          <div className="mt-2.5 flex items-center gap-1.5 text-[11px] text-slate-500">
            <Shield className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
            <span>GPS pin is kept private to your official grievance; it is never shared in public social drafts.</span>
          </div>
        </div>
      ) : (
        <div className="bg-white border border-emerald-200 rounded-lg p-2.5 flex items-center justify-between text-xs">
          <div className="flex items-center gap-2">
            <div className="w-6 h-6 rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center shrink-0">
              <Check className="w-3.5 h-3.5" />
            </div>
            <div>
              <p className="font-semibold text-slate-800">Coordinates Attached</p>
              <p className="text-slate-500 text-[11px] font-mono">
                Lat: {latitude}, Lng: {longitude}
              </p>
            </div>
          </div>
          <span className="text-[11px] font-medium text-emerald-700 bg-emerald-50 px-2 py-0.5 rounded border border-emerald-100">
            Private to grievance
          </span>
        </div>
      )}

      {errorMsg && (
        <p className="text-xs text-amber-700 bg-amber-50 border border-amber-200 rounded-md p-2 flex items-start gap-1.5">
          <AlertCircle className="w-3.5 h-3.5 shrink-0 mt-0.5 text-amber-600" />
          <span>{errorMsg}</span>
        </p>
      )}
    </div>
  );
};
