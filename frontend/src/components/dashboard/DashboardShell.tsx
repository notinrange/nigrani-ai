import React, { useState } from 'react';
import {
  FileText,
  MapPin,
  Clock,
  Shield,
  PlusCircle,
  Lock,
  LogOut,
  AlertTriangle,
  HelpCircle,
  Sparkles,
  CheckCircle2,
  Image as ImageIcon,
  ExternalLink,
  Calendar,
} from 'lucide-react';
import { StoredReportSession, ReportDetailResponse, ReportStatus } from '../../types/report';
import {
  getActiveReportSession,
  clearActiveReportSession,
  saveActiveReportSession,
  fetchReportByReference,
  ApiError,
  API_BASE_URL,
} from '../../services/api';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { IncidentAnalysisSection } from '../analysis/IncidentAnalysisSection';
import { IncidentAnalysisResponse } from '../../types/analysis';

interface DashboardShellProps {
  onNavigateToReport: () => void;
  activeSession: StoredReportSession | null;
  onClearSession: () => void;
}

export const DashboardShell: React.FC<DashboardShellProps> = ({
  onNavigateToReport,
  activeSession,
  onClearSession,
}) => {
  const [removedReportId, setRemovedReportId] = useState<string | null>(null);

  const rawSession = activeSession || getActiveReportSession();
  const currentSession =
    rawSession &&
    (rawSession.report_id === removedReportId || rawSession.reference === removedReportId)
      ? null
      : rawSession;

  const [lookupRef, setLookupRef] = useState(currentSession?.reference || '');
  const [lookupToken, setLookupToken] = useState(currentSession?.access_token || '');
  const [isLookingUp, setIsLookingUp] = useState(false);
  const [reportDetail, setReportDetail] = useState<ReportDetailResponse | null>(null);
  const [lookupSuccess, setLookupSuccess] = useState<string | null>(null);
  const [imageLoadError, setImageLoadError] = useState(false);
  const [showRemoveConfirm, setShowRemoveConfirm] = useState(false);
  const [removalNotice, setRemovalNotice] = useState<string | null>(null);
  const [analysisResult, setAnalysisResult] = useState<IncidentAnalysisResponse | null>(
    () => currentSession?.analysis || null
  );
  const [lookupError, setLookupError] = useState<{
    type: 'invalid_ref' | 'unauthorized' | 'expired' | 'network' | 'validation' | 'server';
    title: string;
    message: string;
  } | null>(null);

  // Keep lookup fields synced with active session if user has an active report
  React.useEffect(() => {
    if (currentSession) {
      if (currentSession.reference && !lookupRef) {
        setLookupRef(currentSession.reference);
      }
      if (currentSession.access_token && !lookupToken) {
        setLookupToken(currentSession.access_token);
      }
      if (currentSession.analysis && !analysisResult) {
        setAnalysisResult(currentSession.analysis);
      }
    }
  }, [currentSession]);

  const handleAnalysisComplete = (newAnalysis: IncidentAnalysisResponse) => {
    setAnalysisResult(newAnalysis);
    const session = getActiveReportSession();
    if (session) {
      const updated: StoredReportSession = {
        ...session,
        analysis: newAnalysis,
        status: (session.status === 'RECEIVED' ? 'ANALYZED' : session.status) as ReportStatus,
      };
      saveActiveReportSession(updated);
    }
  };

  const handleLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isLookingUp) return;

    setLookupError(null);
    setLookupSuccess(null);
    setImageLoadError(false);
    setShowRemoveConfirm(false);
    setRemovalNotice(null);

    // Retrieve active browser session state as fallback
    const session = activeSession || getActiveReportSession();

    // Use input values, falling back to session state
    const rawRef = lookupRef.trim() || session?.reference || '';
    const ref = rawRef.replace(/\s+/g, '').toUpperCase();

    // Retrieve token from input or active browser session state
    const rawToken = lookupToken.trim();
    const token =
      rawToken ||
      (session?.access_token && (!lookupRef.trim() || ref === session?.reference)
        ? session.access_token
        : '') ||
      '';

    if (!ref) {
      setLookupError({
        type: 'invalid_ref',
        title: 'Report Reference Required',
        message: 'Please enter your Report Reference code (e.g., NG-2026-ABC123).',
      });
      return;
    }

    const referencePattern = /^NG-\d{4}-[A-Z0-9]{6}$/;
    if (!referencePattern.test(ref)) {
      setLookupError({
        type: 'invalid_ref',
        title: 'Invalid Report Reference',
        message: 'Report reference must follow the format NG-YYYY-XXXXXX (e.g., NG-2026-ABC123).',
      });
      return;
    }

    if (!token) {
      setLookupError({
        type: 'unauthorized',
        title: 'Access Token Required',
        message: 'Please enter your one-time Access Token provided upon submission.',
      });
      return;
    }

    // Keep inputs visibly in sync
    setLookupRef(ref);
    if (!lookupToken && token) {
      setLookupToken(token);
    }

    setIsLookingUp(true);

    try {
      const detail = await fetchReportByReference(ref, token);
      setReportDetail(detail);
      setRemovedReportId(null);
      setLookupSuccess(`Live report record ${detail.reference} retrieved successfully.`);

      // Persist the retrieved report into the active browser session
      const updatedSession: StoredReportSession = {
        report_id: detail.report_id,
        reference: detail.reference,
        access_token: token,
        status: detail.status as ReportStatus,
        created_at: detail.submitted_at,
        locality: detail.locality,
        landmark: detail.landmark || undefined,
        description: detail.description,
        has_coordinates: detail.latitude !== null && detail.longitude !== null,
        latitude: detail.latitude ?? undefined,
        longitude: detail.longitude ?? undefined,
        include_contact_in_complaint: false,
        image_preview_url: detail.evidence?.signed_url,
      };
      saveActiveReportSession(updatedSession);
    } catch (err: unknown) {
      setReportDetail(null);
      if (err instanceof ApiError) {
        if (err.code === 'INVALID_REFERENCE') {
          setLookupError({
            type: 'invalid_ref',
            title: 'Invalid Report Reference',
            message: err.message,
          });
        } else if (err.statusCode === 401 || err.code === 'REPORT_ACCESS_TOKEN_REQUIRED') {
          setLookupError({
            type: 'unauthorized',
            title: 'Unauthorized: Access Token Required',
            message: err.message,
          });
        } else if (err.statusCode === 404 || err.code === 'REPORT_ACCESS_DENIED') {
          setLookupError({
            type: 'expired',
            title: 'Access Denied / Incorrect or Expired Token',
            message: err.message,
          });
        } else if (err.code === 'NETWORK_ERROR') {
          setLookupError({
            type: 'network',
            title: 'Network Connection Failure',
            message: err.message,
          });
        } else {
          setLookupError({
            type: 'server',
            title: 'Lookup Failed',
            message: err.message,
          });
        }
      } else {
        const msg = err instanceof Error ? err.message : 'An unexpected error occurred.';
        setLookupError({
          type: 'network',
          title: 'Lookup Failed',
          message: msg,
        });
      }
    } finally {
      setIsLookingUp(false);
    }
  };

  const handleRefreshImage = async () => {
    await handleLookup();
  };

  const handleConfirmRemove = () => {
    const idToRemove =
      reportDetail?.report_id ||
      reportDetail?.reference ||
      currentSession?.report_id ||
      currentSession?.reference ||
      activeSession?.report_id ||
      activeSession?.reference ||
      displayReference ||
      'removed';
    setRemovedReportId(idToRemove);
    setShowRemoveConfirm(false);
    clearActiveReportSession();
    setReportDetail(null);
    setAnalysisResult(null);
    setImageLoadError(false);
    setLookupRef('');
    setLookupToken('');
    setLookupError(null);
    setLookupSuccess(null);
    setRemovalNotice(
      'Report was removed from this device. Your report data remains safely stored on the server and can be accessed at any time using your reference code and access token.'
    );
    onClearSession();
  };

  // Determine which data to display: live backend reportDetail takes precedence over stored session
  const displayReference = reportDetail?.reference || currentSession?.reference;
  const displayStatus = reportDetail?.status || currentSession?.status;
  const displayLocality = reportDetail?.locality || currentSession?.locality;
  const displayLandmark = reportDetail?.landmark || currentSession?.landmark;
  const displayDescription = reportDetail?.description || currentSession?.description;
  const displaySubmittedAt = reportDetail?.submitted_at || currentSession?.created_at;
  const displayHasCoords = reportDetail
    ? reportDetail.latitude !== null && reportDetail.longitude !== null
    : currentSession?.has_coordinates;
  const displayLat = reportDetail ? reportDetail.latitude : currentSession?.latitude;
  const displayLng = reportDetail ? reportDetail.longitude : currentSession?.longitude;
  const displayPhotoUrl = reportDetail?.evidence?.signed_url || currentSession?.image_preview_url;
  const displayEvents = reportDetail?.events || [];

  const isSignedUrlExpired = Boolean(
    reportDetail?.evidence?.signed_url_expires_at &&
      new Date(reportDetail.evidence.signed_url_expires_at).getTime() <= Date.now()
  );
  const isPhotoExpiredOrFailed = isSignedUrlExpired || imageLoadError;

  const hasReportToDisplay = Boolean(displayReference);

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 space-y-8 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div>
          <div className="flex items-center gap-2 mb-1">
            <Badge variant="brand" size="sm">Resident Tracking</Badge>
            <span className="text-xs text-slate-500 font-mono">Private Session</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-bold text-slate-900 tracking-tight">
            My Report Status &amp; Timeline
          </h1>
          <p className="text-xs sm:text-sm text-slate-600 mt-0.5">
            Track your submitted incident and verify complaint progress with truthful status tracking.
          </p>
        </div>

        <Button
          variant="primary"
          size="md"
          onClick={onNavigateToReport}
          leftIcon={<PlusCircle className="w-4 h-4" />}
          className="shrink-0"
        >
          New Incident
        </Button>
      </div>

      {/* Device Removal Notification */}
      {removalNotice && (
        <Alert
          type="info"
          title="Device Session Cleared"
          onDismiss={() => setRemovalNotice(null)}
          className="text-xs"
        >
          <p>{removalNotice}</p>
        </Alert>
      )}

      {/* ACTIVE REPORT CARD OR EMPTY STATE */}
      {hasReportToDisplay ? (
        <div className="space-y-6">
          {/* Main Status Banner */}
          <Card className="p-5 sm:p-6 border-brand-200 bg-white space-y-5">
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-4 border-b border-slate-100">
              <div>
                <span className="text-[11px] font-mono font-semibold text-slate-400 tracking-wider uppercase block">
                  Report Reference
                </span>
                <span className="text-xl sm:text-2xl font-bold font-mono text-brand-800 tracking-tight">
                  {displayReference}
                </span>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                <Badge variant="success" size="md">
                  Status: {displayStatus}
                </Badge>
                {reportDetail && (
                  <Badge variant="info" size="sm">Live Backend Data</Badge>
                )}
                <Button
                  type="button"
                  variant="outline"
                  size="sm"
                  onClick={() => setShowRemoveConfirm(true)}
                  leftIcon={<LogOut className="w-3.5 h-3.5 text-slate-500" />}
                  className="text-xs text-slate-600 hover:text-slate-800 border-slate-300"
                >
                  Remove from this device
                </Button>
              </div>
            </div>

            {/* Inline Confirmation for Device Removal */}
            {showRemoveConfirm && (
              <div className="rounded-xl border border-amber-200 bg-amber-50/95 p-4 sm:p-5 space-y-3">
                <div className="flex items-start gap-3">
                  <AlertTriangle className="w-5 h-5 text-amber-700 shrink-0 mt-0.5" />
                  <div className="text-xs space-y-1.5">
                    <h4 className="font-semibold text-amber-900 text-sm">
                      Remove report from this device?
                    </h4>
                    <p className="text-amber-800 leading-relaxed">
                      This action clears your active incident session from this browser memory only.
                      <strong> It does not delete your incident report or evidence from the Nigrani AI server.</strong>
                    </p>
                    <p className="text-amber-700 text-[11px] leading-relaxed">
                      Your report data remains safely stored on the server. To view or track this report again on this or another device,
                      use the Look Up tool below with your Report Reference (<code>{displayReference}</code>) and secret Access Token.
                    </p>
                  </div>
                </div>
                <div className="flex items-center gap-2.5 pt-1">
                  <Button
                    type="button"
                    variant="danger"
                    size="sm"
                    onClick={handleConfirmRemove}
                    className="text-xs"
                  >
                    Confirm Removal
                  </Button>
                  <Button
                    type="button"
                    variant="secondary"
                    size="sm"
                    onClick={() => setShowRemoveConfirm(false)}
                    className="text-xs"
                  >
                    Cancel
                  </Button>
                </div>
              </div>
            )}

            {/* Incident Details Summary Grid */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-xs">
              <div className="space-y-2.5">
                <div className="flex items-start gap-2">
                  <MapPin className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800 block">Incident Location</span>
                    <span className="text-slate-600">{displayLocality}</span>
                    {displayLandmark && (
                      <span className="text-slate-500 block text-[11px]">
                        Landmark: {displayLandmark}
                      </span>
                    )}
                    {displayHasCoords && displayLat !== undefined && displayLng !== undefined && (
                      <span className="text-[11px] font-mono text-slate-500 block mt-0.5">
                        GPS: {displayLat}, {displayLng}
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-start gap-2">
                  <Clock className="w-4 h-4 text-slate-500 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800 block">Submission Timestamp</span>
                    <span className="text-slate-600">
                      {displaySubmittedAt
                        ? `${new Date(displaySubmittedAt).toLocaleDateString()} at ${new Date(
                            displaySubmittedAt
                          ).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}`
                        : 'Recorded'}
                    </span>
                  </div>
                </div>
              </div>

              <div className="space-y-2.5">
                <div className="flex items-start gap-2">
                  <Lock className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  <div>
                    <span className="font-semibold text-slate-800 block">Privacy Protections</span>
                    <span className="text-slate-600">
                      {displayHasCoords
                        ? 'GPS pin attached (private to official grievance)'
                        : 'No GPS pin attached'}
                    </span>
                    <span className="text-slate-500 block text-[11px]">
                      Evidence stored in private bucket · Omitted from public feeds
                    </span>
                  </div>
                </div>

                {/* Evidence Photograph */}
                {displayPhotoUrl && (
                  <div className="flex items-start gap-2">
                    <ImageIcon className="w-4 h-4 text-brand-600 shrink-0 mt-0.5" />
                    <div className="space-y-1.5">
                      <div className="flex items-center gap-2">
                        <span className="font-semibold text-slate-800 block">
                          Evidence Photograph
                        </span>
                        {isPhotoExpiredOrFailed && (
                          <Badge variant="warning" size="sm">URL Expired</Badge>
                        )}
                      </div>

                      {isPhotoExpiredOrFailed ? (
                        <div className="rounded-lg border border-amber-200 bg-amber-50/80 p-3 max-w-xs space-y-2 text-xs">
                          <p className="text-amber-800 text-[11px] leading-snug">
                            The signed photograph link has expired (temporary private links expire after 15 minutes for citizen privacy).
                          </p>
                          <Button
                            type="button"
                            variant="secondary"
                            size="sm"
                            onClick={handleRefreshImage}
                            disabled={isLookingUp}
                            isLoading={isLookingUp}
                          >
                            Refresh Image Link
                          </Button>
                        </div>
                      ) : (
                        <div className="relative group">
                          <img
                            src={displayPhotoUrl}
                            alt="Incident evidence photo"
                            onError={() => setImageLoadError(true)}
                            className="w-32 h-20 object-cover rounded-lg border border-slate-200 shadow-2xs"
                          />
                          {reportDetail?.evidence && (
                            <div className="text-[10px] text-slate-500 mt-1 space-y-0.5">
                              <span className="block font-mono">
                                {reportDetail.evidence.mime_type.toUpperCase()} ·{' '}
                                {(reportDetail.evidence.size_bytes / 1024).toFixed(1)} KB
                              </span>
                              <a
                                href={displayPhotoUrl}
                                target="_blank"
                                rel="noreferrer noopener"
                                className="inline-flex items-center gap-1 text-brand-700 hover:text-brand-800 underline"
                              >
                                <span>View full size</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </div>
            </div>

            {/* Observation block */}
            <div className="bg-slate-50 rounded-lg p-3.5 text-xs space-y-1 border border-slate-200/80">
              <span className="font-semibold text-slate-700 block">Incident Description:</span>
              <p className="text-slate-700 leading-relaxed italic whitespace-pre-wrap">
                "{displayDescription}"
              </p>
            </div>
          </Card>

          {/* AI ANALYSIS SECTION */}
          <IncidentAnalysisSection
            reportId={reportDetail?.report_id || currentSession?.report_id || activeSession?.report_id}
            reference={displayReference}
            accessToken={lookupToken || currentSession?.access_token || activeSession?.access_token}
            hasAiConsent={currentSession?.has_ai_consent ?? true}
            initialAnalysis={analysisResult || currentSession?.analysis || null}
            onAnalysisComplete={handleAnalysisComplete}
          />

          {/* BACKEND EVENT TIMELINE & WORKFLOW LIFECYCLE */}
          <Card className="p-5 sm:p-6 space-y-5">
            <div className="flex items-center justify-between border-b border-slate-100 pb-3">
              <h2 className="text-base font-semibold text-slate-900 flex items-center gap-2">
                <Sparkles className="w-4 h-4 text-brand-600" />
                <span>Incident Lifecycle &amp; Event Timeline</span>
              </h2>
              <span className="text-xs text-slate-500 font-mono">Truthful State Tracking</span>
            </div>

            {/* Actual Backend Audit Events (if retrieved from server) */}
            {displayEvents.length > 0 && (
              <div className="space-y-2.5 bg-brand-50/40 border border-brand-100 rounded-xl p-4">
                <h3 className="text-xs font-semibold text-brand-900 flex items-center gap-1.5 uppercase tracking-wider">
                  <Calendar className="w-3.5 h-3.5 text-brand-700" />
                  <span>Recorded Server Events</span>
                </h3>
                <ul className="space-y-2 text-xs">
                  {displayEvents.map((ev) => (
                    <li
                      key={ev.id}
                      className="bg-white border border-brand-200/80 rounded-lg p-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-1 shadow-2xs"
                    >
                      <div>
                        <span className="font-semibold text-slate-800 block">
                          {ev.event_type}
                        </span>
                        {ev.message && (
                          <span className="text-slate-600 text-[11px] block">{ev.message}</span>
                        )}
                      </div>
                      <span className="text-[10px] text-slate-400 font-mono shrink-0">
                        {new Date(ev.created_at).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                          second: '2-digit',
                        })}
                      </span>
                    </li>
                  ))}
                </ul>
              </div>
            )}

            {/* Standard Truthful Workflow Progression */}
            <div className="space-y-4 pt-1">
              {/* Step 1: Completed */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-emerald-100 text-emerald-700 font-bold flex items-center justify-center text-xs shrink-0 border border-emerald-300">
                  ✓
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-900">1. Evidence Received</p>
                  <p className="text-slate-600">
                    Observation and photo evidence registered in private object storage.
                  </p>
                  <span className="text-[11px] text-slate-400">
                    {displaySubmittedAt
                      ? new Date(displaySubmittedAt).toLocaleTimeString([], {
                          hour: '2-digit',
                          minute: '2-digit',
                        })
                      : 'Completed'}
                  </span>
                </div>
              </div>

              {/* Step 2: AI Assessment */}
              <div className="flex items-start gap-3.5">
                <div
                  className={`w-7 h-7 rounded-full font-bold flex items-center justify-center text-xs shrink-0 border ${
                    analysisResult || currentSession?.analysis
                      ? 'bg-emerald-100 text-emerald-700 border-emerald-300'
                      : 'bg-brand-50 text-brand-700 border-brand-200'
                  }`}
                >
                  {analysisResult || currentSession?.analysis ? '✓' : '2'}
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-900">2. Advisory AI Assessment</p>
                  <p className="text-slate-600">
                    AI models analyze visible characteristics with explicit uncertainty bands.
                  </p>
                  {analysisResult || currentSession?.analysis ? (
                    <Badge variant="success" size="sm">Assessment Completed</Badge>
                  ) : (
                    <Badge variant="brand" size="sm">Ready to Analyse</Badge>
                  )}
                </div>
              </div>

              {/* Step 3 */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0">
                  3
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-700">3. Grievance Draft Generation</p>
                  <p className="text-slate-500">
                    Structured subject and body drafted for official CPCB email or MCD portal.
                  </p>
                  <span className="text-[11px] text-slate-400">Pending review</span>
                </div>
              </div>

              {/* Step 4 */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0">
                  4
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-700">4. Manual Citizen Handoff</p>
                  <p className="text-slate-500">
                    You open Gmail compose or MCD portal and manually submit the grievance.
                  </p>
                  <span className="text-[11px] text-slate-400">Compose opened != Sent</span>
                </div>
              </div>

              {/* Step 5 */}
              <div className="flex items-start gap-3.5">
                <div className="w-7 h-7 rounded-full bg-slate-100 text-slate-400 font-bold flex items-center justify-center text-xs shrink-0">
                  5
                </div>
                <div className="text-xs leading-relaxed space-y-0.5">
                  <p className="font-semibold text-slate-700">5. Official Acknowledgement</p>
                  <p className="text-slate-500">
                    Record municipal tracking or registration number when received.
                  </p>
                  <span className="text-[11px] text-slate-400">Official proof required</span>
                </div>
              </div>
            </div>
          </Card>
        </div>
      ) : (
        /* Empty State */
        <Card className="p-8 text-center space-y-4 border-dashed border-slate-300 bg-white">
          <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <FileText className="w-6 h-6" />
          </div>
          <div className="space-y-1.5">
            <h3 className="text-lg font-semibold text-slate-900">
              No Active Incident Report on this Device
            </h3>
            <p className="text-xs text-slate-500 max-w-md mx-auto leading-relaxed">
              Nigrani AI does not track reports through citizen accounts or maintain a multi-report list on this device. Each incident report is private and can be retrieved at any time using its unique Report Reference and Access Token.
            </p>
          </div>
          <Button
            variant="primary"
            size="md"
            onClick={onNavigateToReport}
            leftIcon={<PlusCircle className="w-4 h-4" />}
          >
            File New Incident Report
          </Button>
        </Card>
      )}

      {/* LOOKUP FORM CARD */}
      <Card className="p-5 sm:p-6 bg-slate-50 border-slate-200 space-y-4">
        <div className="flex items-center gap-2 text-slate-800 font-semibold text-sm">
          <Shield className="w-4 h-4 text-brand-600" />
          <h3>Look Up Existing Report Session</h3>
        </div>

        <p className="text-xs text-slate-500">
          Enter your reference code and secret access token to retrieve live report status and evidence from the backend.
        </p>

        <form onSubmit={handleLookup} className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div>
              <label htmlFor="lookup-ref" className="block text-xs font-medium text-slate-700 mb-1">
                Report Reference <span className="text-rose-500">*</span>
              </label>
              <input
                id="lookup-ref"
                type="text"
                disabled={isLookingUp}
                value={lookupRef}
                onChange={(e) => setLookupRef(e.target.value)}
                placeholder="NG-2026-ABC123"
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:border-brand-500 bg-white disabled:bg-slate-100 disabled:cursor-not-allowed"
              />
            </div>

            <div>
              <label htmlFor="lookup-token" className="block text-xs font-medium text-slate-700 mb-1">
                Access Token <span className="text-rose-500">*</span>
              </label>
              <input
                id="lookup-token"
                type="password"
                disabled={isLookingUp}
                value={lookupToken}
                onChange={(e) => setLookupToken(e.target.value)}
                placeholder="tok_..."
                className="w-full px-3 py-2 text-xs font-mono rounded-lg border border-slate-300 focus:border-brand-500 bg-white disabled:bg-slate-100 disabled:cursor-not-allowed"
              />
            </div>
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pt-1">
            <Button
              type="submit"
              variant="secondary"
              size="sm"
              disabled={isLookingUp}
              isLoading={isLookingUp}
              className="text-xs"
            >
              {isLookingUp ? 'Looking Up Report...' : 'Look Up Report'}
            </Button>
            <span className="text-[11px] text-slate-500 flex items-center gap-1">
              <Lock className="w-3.5 h-3.5 text-emerald-600" />
              <span>Token is sent as X-Report-Access-Token header (never in URL)</span>
            </span>
          </div>

          {/* SUCCESS NOTIFICATION */}
          {lookupSuccess && (
            <Alert
              type="success"
              title="Report Retrieved"
              onDismiss={() => setLookupSuccess(null)}
              className="text-xs mt-3"
            >
              <div className="flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                <span>{lookupSuccess}</span>
              </div>
            </Alert>
          )}

          {/* ERROR STATES: INVALID REFERENCE, UNAUTHORIZED, EXPIRED, NETWORK, OR VALIDATION */}
          {lookupError && (
            <Alert
              type={lookupError.type === 'expired' ? 'warning' : 'error'}
              title={lookupError.title}
              onDismiss={() => setLookupError(null)}
              className="text-xs mt-3"
            >
              <div className="space-y-1">
                <p>{lookupError.message}</p>
                {lookupError.type === 'invalid_ref' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Format reminder: Reference codes follow the pattern <code className="bg-slate-100 px-1 rounded font-mono">NG-YYYY-XXXXXX</code> (e.g. <code className="bg-slate-100 px-1 rounded font-mono">NG-2026-ABC123</code>).
                  </p>
                )}
                {lookupError.type === 'unauthorized' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tip: The access token is required to verify report ownership and protect citizen grievance records.
                  </p>
                )}
                {lookupError.type === 'expired' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tip: Nigrani AI access tokens are valid for 7 days. If your token expired or was lost, you will need to submit a new incident report.
                  </p>
                )}
                {lookupError.type === 'network' && (
                  <p className="text-[11px] text-slate-500 mt-1">
                    Tip: Ensure the FastAPI backend server is reachable at <code className="bg-slate-100 px-1 rounded font-mono">{API_BASE_URL}</code>.
                  </p>
                )}
              </div>
            </Alert>
          )}
        </form>
      </Card>

      {/* CIVIC PRIVACY DISCLOSURE */}
      <div className="bg-slate-100 rounded-xl p-4 sm:p-5 flex items-start gap-3 text-xs text-slate-600">
        <HelpCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" />
        <div className="space-y-1">
          <h4 className="font-semibold text-slate-800">
            Why is there no public dashboard of all reports?
          </h4>
          <p className="leading-relaxed">
            Nigrani AI protects citizen safety and privacy. Displaying all reports publicly could expose residents to retaliation or property disputes. Only you, holding your private session access token, can authorize and view your incident details.
          </p>
        </div>
      </div>
    </div>
  );
};
