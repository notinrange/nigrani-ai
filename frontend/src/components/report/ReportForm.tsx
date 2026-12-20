import React, { useEffect, useRef, useState } from 'react';
import {
  ShieldCheck,
  Send,
  Check,
  Lock,
  AlertCircle,
} from 'lucide-react';
import { CreateReportFormData, CreateReportResponse } from '../../types/report';
import {
  ALL_INDIAN_STATES,
  JurisdictionState,
  ReverseGeocodeResponse,
  getStateName,
} from '../../types/jurisdiction';
import { getJurisdictions, getReverseGeocode, submitReport } from '../../services/api';
import { ImageUpload } from './ImageUpload';
import { LocationPicker } from './LocationPicker';
import { ReportSuccessCard } from './ReportSuccessCard';
import { ReportContactFieldset } from './ReportContactFieldset';
import { ReportConsentFieldset } from './ReportConsentFieldset';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

interface ReportFormProps {
  onSuccess: (response: CreateReportResponse) => void;
  onNavigateToDashboard: () => void;
}

interface PendingAreaSuggestion {
  state_code: string;
  city: string;
  locality: string;
  label: string;
}

const GEO_MANUAL_FALLBACK_MSG = "Couldn't look up your area. Please type it in.";
const GEO_OUTSIDE_INDIA_MSG =
  'This location seems to be outside India. Please choose your state manually.';
const GEO_FILLED_MSG = 'Filled from your location — please check';

