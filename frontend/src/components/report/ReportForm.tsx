import React, { useState } from 'react';
import {
  FileText,
  MapPin,
  User,
  ShieldCheck,
  Send,
  AlertTriangle,
  CheckCircle2,
  Check,
  Lock,
  ChevronDown,
  ChevronUp,
  Copy,
  Download,
} from 'lucide-react';
import { CreateReportFormData, CreateReportResponse } from '../../types/report';
import { submitReport } from '../../services/api';
import { ImageUpload } from './ImageUpload';
import { LocationPicker } from './LocationPicker';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';

interface ReportFormProps {
  onSuccess: (response: CreateReportResponse) => void;
  onNavigateToDashboard: () => void;
}

export const ReportForm: React.FC<ReportFormProps> = ({
  onSuccess,
  onNavigateToDashboard,
}) => {
  const [formData, setFormData] = useState<CreateReportFormData>({
    image: null,
    description: '',
    locality: '',
    landmark: '',
    latitude: null,
    longitude: null,
    contact_name: '',
    contact_email: '',
    contact_phone: '',
    include_contact_in_complaint: false,
    consent_ai_processing: false,
  });

  const [contactSectionOpen, setContactSectionOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<CreateReportResponse | null>(null);
  const [copiedCredentials, setCopiedCredentials] = useState(false);

  const handleCopyCredentials = async () => {
    if (!submittedReport) return;
    const text = [
      `Nigrani AI Report Credentials:`,
      `Reference: ${submittedReport.reference}`,
      `Access Token: ${submittedReport.access_token || '(Replayed submission - refer to original token)'}`,
      `Status: ${submittedReport.status}`,
      `Submitted: ${submittedReport.created_at}`,
    ].join('\n');

    try {
      if (navigator.clipboard && navigator.clipboard.writeText) {
        await navigator.clipboard.writeText(text);
      } else {
        const textarea = document.createElement('textarea');
        textarea.value = text;
        document.body.appendChild(textarea);
        textarea.select();
        document.execCommand('copy');
        document.body.removeChild(textarea);
      }
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 3000);
    } catch {
      // Fallback
      setCopiedCredentials(true);
      setTimeout(() => setCopiedCredentials(false), 3000);
    }
  };

  const handleDownloadReceipt = () => {
    if (!submittedReport) return;
    const receiptContent = [
      '====================================================================',
      'NIGRANI AI — CITIZEN INCIDENT REPORT CREDENTIAL RECEIPT',
      '====================================================================',
      '',
      `Report Reference: ${submittedReport.reference}`,
      `Access Token:     ${submittedReport.access_token || '(Replayed submission - retain original token)'}`,
      `Status:           ${submittedReport.status}`,
      `Submitted At:     ${submittedReport.created_at}`,
      '',
      '--------------------------------------------------------------------',
      'IMPORTANT CITIZEN PRIVACY & SECURITY ADVICE:',
      '--------------------------------------------------------------------',
      '1. Your Access Token is required to authorize viewing your report,',
      '   private evidence photo, and grievance timeline.',
      '2. The Nigrani AI database stores only a one-way cryptographic hash',
      '   of your token; the raw token cannot be recovered if lost.',
      '3. Nigrani AI does not store raw tokens in public browser storage.',
      '4. Do not share your Access Token with untrusted parties.',
      '5. Keep this receipt file safe for your personal records.',
      '====================================================================',
    ].join('\n');

    const blob = new Blob([receiptContent], { type: 'text/plain;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `nigrani-credentials-${submittedReport.reference}.txt`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    URL.revokeObjectURL(url);
  };

  const validate = (): boolean => {
    const newErrors: Record<string, string> = {};

    if (!formData.image) {
      newErrors.image = 'Please upload a photo of the observed incident.';
    }

    const desc = formData.description.trim();
    if (!desc) {
      newErrors.description = 'Please describe what you observed.';
    } else if (desc.length < 10) {
      newErrors.description = `Description is too short (${desc.length}/10 chars minimum). Please provide more detail.`;
    } else if (desc.length > 2000) {
      newErrors.description = `Description exceeds 2000 character maximum limit (${desc.length}/2000).`;
    }

    if (!formData.locality.trim()) {
      newErrors.locality = 'Locality or sector is required (e.g., Bhalswa Dairy, North West Delhi).';
    }

    if (!formData.consent_ai_processing) {
      newErrors.consent_ai_processing = 'AI processing consent is required to proceed.';
    }

    // Optional contact format validations if entered
    if (formData.contact_email.trim()) {
      const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
      if (!emailRegex.test(formData.contact_email.trim())) {
        newErrors.contact_email = 'Please enter a valid email address.';
      }
    }

    if (formData.contact_phone.trim()) {
      const phoneDigits = formData.contact_phone.replace(/\D/g, '');
      if (phoneDigits.length < 10) {
        newErrors.contact_phone = 'Please enter a valid 10-digit mobile number.';
      }
    }

    setErrors(newErrors);
    return Object.keys(newErrors).length === 0;
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isSubmitting) return; // Prevent duplicate submissions

    setSubmitError(null);

    if (!validate()) {
      // Scroll to the first error
      window.scrollTo({ top: 120, behavior: 'smooth' });
      return;
    }

    setIsSubmitting(true);

    try {
      const res = await submitReport(formData);
      setSubmittedReport(res);
      onSuccess(res);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'An unexpected error occurred while submitting.';
      setSubmitError(msg);
      setSubmittedReport(null); // Network/HTTP failures must never show RECEIVED
      window.scrollTo({ top: 120, behavior: 'smooth' });
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleResetForm = () => {
    setFormData({
      image: null,
      description: '',
      locality: '',
      landmark: '',
      latitude: null,
      longitude: null,
      contact_name: '',
      contact_email: '',
      contact_phone: '',
      include_contact_in_complaint: false,
      consent_ai_processing: false,
    });
    setErrors({});
    setSubmittedReport(null);
    setSubmitError(null);
    setCopiedCredentials(false);
  };

  // SUCCESS CONFIRMATION STATE
  if (submittedReport) {
    return (
      <div className="max-w-2xl mx-auto px-4 py-8 sm:py-12 animate-fade-in">
        <Card className="p-6 sm:p-8 text-center space-y-6 border-emerald-200 bg-white">
          <div className="w-16 h-16 mx-auto rounded-full bg-emerald-100 text-emerald-700 flex items-center justify-center border-4 border-emerald-50">
            <CheckCircle2 className="w-8 h-8" />
          </div>

          <div className="space-y-2">
            <div className="inline-block">
              <Badge variant="success" size="md">Status: {submittedReport.status}</Badge>
            </div>
            <h2 className="text-2xl font-bold text-slate-900">Incident Report Received</h2>
            <p className="text-sm text-slate-600 max-w-md mx-auto">
              Your observation and evidence photograph have been securely registered.
            </p>
          </div>

          {/* Confidential credentials card with Reference & Access Token */}
          <div className="bg-slate-50 border border-slate-200 rounded-xl p-4 sm:p-5 max-w-md mx-auto space-y-3.5 text-left">
            <div className="flex items-center justify-between text-xs text-slate-500 font-medium pb-2 border-b border-slate-200">
              <span className="font-semibold text-slate-700 uppercase tracking-wider text-[11px]">
                Confidential Report Credentials
              </span>
              <span className="font-mono text-[10px] text-amber-800 bg-amber-100 px-2 py-0.5 rounded font-semibold">
                Save Securely
              </span>
            </div>

            {/* Reference */}
            <div>
              <span className="text-[11px] font-mono uppercase text-slate-500 font-semibold block mb-0.5">
                Report Reference
              </span>
              <div className="flex items-center justify-between">
                <span className="font-mono text-xl font-bold text-brand-800 tracking-wider select-all">
                  {submittedReport.reference}
                </span>
                <span className="text-xs text-slate-400 font-mono">
                  {new Date(submittedReport.created_at).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                </span>
              </div>
            </div>

            {/* Access Token */}
            {submittedReport.access_token ? (
              <div className="pt-2 border-t border-slate-200 space-y-1">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-mono uppercase text-slate-500 font-semibold block">
                    One-Time Access Token
                  </span>
                  <span className="text-[10px] text-slate-500 font-mono">Single disclosure</span>
                </div>
                <div className="p-2.5 rounded bg-white border border-slate-300 font-mono text-xs text-slate-900 break-all select-all font-semibold shadow-2xs">
                  {submittedReport.access_token}
                </div>
                <p className="text-[11px] text-slate-500 pt-0.5 leading-snug">
                  The database stores only a cryptographic hash of this token. If lost, the token cannot be retrieved or regenerated.
                </p>
              </div>
            ) : (
              <div className="pt-2 border-t border-slate-200 text-xs text-slate-500">
                <p>This submission was replayed via idempotency. Please use your original access token to track it.</p>
              </div>
            )}

            {/* Copy Credentials and Download Receipt Actions */}
            <div className="flex flex-col sm:flex-row gap-2 pt-2 border-t border-slate-200">
              <Button
                type="button"
                variant="secondary"
                size="sm"
                onClick={handleCopyCredentials}
                leftIcon={copiedCredentials ? <Check className="w-3.5 h-3.5 text-emerald-400" /> : <Copy className="w-3.5 h-3.5" />}
                className="w-full text-xs"
              >
                {copiedCredentials ? 'Credentials Copied!' : 'Copy Credentials'}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={handleDownloadReceipt}
                leftIcon={<Download className="w-3.5 h-3.5 text-slate-600" />}
                className="w-full text-xs"
              >
                Download Receipt (.txt)
              </Button>
            </div>
          </div>

          {/* Transparent civic guidance */}
          <div className="bg-amber-50/70 border border-amber-200 rounded-lg p-3.5 text-xs text-amber-900 text-left max-w-md mx-auto flex items-start gap-2.5">
            <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
            <div className="leading-relaxed">
              <strong>Next Step:</strong> Nigrani AI can generate an advisory AI assessment and a structured grievance draft. Remember, drafts are not automatically sent to authorities until you manually review and submit them.
            </div>
          </div>

          {/* Actions */}
          <div className="flex flex-col sm:flex-row gap-3 justify-center pt-2 max-w-md mx-auto">
            <Button
              type="button"
              variant="primary"
              size="lg"
              onClick={onNavigateToDashboard}
              className="w-full sm:w-auto"
            >
              Track in My Report Dashboard
            </Button>
            <Button
              type="button"
              variant="outline"
              size="lg"
              onClick={handleResetForm}
              className="w-full sm:w-auto text-slate-700"
            >
              Submit Another Report
            </Button>
          </div>
        </Card>
      </div>
    );
  }

  // Step completion indicators
  const isStep1Complete = !!formData.image && formData.description.trim().length >= 10;
  const isStep2Complete = formData.locality.trim().length > 0;
  const isStep3Complete = formData.consent_ai_processing;

  // ACTIVE INTAKE FORM
  return (
    <div className="max-w-2xl mx-auto px-4 py-6 sm:py-10">
      {/* Form Page Header */}
      <div className="mb-6 space-y-1.5">
        <div className="flex items-center gap-2">
          <Badge variant="brand" size="sm">Report Intake</Badge>
          <span className="text-xs text-slate-500">3-Step Reporting Process</span>
        </div>
        <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
          Report Environmental Incident
        </h1>
        <p className="text-sm text-slate-600">
          Document visible smoke, open waste burning, or garbage accumulation in Delhi/NCR.
        </p>
      </div>

      {/* EXPLICIT 3-STEP REPORT PROGRESS INDICATOR */}
      <nav aria-label="Report progress" className="mb-8">
        <ol className="grid grid-cols-3 gap-2 sm:gap-3">
          {/* Step 1: Evidence & Observation */}
          <li
            className={`p-3 rounded-xl border flex flex-col sm:flex-row items-center sm:items-start gap-2.5 text-center sm:text-left transition-colors ${
              isStep1Complete
                ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                : 'bg-white border-brand-300 shadow-2xs text-slate-900'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                isStep1Complete
                  ? 'bg-emerald-600 text-white'
                  : 'bg-brand-600 text-white'
              }`}
            >
              {isStep1Complete ? <Check className="w-4 h-4" /> : '1'}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Step 1</p>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-tight">
                Evidence &amp; Observation
              </p>
            </div>
          </li>

          {/* Step 2: Location & Contact */}
          <li
            className={`p-3 rounded-xl border flex flex-col sm:flex-row items-center sm:items-start gap-2.5 text-center sm:text-left transition-colors ${
              isStep2Complete
                ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                : isStep1Complete
                ? 'bg-white border-brand-300 shadow-2xs text-slate-900'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                isStep2Complete
                  ? 'bg-emerald-600 text-white'
                  : isStep1Complete
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {isStep2Complete ? <Check className="w-4 h-4" /> : '2'}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Step 2</p>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-tight">
                Location &amp; Contact
              </p>
            </div>
          </li>

          {/* Step 3: Review & Submit */}
          <li
            className={`p-3 rounded-xl border flex flex-col sm:flex-row items-center sm:items-start gap-2.5 text-center sm:text-left transition-colors ${
              isStep3Complete
                ? 'bg-emerald-50/70 border-emerald-300 text-emerald-950'
                : isStep2Complete
                ? 'bg-white border-brand-300 shadow-2xs text-slate-900'
                : 'bg-slate-50 border-slate-200 text-slate-600'
            }`}
          >
            <div
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-bold shrink-0 ${
                isStep3Complete
                  ? 'bg-emerald-600 text-white'
                  : isStep2Complete
                  ? 'bg-brand-600 text-white'
                  : 'bg-slate-200 text-slate-600'
              }`}
            >
              {isStep3Complete ? <Check className="w-4 h-4" /> : '3'}
            </div>
            <div>
              <p className="text-[10px] font-bold uppercase tracking-wider text-slate-500">Step 3</p>
              <p className="text-xs sm:text-sm font-semibold text-slate-900 leading-tight">
                Review &amp; Submit
              </p>
            </div>
          </li>
        </ol>
      </nav>

      {submitError && (
        <Alert
          type={submitError.includes('passed validation') ? 'info' : 'error'}
          title={submitError.includes('passed validation') ? 'Validation Passed' : 'Submission Failed'}
          onDismiss={() => setSubmitError(null)}
          className="mb-6"
        >
          {submitError}
        </Alert>
      )}

      <form onSubmit={handleSubmit} noValidate className="space-y-6">
        {/* STEP 1: EVIDENCE & OBSERVATION */}
        <div className="space-y-4">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm tracking-tight border-b border-slate-200 pb-2">
            <span className="w-5 h-5 rounded-full bg-brand-100 text-brand-800 text-xs flex items-center justify-center font-bold">
              1
            </span>
            <h2 className="text-base font-bold text-slate-900">Step 1: Evidence &amp; Observation</h2>
          </div>

          <Card className="p-4 sm:p-6 space-y-4">
            <ImageUpload
              file={formData.image}
              onChange={(file) => {
                setFormData({ ...formData, image: file });
                if (file && errors.image) {
                  setErrors({ ...errors, image: '' });
                }
              }}
              error={errors.image}
            />
          </Card>

          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-800 font-semibold text-sm border-b border-slate-100 pb-2">
              <FileText className="w-4 h-4 text-brand-600" />
              <h3>Incident Observation</h3>
            </div>

            <div>
              <div className="flex items-center justify-between mb-1.5">
                <label
                  htmlFor="incident-description"
                  className="block text-sm font-semibold text-slate-800"
                >
                  What did you observe? <span className="text-rose-500">*</span>
                </label>
                <span
                  className={`text-xs font-mono ${
                    formData.description.length > 2000
                      ? 'text-rose-600 font-bold'
                      : formData.description.length < 10
                      ? 'text-slate-400'
                      : 'text-slate-500'
                  }`}
                >
                  {formData.description.length}/2000 chars
                </span>
              </div>

              <textarea
                id="incident-description"
                rows={4}
                value={formData.description}
                onChange={(e) => {
                  setFormData({ ...formData, description: e.target.value });
                  if (errors.description) setErrors({ ...errors, description: '' });
                }}
                placeholder="Describe the visible evidence (e.g., Heavy dark smoke rising from a burning waste dump near the vacant plot. The smoke plume has been active for ~45 minutes.)"
                className={`w-full px-3.5 py-2.5 text-sm rounded-lg border transition-colors ${
                  errors.description
                    ? 'border-rose-300 focus:border-rose-500 bg-rose-50/20'
                    : 'border-slate-300 focus:border-brand-500 focus:ring-1 focus:ring-brand-500'
                }`}
                aria-invalid={!!errors.description}
                aria-describedby="desc-helper-text"
              />

              {errors.description ? (
                <p className="text-xs text-rose-600 mt-1 font-medium">{errors.description}</p>
              ) : (
                <p id="desc-helper-text" className="text-xs text-slate-500 mt-1">
                  State observable facts (smoke color, pile size, active flames). Avoid guessing chemical causes or culprit identities. Minimum 10 characters.
                </p>
              )}
            </div>
          </Card>
        </div>

        {/* STEP 2: LOCATION & CONTACT */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm tracking-tight border-b border-slate-200 pb-2">
            <span className="w-5 h-5 rounded-full bg-brand-100 text-brand-800 text-xs flex items-center justify-center font-bold">
              2
            </span>
            <h2 className="text-base font-bold text-slate-900">Step 2: Location &amp; Contact</h2>
          </div>

          <Card className="p-4 sm:p-6 space-y-4">
            <div className="flex items-center gap-2 text-slate-800 font-semibold text-sm border-b border-slate-100 pb-2">
              <MapPin className="w-4 h-4 text-brand-600" />
              <h3>Incident Location</h3>
            </div>

            {/* Locality (Required) */}
            <div>
              <label
                htmlFor="incident-locality"
                className="block text-sm font-semibold text-slate-800 mb-1"
              >
                Locality / Colony / Sector <span className="text-rose-500">*</span>
              </label>
              <input
                id="incident-locality"
                type="text"
                value={formData.locality}
                onChange={(e) => {
                  setFormData({ ...formData, locality: e.target.value });
                  if (errors.locality) setErrors({ ...errors, locality: '' });
                }}
                placeholder="e.g., Bhalswa Dairy, North West Delhi"
                className={`w-full px-3.5 py-2.5 text-sm rounded-lg border transition-colors ${
                  errors.locality
                    ? 'border-rose-300 focus:border-rose-500 bg-rose-50/20'
                    : 'border-slate-300 focus:border-brand-500'
                }`}
                aria-invalid={!!errors.locality}
              />
              {errors.locality ? (
                <p className="text-xs text-rose-600 mt-1 font-medium">{errors.locality}</p>
              ) : (
                <p className="text-xs text-slate-500 mt-1">
                  Neighborhood or ward name for authority jurisdiction routing.
                </p>
              )}
            </div>

            {/* Landmark (Optional) */}
            <div>
              <label
                htmlFor="incident-landmark"
                className="block text-sm font-semibold text-slate-800 mb-1"
              >
                Nearby Landmark <span className="text-xs font-normal text-slate-500">(Optional)</span>
              </label>
              <input
                id="incident-landmark"
                type="text"
                value={formData.landmark}
                onChange={(e) => setFormData({ ...formData, landmark: e.target.value })}
                placeholder="e.g., Opp. Municipal Primary School, Behind Gali No. 4"
                className="w-full px-3.5 py-2.5 text-sm rounded-lg border border-slate-300 focus:border-brand-500"
              />
            </div>

            {/* Location Picker (Optional GPS Pin after deliberate user click) */}
            <LocationPicker
              latitude={formData.latitude}
              longitude={formData.longitude}
              onChange={(lat, lng) => setFormData({ ...formData, latitude: lat, longitude: lng })}
            />
          </Card>

          {/* Optional Contact Information */}
          <Card className="overflow-hidden">
            <button
              type="button"
              onClick={() => setContactSectionOpen(!contactSectionOpen)}
              className="w-full p-4 sm:p-5 flex items-center justify-between text-left bg-slate-50/60 hover:bg-slate-100/60 transition-colors"
              aria-expanded={contactSectionOpen}
            >
              <div className="flex items-center gap-2">
                <User className="w-4 h-4 text-slate-600" />
                <div>
                  <span className="text-sm font-semibold text-slate-800">
                    Contact Information
                  </span>
                  <span className="text-xs font-normal text-slate-500 ml-2">(Optional)</span>
                </div>
              </div>
              {contactSectionOpen ? (
                <ChevronUp className="w-4 h-4 text-slate-500" />
              ) : (
                <ChevronDown className="w-4 h-4 text-slate-500" />
              )}
            </button>

            {contactSectionOpen && (
              <div className="p-4 sm:p-6 border-t border-slate-200/80 space-y-4 bg-white">
                <p className="text-xs text-slate-500">
                  You can submit anonymously. Providing contact details is optional and helpful if officials need to call you for directions.
                </p>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
                  <div>
                    <label htmlFor="contact-name" className="block text-xs font-medium text-slate-700 mb-1">
                      Your Name (Optional)
                    </label>
                    <input
                      id="contact-name"
                      type="text"
                      value={formData.contact_name}
                      onChange={(e) => setFormData({ ...formData, contact_name: e.target.value })}
                      placeholder="e.g., Resident"
                      className="w-full px-3 py-2 text-sm rounded-lg border border-slate-300 focus:border-brand-500"
                    />
                  </div>

                  <div>
                    <label htmlFor="contact-phone" className="block text-xs font-medium text-slate-700 mb-1">
                      Phone Number (Optional)
                    </label>
                    <input
                      id="contact-phone"
                      type="tel"
                      value={formData.contact_phone}
                      onChange={(e) => {
                        setFormData({ ...formData, contact_phone: e.target.value });
                        if (errors.contact_phone) setErrors({ ...errors, contact_phone: '' });
                      }}
                      placeholder="10-digit mobile"
                      className={`w-full px-3 py-2 text-sm rounded-lg border ${
                        errors.contact_phone ? 'border-rose-300' : 'border-slate-300'
                      } focus:border-brand-500`}
                    />
                    {errors.contact_phone && (
                      <p className="text-xs text-rose-600 mt-1">{errors.contact_phone}</p>
                    )}
                  </div>
                </div>

                <div>
                  <label htmlFor="contact-email" className="block text-xs font-medium text-slate-700 mb-1">
                    Email Address (Optional)
                  </label>
                  <input
                    id="contact-email"
                    type="email"
                    value={formData.contact_email}
                    onChange={(e) => {
                      setFormData({ ...formData, contact_email: e.target.value });
                      if (errors.contact_email) setErrors({ ...errors, contact_email: '' });
                    }}
                    placeholder="name@example.com"
                    className={`w-full px-3 py-2 text-sm rounded-lg border ${
                      errors.contact_email ? 'border-rose-300' : 'border-slate-300'
                    } focus:border-brand-500`}
                  />
                  {errors.contact_email && (
                    <p className="text-xs text-rose-600 mt-1">{errors.contact_email}</p>
                  )}
                </div>

                {/* Include Contact in Complaint Toggle (Default OFF) */}
                <div className="pt-2 border-t border-slate-100 flex items-start gap-3">
                  <input
                    id="include-contact-toggle"
                    type="checkbox"
                    checked={formData.include_contact_in_complaint}
                    onChange={(e) =>
                      setFormData({ ...formData, include_contact_in_complaint: e.target.checked })
                    }
                    className="mt-1 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300"
                  />
                  <label htmlFor="include-contact-toggle" className="text-xs text-slate-700 cursor-pointer">
                    <span className="font-semibold block text-slate-800">
                      Include my contact details in the generated official complaint
                    </span>
                    <span className="text-slate-500 block mt-0.5">
                      Default is off. If enabled, officials can see your contact info to coordinate verification. Your details will never be used in public social drafts.
                    </span>
                  </label>
                </div>
              </div>
            )}
          </Card>
        </div>

        {/* STEP 3: REVIEW & SUBMIT */}
        <div className="space-y-4 pt-2">
          <div className="flex items-center gap-2 text-slate-800 font-bold text-sm tracking-tight border-b border-slate-200 pb-2">
            <span className="w-5 h-5 rounded-full bg-brand-100 text-brand-800 text-xs flex items-center justify-center font-bold">
              3
            </span>
            <h2 className="text-base font-bold text-slate-900">Step 3: Review &amp; Submit</h2>
          </div>

          <Card className={`p-4 sm:p-5 border-2 transition-colors ${
            errors.consent_ai_processing
              ? 'border-rose-300 bg-rose-50/20'
              : formData.consent_ai_processing
              ? 'border-brand-200 bg-brand-50/20'
              : 'border-slate-200 bg-white'
          }`}>
            <div className="flex items-start gap-3">
              <input
                id="ai-processing-consent"
                type="checkbox"
                checked={formData.consent_ai_processing}
                onChange={(e) => {
                  setFormData({ ...formData, consent_ai_processing: e.target.checked });
                  if (e.target.checked && errors.consent_ai_processing) {
                    setErrors({ ...errors, consent_ai_processing: '' });
                  }
                }}
                className="mt-1 h-4 w-4 rounded text-brand-600 focus:ring-brand-500 border-slate-300 shrink-0"
                aria-invalid={!!errors.consent_ai_processing}
              />
              <label
                htmlFor="ai-processing-consent"
                className="text-xs text-slate-700 leading-relaxed cursor-pointer select-none"
              >
                <span className="font-semibold text-slate-900 block mb-0.5">
                  AI Advisory Processing Consent <span className="text-rose-500">*</span>
                </span>
                <span>
                  I consent to Nigrani AI analyzing this photo and description using AI to categorize the incident and draft grievance text. I understand that AI observations are advisory, require my manual verification, and do not constitute an official government complaint until I review and send it.
                </span>
              </label>
            </div>

            {errors.consent_ai_processing && (
              <p className="text-xs text-rose-600 mt-2 font-medium flex items-center gap-1.5 pl-7">
                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                <span>{errors.consent_ai_processing}</span>
              </p>
            )}
          </Card>

          {/* PRIVACY BADGE SUMMARY */}
          <div className="flex items-center justify-between text-xs text-slate-500 px-1">
            <span className="flex items-center gap-1.5">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Private evidence storage</span>
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-3.5 h-3.5 text-brand-600" />
              <span>No automatic email or social posting</span>
            </span>
          </div>

          {/* SUBMIT BUTTON */}
          <div className="pt-2">
            <Button
              type="submit"
              variant="primary"
              size="lg"
              isLoading={isSubmitting}
              leftIcon={<Send className="w-4 h-4" />}
              className="w-full text-base font-semibold py-3.5 shadow-sm"
            >
              {isSubmitting ? 'Registering Incident Report...' : 'Register Incident Report'}
            </Button>
          </div>
        </div>
      </form>
    </div>
  );
};
