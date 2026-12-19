import React from 'react';
import { AlertTriangle } from 'lucide-react';
import { Card } from '../common/Card';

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
    <Card
      className={`p-4 sm:p-5 border-2 transition-colors ${
        error
          ? 'border-rose-300 bg-rose-50/20'
          : checked
          ? 'border-brand-200 bg-brand-50/20'
          : 'border-slate-200 bg-white'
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
            className="mt-1 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
            aria-required="true"
            aria-invalid={Boolean(error) || undefined}
            aria-describedby={error ? 'consent-error' : undefined}
          />
          <label
            htmlFor="ai-processing-consent"
            className="text-xs text-slate-700 leading-relaxed cursor-pointer select-none min-w-0"
          >
            <span className="font-semibold text-slate-900 block mb-0.5">
              AI Advisory Processing Consent <span className="text-rose-500" aria-hidden="true">*</span>
            </span>
            <span>
              I consent to Nigrani AI analyzing this photo and description using AI to categorize the incident and draft grievance text. I understand that AI observations are advisory, require my manual verification, and do not constitute an official government complaint until I review and send it.
            </span>
          </label>
        </div>

        {error && (
          <p
            id="consent-error"
            role="alert"
            className="text-xs text-rose-600 mt-2 font-medium flex items-center gap-1.5 pl-7"
          >
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{error}</span>
          </p>
        )}
      </fieldset>
    </Card>
  );
};
