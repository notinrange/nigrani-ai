import React from 'react';
import { User, ChevronDown, ChevronUp } from 'lucide-react';
import { Card } from '../common/Card';

export interface ReportContactFieldsetProps {
  isOpen: boolean;
  onToggle: () => void;
  contactName: string;
  contactPhone: string;
  contactEmail: string;
  includeContactInComplaint: boolean;
  errors: Record<string, string>;
  onContactNameChange: (value: string) => void;
  onContactPhoneChange: (value: string) => void;
  onContactEmailChange: (value: string) => void;
  onIncludeContactChange: (checked: boolean) => void;
}

export const ReportContactFieldset: React.FC<ReportContactFieldsetProps> = ({
  isOpen,
  onToggle,
  contactName,
  contactPhone,
  contactEmail,
  includeContactInComplaint,
  errors,
  onContactNameChange,
  onContactPhoneChange,
  onContactEmailChange,
  onIncludeContactChange,
}) => {
  return (
    <Card className="overflow-hidden">
      <button
        type="button"
        onClick={onToggle}
        className="w-full p-4 sm:p-5 flex items-center justify-between text-left bg-slate-50/60 hover:bg-slate-100/60 transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-inset focus-visible:ring-brand-500"
        aria-expanded={isOpen}
        aria-controls="optional-contact-fields"
      >
        <div className="flex items-center gap-2 min-w-0">
          <User className="w-4 h-4 text-slate-600 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-sm font-semibold text-slate-800">
              Contact Information
            </span>
            <span className="text-xs font-normal text-slate-500 ml-2">(Optional)</span>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-slate-500 shrink-0" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <fieldset
          id="optional-contact-fields"
          className="p-4 sm:p-6 border-t border-slate-200/80 space-y-4 bg-white"
        >
          <legend className="sr-only">Optional Contact Information</legend>
          <p className="text-xs text-slate-500">
            You can submit anonymously. Providing contact details is optional and helpful if officials need to call you for directions.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="contact-name" className="block text-xs font-medium text-slate-700 mb-1">
                Your Name (Optional)
              </label>
              <input
                id="contact-name"
                type="text"
                autoComplete="name"
                value={contactName}
                onChange={(e) => onContactNameChange(e.target.value)}
                placeholder="e.g., Resident"
                className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-brand-500"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-700 mb-1">
                Phone Number (Optional)
              </label>
              <input
                id="contact-phone"
                type="tel"
                autoComplete="tel"
                value={contactPhone}
                onChange={(e) => onContactPhoneChange(e.target.value)}
                placeholder="10-digit mobile"
                aria-invalid={Boolean(errors.contact_phone) || undefined}
                aria-describedby={errors.contact_phone ? 'contact-phone-error' : undefined}
                className={`w-full px-3 py-2 text-sm rounded-lg border ${
                  errors.contact_phone ? 'border-rose-300' : 'border-slate-300'
                } focus:border-brand-500`}
              />
              {errors.contact_phone && (
                <p id="contact-phone-error" role="alert" className="text-xs text-rose-600 mt-1">
                  {errors.contact_phone}
                </p>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <label htmlFor="contact-email" className="block text-xs font-medium text-slate-700 mb-1">
              Email Address (Optional)
            </label>
            <input
              id="contact-email"
              type="email"
              autoComplete="email"
              value={contactEmail}
              onChange={(e) => onContactEmailChange(e.target.value)}
              placeholder="name@example.com"
              aria-invalid={Boolean(errors.contact_email) || undefined}
              aria-describedby={errors.contact_email ? 'contact-email-error' : undefined}
              className={`w-full px-3 py-2 text-sm rounded-lg border ${
                errors.contact_email ? 'border-rose-300' : 'border-slate-300'
              } focus:border-brand-500`}
            />
            {errors.contact_email && (
              <p id="contact-email-error" role="alert" className="text-xs text-rose-600 mt-1">
                {errors.contact_email}
              </p>
            )}
          </div>

          {/* Include Contact in Complaint Toggle (Default OFF) */}
          <div className="pt-2 border-t border-slate-100 flex items-start gap-3">
            <input
              id="include-contact-toggle"
              type="checkbox"
              checked={includeContactInComplaint}
              onChange={(e) => onIncludeContactChange(e.target.checked)}
              className="mt-1 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
            />
            <label htmlFor="include-contact-toggle" className="text-xs text-slate-700 cursor-pointer min-w-0">
              <span className="font-semibold block text-slate-800">
                Include my contact details in the generated official complaint
              </span>
              <span className="text-slate-500 block mt-0.5">
                Default is off. If enabled, officials can see your contact info to coordinate verification. Your details will never be used in public social drafts.
              </span>
            </label>
          </div>
        </fieldset>
      )}
    </Card>
  );
};