export const ReportForm: React.FC<ReportFormProps> = ({
  onSuccess,
  onNavigateToDashboard,
}) => {
  const [formData, setFormData] = useState<CreateReportFormData>({
    image: null,
    description: '',
    locality: '',
    landmark: '',
    state_code: '',
    city: '',
    latitude: null,
    longitude: null,
    contact_name: '',
    contact_email: '',
    contact_phone: '',
    include_contact_in_complaint: false,
    consent_ai_processing: false,
  });

  const [coveredStates, setCoveredStates] = useState<JurisdictionState[]>([]);
  const [contactSectionOpen, setContactSectionOpen] = useState(false);
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [submittedReport, setSubmittedReport] = useState<CreateReportResponse | null>(null);

  const formDataRef = useRef<CreateReportFormData>(formData);
  formDataRef.current = formData;
  const geoRequestSeqRef = useRef(0);
  const [isLookingUpArea, setIsLookingUpArea] = useState(false);
  const [areaStatusMessage, setAreaStatusMessage] = useState<string | null>(null);
  const [areaErrorMessage, setAreaErrorMessage] = useState<string | null>(null);
  const [areaAttribution, setAreaAttribution] = useState<string | null>(null);
  const [pendingAreaSuggestion, setPendingAreaSuggestion] =
    useState<PendingAreaSuggestion | null>(null);

  useEffect(() => {
    return () => {
      geoRequestSeqRef.current += 1;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    getJurisdictions()
      .then((res) => {
        if (!cancelled && Array.isArray(res?.states)) {
          setCoveredStates(res.states);
        }
      })
      .catch(() => {
        // Fallback silently: full static list of Indian states/UTs remains available.
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const coveredCodeSet = new Set(coveredStates.map((s) => s.code.toUpperCase()));
  const coveredStateOptions = ALL_INDIAN_STATES.filter((s) =>
    coveredCodeSet.has(s.code)
  );
  const otherStateOptions = ALL_INDIAN_STATES.filter(
    (s) => !coveredCodeSet.has(s.code)
  );
  const selectedCoveredState = coveredStates.find(
    (s) => s.code.toUpperCase() === formData.state_code.toUpperCase()
  );
  const citySuggestions = selectedCoveredState?.cities ?? [];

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

    if (formData.city.trim().length > 100) {
      newErrors.city = 'City name must be 100 characters or fewer.';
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

  const clearAreaLookupState = () => {
    geoRequestSeqRef.current += 1;
    setIsLookingUpArea(false);
    setAreaStatusMessage(null);
    setAreaErrorMessage(null);
    setAreaAttribution(null);
    setPendingAreaSuggestion(null);
  };

  const applyReverseGeocodeResult = (res: ReverseGeocodeResponse) => {
    setAreaAttribution(res.attribution || null);

    if (!res.in_india) {
      setPendingAreaSuggestion(null);
      setAreaStatusMessage(GEO_OUTSIDE_INDIA_MSG);
      return;
    }

    const rawStateCode = res.state_code ? res.state_code.trim().toUpperCase() : '';
    const validStateCode = rawStateCode && getStateName(rawStateCode) ? rawStateCode : '';
    const detectedCity = (res.city || '').trim();
    const detectedLocality = (res.locality || '').trim();

    const current = formDataRef.current;
    const nextFields: Partial<CreateReportFormData> = {};
    let filledAny = false;
    let hasDifference = false;

    if (validStateCode) {
      if (!current.state_code.trim()) {
        nextFields.state_code = validStateCode;
        filledAny = true;
      } else if (current.state_code.trim().toUpperCase() !== validStateCode) {
        hasDifference = true;
      }
    }

    if (detectedCity) {
      if (!current.city.trim()) {
        nextFields.city = detectedCity;
        filledAny = true;
      } else if (current.city.trim().toLowerCase() !== detectedCity.toLowerCase()) {
        hasDifference = true;
      }
    }

    if (detectedLocality) {
      if (!current.locality.trim()) {
        nextFields.locality = detectedLocality;
        filledAny = true;
      } else if (current.locality.trim().toLowerCase() !== detectedLocality.toLowerCase()) {
        hasDifference = true;
      }
    }

    if (filledAny) {
      setFormData((prev) => ({ ...prev, ...nextFields }));
      if (nextFields.locality || nextFields.city) {
        setErrors((prev) => ({
          ...prev,
          ...(nextFields.locality ? { locality: '' } : {}),
          ...(nextFields.city ? { city: '' } : {}),
        }));
      }
      setAreaStatusMessage(GEO_FILLED_MSG);
    } else {
      setAreaStatusMessage(null);
    }

    if (hasDifference) {
      const stateDisplay = validStateCode
        ? getStateName(validStateCode) || (res.state_name || '').trim()
        : '';
      const displayParts: string[] = [];
      if (detectedLocality) displayParts.push(detectedLocality);
      if (
        detectedCity &&
        detectedCity.toLowerCase() !== detectedLocality.toLowerCase() &&
        !detectedLocality.toLowerCase().includes(detectedCity.toLowerCase())
      ) {
        displayParts.push(detectedCity);
      }
      const placeText = displayParts.join(', ');
      const label = [placeText, stateDisplay].filter(Boolean).join(' · ');

      if (label) {
        setPendingAreaSuggestion({
          state_code: validStateCode,
          city: detectedCity,
          locality: detectedLocality,
          label,
        });
      } else {
        setPendingAreaSuggestion(null);
      }
    } else {
      setPendingAreaSuggestion(null);
    }
  };

  const handleLocationChange = (lat: number | null, lng: number | null) => {
    setFormData((prev) => ({ ...prev, latitude: lat, longitude: lng }));

    if (lat === null || lng === null) {
      clearAreaLookupState();
      return;
    }

    const seq = ++geoRequestSeqRef.current;
    setIsLookingUpArea(true);
    setAreaStatusMessage(null);
    setAreaErrorMessage(null);
    setAreaAttribution(null);
    setPendingAreaSuggestion(null);

    getReverseGeocode(lat, lng)
      .then((res) => {
        if (seq !== geoRequestSeqRef.current) return;
        setIsLookingUpArea(false);
        applyReverseGeocodeResult(res);
      })
      .catch(() => {
        if (seq !== geoRequestSeqRef.current) return;
        setIsLookingUpArea(false);
        setAreaStatusMessage(null);
        setPendingAreaSuggestion(null);
        setAreaErrorMessage(GEO_MANUAL_FALLBACK_MSG);
      });
  };

  const handleApplyAreaSuggestion = () => {
    if (!pendingAreaSuggestion) return;
    setFormData((prev) => ({
      ...prev,
      ...(pendingAreaSuggestion.state_code
        ? { state_code: pendingAreaSuggestion.state_code }
        : {}),
      ...(pendingAreaSuggestion.city ? { city: pendingAreaSuggestion.city } : {}),
      ...(pendingAreaSuggestion.locality
        ? { locality: pendingAreaSuggestion.locality }
        : {}),
    }));
    if (pendingAreaSuggestion.locality || pendingAreaSuggestion.city) {
      setErrors((prev) => ({
        ...prev,
        ...(pendingAreaSuggestion.locality ? { locality: '' } : {}),
        ...(pendingAreaSuggestion.city ? { city: '' } : {}),
      }));
    }
    setPendingAreaSuggestion(null);
    setAreaStatusMessage(GEO_FILLED_MSG);
  };

  const handleResetForm = () => {
    clearAreaLookupState();
    setFormData({
      image: null,
      description: '',
      locality: '',
      landmark: '',
      state_code: '',
      city: '',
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
  };

  // SUCCESS CONFIRMATION STATE
  if (submittedReport) {
    return (
      <ReportSuccessCard
        report={submittedReport}
        onNavigateToDashboard={onNavigateToDashboard}
        onSubmitAnother={handleResetForm}
      />
    );
  }

  // Step completion indicators
  const isStep1Complete = !!formData.image && formData.description.trim().length >= 10;
  const isStep2Complete = formData.locality.trim().length > 0;
  const isStep3Complete = formData.consent_ai_processing;

  // ACTIVE INTAKE FORM
  return (
    <div className="max-w-2xl mx-auto px-4 py-10 sm:py-14 animate-fade-in">
      {/* Form Page Header */}
      <div className="mb-8 space-y-2">
        <p className="text-xs font-medium uppercase tracking-[0.06em] text-ink-muted">
          Report Intake · 3-Step Reporting Process
        </p>
        <h1 className="font-display font-bold text-[2rem] leading-[1.15] tracking-[-0.015em] text-ink">
          Report Environmental Incident
        </h1>
        <p className="text-sm sm:text-base text-ink-2 leading-relaxed">
          Document visible smoke, open waste burning, or garbage accumulation.
        </p>
      </div>

      {/* EXPLICIT 3-STEP REPORT PROGRESS INDICATOR */}
      <nav aria-label="Report progress" className="mb-8">
        <ol className="grid grid-cols-3 gap-2 sm:gap-3 border-t border-b border-line py-4">
          {/* Step 1: Evidence & Observation */}
          <li className="flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-2.5 text-center sm:text-left min-w-0">
            <div
              aria-hidden="true"
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums border ${
                isStep1Complete
                  ? 'bg-success-soft border-success text-success'
                  : 'bg-accent border-accent text-on-accent'
              }`}
            >
              {isStep1Complete ? <Check className="w-4 h-4" /> : '1'}
            </div>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.06em] text-ink-muted">Step 1</p>
              <p className="text-xs sm:text-sm font-medium text-ink leading-tight break-words">
                Evidence &amp; Observation
              </p>
            </div>
          </li>

          {/* Step 2: Location & Contact */}
          <li className="flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-2.5 text-center sm:text-left min-w-0">
            <div
              aria-hidden="true"
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums border ${
                isStep2Complete
                  ? 'bg-success-soft border-success text-success'
                  : isStep1Complete
                  ? 'bg-accent border-accent text-on-accent'
                  : 'bg-paper-sunken border-line-strong text-ink-muted'
              }`}
            >
              {isStep2Complete ? <Check className="w-4 h-4" /> : '2'}
            </div>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.06em] text-ink-muted">Step 2</p>
              <p className="text-xs sm:text-sm font-medium text-ink leading-tight break-words">
                Location &amp; Contact
              </p>
            </div>
          </li>

          {/* Step 3: Review & Submit */}
          <li className="flex flex-col sm:flex-row items-center sm:items-start gap-2 sm:gap-2.5 text-center sm:text-left min-w-0">
            <div
              aria-hidden="true"
              className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-semibold shrink-0 tabular-nums border ${
                isStep3Complete
                  ? 'bg-success-soft border-success text-success'
                  : isStep2Complete
                  ? 'bg-accent border-accent text-on-accent'
                  : 'bg-paper-sunken border-line-strong text-ink-muted'
              }`}
            >
              {isStep3Complete ? <Check className="w-4 h-4" /> : '3'}
            </div>
            <div className="min-w-0">
              <p className="text-xs uppercase tracking-[0.06em] text-ink-muted">Step 3</p>
              <p className="text-xs sm:text-sm font-medium text-ink leading-tight break-words">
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
          className="mb-8"
        >
          {submitError}
        </Alert>
      )}

      <form
        onSubmit={handleSubmit}
        noValidate
        aria-busy={isSubmitting}
        className="bg-surface border border-line border-t-2 border-t-accent rounded-xl p-5 sm:p-8 space-y-10"
      >
        <span className="sr-only" role="status" aria-live="polite">
          {isSubmitting ? 'Registering incident report, please wait.' : ''}
        </span>

        {/* STEP 1: EVIDENCE & OBSERVATION */}
        <section className="space-y-6">
          <div className="flex items-baseline gap-3 pb-3 border-b border-line">
            <span aria-hidden="true" className="font-display text-2xl font-bold text-accent tabular-nums">
              01
            </span>
            <h2 className="font-display font-bold text-2xl leading-[1.25] text-ink">
              Step 1: Evidence &amp; Observation
            </h2>
          </div>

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

          <div className="pt-2">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-1.5">
              <label
                htmlFor="incident-description"
                className="block text-sm font-semibold text-ink"
              >
                What did you observe? <span className="text-danger" aria-hidden="true">*</span>
              </label>
              <span
                className={`text-xs font-mono tabular-nums ${
                  formData.description.length > 2000
                    ? 'text-danger font-semibold'
                    : 'text-ink-muted'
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
              className={`w-full px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink placeholder:text-ink-muted/70 transition-colors ${
                errors.description
                  ? 'border-danger bg-danger-soft/40'
                  : 'border-line-strong'
              }`}
              aria-required="true"
              aria-invalid={!!errors.description}
              aria-describedby={errors.description ? 'desc-error' : 'desc-helper-text'}
            />

            {errors.description ? (
              <p id="desc-error" role="alert" className="text-xs text-danger mt-1.5 font-medium flex items-center gap-1.5">
                <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                <span>{errors.description}</span>
              </p>
            ) : (
              <p id="desc-helper-text" className="text-xs text-ink-muted mt-1.5 leading-relaxed">
                State observable facts (smoke color, pile size, active flames). Avoid guessing chemical causes or culprit identities. Minimum 10 characters.
              </p>
            )}
          </div>
        </section>

        {/* STEP 2: LOCATION & CONTACT */}
        <section className="space-y-6 pt-8 border-t border-line">
          <div className="flex items-baseline gap-3 pb-3 border-b border-line">
            <span aria-hidden="true" className="font-display text-2xl font-bold text-accent tabular-nums">
              02
            </span>
            <h2 className="font-display font-bold text-2xl leading-[1.25] text-ink">
              Step 2: Location &amp; Contact
            </h2>
          </div>

          <div className="space-y-5">
            {/* Locality (Required) */}
            <div>
              <label
                htmlFor="incident-locality"
                className="block text-sm font-semibold text-ink mb-1.5"
              >
                Locality / Colony / Sector <span className="text-danger" aria-hidden="true">*</span>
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
                className={`w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink placeholder:text-ink-muted/70 transition-colors ${
                  errors.locality
                    ? 'border-danger bg-danger-soft/40'
                    : 'border-line-strong'
                }`}
                aria-required="true"
                aria-invalid={!!errors.locality}
                aria-describedby={errors.locality ? 'locality-error' : 'locality-helper-text'}
              />
              {errors.locality ? (
                <p id="locality-error" role="alert" className="text-xs text-danger mt-1.5 font-medium flex items-center gap-1.5">
                  <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>{errors.locality}</span>
                </p>
              ) : (
                <p id="locality-helper-text" className="text-xs text-ink-muted mt-1.5">
                  Neighborhood or ward name for authority jurisdiction routing.
                </p>
              )}
            </div>

            {/* State / UT & City (Optional, used for authority routing) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="min-w-0">
                <label
                  htmlFor="incident-state"
                  className="block text-sm font-semibold text-ink mb-1.5"
                >
                  State / UT <span className="text-xs font-normal text-ink-muted">(Optional)</span>
                </label>
                <select
                  id="incident-state"
                  value={formData.state_code}
                  onChange={(e) =>
                    setFormData({ ...formData, state_code: e.target.value })
                  }
                  aria-describedby="jurisdiction-helper-text"
                  className="w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border border-line-strong bg-surface text-ink"
                >
                  <option value="">Select State / UT</option>
                  {coveredStateOptions.length > 0 ? (
                    <>
                      <optgroup label="Verified contacts available">
                        {coveredStateOptions.map((st) => (
                          <option key={st.code} value={st.code}>
                            {st.name} (verified contacts available)
                          </option>
                        ))}
                      </optgroup>
                      <optgroup label="All other States / UTs">
                        {otherStateOptions.map((st) => (
                          <option key={st.code} value={st.code}>
                            {st.name}
                          </option>
                        ))}
                      </optgroup>
                    </>
                  ) : (
                    ALL_INDIAN_STATES.map((st) => (
                      <option key={st.code} value={st.code}>
                        {st.name}
                      </option>
                    ))
                  )}
                </select>
              </div>

              <div className="min-w-0">
                <label
                  htmlFor="incident-city"
                  className="block text-sm font-semibold text-ink mb-1.5"
                >
                  City <span className="text-xs font-normal text-ink-muted">(Optional)</span>
                </label>
                <input
                  id="incident-city"
                  type="text"
                  maxLength={100}
                  list="jurisdiction-city-list"
                  value={formData.city}
                  onChange={(e) => {
                    setFormData({ ...formData, city: e.target.value });
                    if (errors.city) setErrors({ ...errors, city: '' });
                  }}
                  placeholder="e.g., Ahmedabad"
                  aria-invalid={Boolean(errors.city) || undefined}
                  aria-describedby={errors.city ? 'city-error' : 'jurisdiction-helper-text'}
                  className={`w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border bg-surface text-ink placeholder:text-ink-muted/70 transition-colors ${
                    errors.city
                      ? 'border-danger bg-danger-soft/40'
                      : 'border-line-strong'
                  }`}
                />
                <datalist id="jurisdiction-city-list">
                  {citySuggestions.map((cityName) => (
                    <option key={cityName} value={cityName} />
                  ))}
                </datalist>
                {errors.city && (
                  <p id="city-error" role="alert" className="text-xs text-danger mt-1.5 font-medium flex items-center gap-1.5">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{errors.city}</span>
                  </p>
                )}
              </div>
            </div>
            <p id="jurisdiction-helper-text" className="text-xs text-ink-muted -mt-2">
              Used to suggest the right local authority. Leave empty if unsure.
            </p>

            {/* Landmark (Optional) */}
            <div>
              <label
                htmlFor="incident-landmark"
                className="block text-sm font-semibold text-ink mb-1.5"
              >
                Nearby Landmark <span className="text-xs font-normal text-ink-muted">(Optional)</span>
              </label>
              <input
                id="incident-landmark"
                type="text"
                value={formData.landmark}
                onChange={(e) => setFormData({ ...formData, landmark: e.target.value })}
                placeholder="e.g., Opp. Municipal Primary School, Behind Gali No. 4"
                className="w-full min-h-[44px] px-3.5 py-2.5 text-base rounded-lg border border-line-strong bg-surface text-ink placeholder:text-ink-muted/70"
              />
            </div>

            {/* Location Picker (Optional GPS Pin after deliberate user click) */}
            <LocationPicker
              latitude={formData.latitude}
              longitude={formData.longitude}
              onChange={handleLocationChange}
              isLookingUpArea={isLookingUpArea}
              areaStatusMessage={areaStatusMessage}
              areaErrorMessage={areaErrorMessage}
              areaAttribution={areaAttribution}
              areaSuggestion={
                pendingAreaSuggestion
                  ? {
                      label: pendingAreaSuggestion.label,
                      onApply: handleApplyAreaSuggestion,
                    }
                  : null
              }
            />
          </div>

          <ReportContactFieldset
            isOpen={contactSectionOpen}
            onToggle={() => setContactSectionOpen(!contactSectionOpen)}
            contactName={formData.contact_name}
            contactPhone={formData.contact_phone}
            contactEmail={formData.contact_email}
            includeContactInComplaint={formData.include_contact_in_complaint}
            errors={errors}
            onContactNameChange={(value) => setFormData({ ...formData, contact_name: value })}
            onContactPhoneChange={(value) => {
              setFormData({ ...formData, contact_phone: value });
              if (errors.contact_phone) setErrors({ ...errors, contact_phone: '' });
            }}
            onContactEmailChange={(value) => {
              setFormData({ ...formData, contact_email: value });
              if (errors.contact_email) setErrors({ ...errors, contact_email: '' });
            }}
            onIncludeContactChange={(checked) =>
              setFormData({ ...formData, include_contact_in_complaint: checked })
            }
          />
        </section>

        {/* STEP 3: REVIEW & SUBMIT */}
        <section className="space-y-5 pt-8 border-t border-line">
          <div className="flex items-baseline gap-3 pb-3 border-b border-line">
            <span aria-hidden="true" className="font-display text-2xl font-bold text-accent tabular-nums">
              03
            </span>
            <h2 className="font-display font-bold text-2xl leading-[1.25] text-ink">
              Step 3: Review &amp; Submit
            </h2>
          </div>

          <ReportConsentFieldset
            checked={formData.consent_ai_processing}
            error={errors.consent_ai_processing}
            onChange={(checked) => {
              setFormData({ ...formData, consent_ai_processing: checked });
              if (checked && errors.consent_ai_processing) {
                setErrors({ ...errors, consent_ai_processing: '' });
              }
            }}
          />

          {/* PRIVACY SUMMARY */}
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-xs text-ink-muted px-1">
            <span className="flex items-center gap-1.5">
              <Lock className="w-4 h-4 text-success shrink-0" aria-hidden="true" />
              <span>Private evidence storage</span>
            </span>
            <span className="flex items-center gap-1.5">
              <ShieldCheck className="w-4 h-4 text-ink-2 shrink-0" aria-hidden="true" />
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
              leftIcon={<Send className="w-4 h-4" aria-hidden="true" />}
              className="w-full"
            >
              {isSubmitting ? 'Registering Incident Report...' : 'Register Incident Report'}
            </Button>
          </div>
        </section>
      </form>
    </div>
  );
};
