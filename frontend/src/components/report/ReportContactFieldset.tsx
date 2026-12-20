import React from 'react';
import { User, ChevronDown, ChevronUp, AlertCircle } from 'lucide-react';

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
    <div className="border border-line rounded-xl overflow-hidden bg-surface">
      <button
        type="button"
        onClick={onToggle}
        className="btn-press w-full min-h-[52px] px-4 py-3.5 sm:px-5 flex items-center justify-between text-left bg-paper-sunken hover-surface"
        aria-expanded={isOpen}
        aria-controls="optional-contact-fields"
      >
        <div className="flex items-center gap-2.5 min-w-0">
          <User className="w-4 h-4 text-ink-2 shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <span className="text-sm font-semibold text-ink">
              Contact Information
            </span>
            <span className="text-xs font-normal text-ink-muted ml-2">(Optional)</span>
          </div>
        </div>
        {isOpen ? (
          <ChevronUp className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
        ) : (
          <ChevronDown className="w-4 h-4 text-ink-muted shrink-0" aria-hidden="true" />
        )}
      </button>

      {isOpen && (
        <fieldset
          id="optional-contact-fields"
          className="animate-panel-enter p-4 sm:p-5 border-t border-line space-y-4 bg-surface"
        >
          <legend className="sr-only">Optional Contact Information</legend>
          <p className="text-xs text-ink-muted leading-relaxed">
            You can submit anonymously. Providing contact details is optional and helpful if officials need to call you for directions.
          </p>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="min-w-0">
              <label htmlFor="contact-name" className="block text-sm font-medium text-ink-2 mb-1.5">
                Your Name (Optional)
              </label>
              <input
                id="contact-name"
                type="text"
                autoComplete="name"
                value={contactName}
                onChange={(e) => onContactNameChange(e.target.value)}
                placeholder="e.g., Resident"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border border-line-strong bg-surface text-ink placeholder:text-ink-muted/70"
              />
            </div>

            <div className="min-w-0">
              <label htmlFor="contact-phone" className="block text-sm font-medium text-ink-2 mb-1.5">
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
                className={`w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink placeholder:text-ink-muted/70 ${
                  errors.contact_phone ? 'border-danger bg-danger-soft/40' : 'border-line-strong'
                }`}
              />
              {errors.contact_phone && (
                <p id="contact-phone-error" role="alert" className="text-xs text-danger mt-1.5 flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.contact_phone}</span>
                </p>
              )}
            </div>
          </div>

          <div className="min-w-0">
            <label htmlFor="contact-email" className="block text-sm font-medium text-ink-2 mb-1.5">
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
              className={`w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink placeholder:text-ink-muted/70 ${
                errors.contact_email ? 'border-danger bg-danger-soft/40' : 'border-line-strong'
              }`}
            />
            {errors.contact_email && (
              <p id="contact-email-error" role="alert" className="text-xs text-danger mt-1.5 flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.contact_email}</span>
              </p>
            )}
          </div>

          <div className="pt-3 border-t border-line flex items-start gap-3">
            <input
              id="include-contact-toggle"
              type="checkbox"
              checked={includeContactInComplaint}
              onChange={(e) => onIncludeContactChange(e.target.checked)}
              className="mt-1 h-4 w-4 rounded border-line-strong accent-ink shrink-0"
            />
            <label htmlFor="include-contact-toggle" className="text-sm text-ink-2 cursor-pointer min-w-0">
              <span className="font-semibold block text-ink">
                Include my contact details in the generated official complaint
              </span>
              <span className="text-xs text-ink-muted block mt-0.5 leading-relaxed">
                Default is off. If enabled, officials can see your contact info to coordinate verification. Your details will never be used in public social drafts.
              </span>
            </label>
          </div>
        </fieldset>
      )}
    </div>
  );
};
