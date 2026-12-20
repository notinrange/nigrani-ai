import React from 'react';
import { AlertCircle } from 'lucide-react';

export interface ReportConsentFieldsetProps {
  checked: boolean;
  error?: string;
  onChange: (checked: boolean) => void;
}

export const ReportConsentFieldset: React.FC<ReportConsentFieldsetProps> = ({
  checked,
  error,
  onChange,
}) => {
  return (
    <div
      className={`p-4 sm:p-5 rounded-xl border transition-colors ${
        error
          ? 'border-danger bg-danger-soft'
          : checked
          ? 'border-accent bg-accent-soft'
          : 'border-line-strong bg-surface'
      }`}
    >
      <fieldset>
        <legend className="sr-only">AI Advisory Processing Consent</legend>
        <div className="flex items-start gap-3">
          <input
            id="ai-processing-consent"
            type="checkbox"
            checked={checked}
            onChange={(e) => onChange(e.target.checked)}
            className="mt-1 h-4 w-4 rounded border-line-strong accent-ink shrink-0"
            aria-required="true"
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? 'consent-error' : undefined}
          />
          <label
            htmlFor="ai-processing-consent"
            className="text-sm text-ink-2 leading-relaxed cursor-pointer select-none min-w-0"
          >
            <span className="font-semibold text-ink block mb-1">
              AI Advisory Processing Consent <span className="text-danger" aria-hidden="true">*</span>
            </span>
            <span className="text-xs sm:text-sm">
              I consent to Nigrani AI analyzing this photo and description using AI to categorize the incident and draft grievance text. I understand that AI observations are advisory, require my manual verification, and do not constitute an official government complaint until I review and send it.
            </span>
          </label>
        </div>

        {error && (
          <p
            id="consent-error"
            role="alert"
            className="text-xs text-danger mt-2.5 font-medium flex items-center gap-1.5 pl-7"
          >
            <AlertCircle className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </fieldset>
    </div>
  );
};
