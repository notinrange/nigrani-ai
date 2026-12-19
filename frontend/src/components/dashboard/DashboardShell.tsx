import React, { useState } from 'react';
import { FileText, PlusCircle, HelpCircle } from 'lucide-react';
import { StoredReportSession, ReportDetailResponse, ReportStatus } from '../../types/report';
import { getStateName } from '../../types/jurisdiction';
import {
  getActiveReportSession,
  clearActiveReportSession,
  saveActiveReportSession,
  fetchReportByReference,
  fetchReportById,
  downloadReportPdf,
  ApiError,
} from '../../services/api';
import { useAuth } from '../../services/auth';
import { Card } from '../common/Card';
import { Badge } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';
import { IncidentAnalysisSection } from '../analysis/IncidentAnalysisSection';
import { IncidentAnalysisResponse } from '../../types/analysis';
import {
  ComplaintDraftRequest,
  ComplaintDraftResponse,
} from '../../types/complaint';
import { AssessmentReviewForm } from '../complaint/AssessmentReviewForm';
import { ComplaintPreview } from '../complaint/ComplaintPreview';
import { SubmissionStatusList } from '../complaint/SubmissionStatusList';
import { SocialShareSection } from '../social/SocialShareSection';
import { ReportDetailsCard } from './ReportDetailsCard';
import { ReportTimeline } from './ReportTimeline';
import { ReportLookupForm, LookupError } from './ReportLookupForm';
import { MyReportsList } from './MyReportsList';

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
  const { signedIn } = useAuth();
  const [removedReportId, setRemovedReportId] = useState<string | null>(null);
  const [openedViaAccount, setOpenedViaAccount] = useState(false);
  const [openingReportId, setOpeningReportId] = useState<string | null>(null);
  const [myReportOpenError, setMyReportOpenError] = useState<string | null>(null);
  const wasSignedInRef = React.useRef(signedIn);

  const rawSession = activeSession || getActiveReportSession();
  const currentSession =
    openedViaAccount ||
    (rawSession &&
      (rawSession.report_id === removedReportId || rawSession.reference === removedReportId))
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
  const [complaintDraft, setComplaintDraft] = useState<ComplaintDraftResponse | null>(null);
  const [reviewValues, setReviewValues] = useState<ComplaintDraftRequest | null>(null);
  const [isEditingReview, setIsEditingReview] = useState(false);
  const [submissionsRefreshKey, setSubmissionsRefreshKey] = useState(0);
  const [lookupError, setLookupError] = useState<LookupError | null>(null);
  const [isDownloadingPdf, setIsDownloadingPdf] = useState(false);
  const [pdfStatusMessage, setPdfStatusMessage] = useState<string | null>(null);
  const [pdfErrorMessage, setPdfErrorMessage] = useState<string | null>(null);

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

  // On sign-out, clear any in-memory report opened via My reports and return to lookup.
  React.useEffect(() => {
    if (wasSignedInRef.current && !signedIn && openedViaAccount) {
      setOpenedViaAccount(false);
      setReportDetail(null);
      setAnalysisResult(null);
      setComplaintDraft(null);
      setReviewValues(null);
      setIsEditingReview(false);
      setImageLoadError(false);
      setShowRemoveConfirm(false);
      setMyReportOpenError(null);
      setOpeningReportId(null);
      setIsDownloadingPdf(false);
      setPdfStatusMessage(null);
      setPdfErrorMessage(null);
    }
    wasSignedInRef.current = signedIn;
  }, [signedIn, openedViaAccount]);

  const handleSelectMyReport = async (reportId: string) => {
    if (openingReportId) return;
    setMyReportOpenError(null);
    setLookupError(null);
    setLookupSuccess(null);
    setIsDownloadingPdf(false);
    setPdfStatusMessage(null);
    setPdfErrorMessage(null);
    setRemovalNotice(null);
    setShowRemoveConfirm(false);
    setImageLoadError(false);
    setOpeningReportId(reportId);

    try {
      const detail = await fetchReportById(reportId);
      setReportDetail(detail);
      setOpenedViaAccount(true);
      setRemovedReportId(null);
      setAnalysisResult(null);
      setComplaintDraft(null);
      setReviewValues(null);
      setIsEditingReview(false);
      setLookupRef('');
      setLookupToken('');
    } catch (err: unknown) {
      setMyReportOpenError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Unable to open this report right now.'
      );
    } finally {
      setOpeningReportId(null);
    }
  };

  const handleAnalysisComplete = (newAnalysis: IncidentAnalysisResponse) => {
    setAnalysisResult(newAnalysis);
    if (openedViaAccount) return;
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

  const handleDraftCreated = (
    draft: ComplaintDraftResponse,
    values: ComplaintDraftRequest
  ) => {
    setComplaintDraft(draft);
    setReviewValues(values);
    setIsEditingReview(false);
  };

  const handleHandoffCreated = () => {
    setSubmissionsRefreshKey((count) => count + 1);
  };

  const handleLookup = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (isLookingUp) return;

    setLookupError(null);
    setLookupSuccess(null);
    setIsDownloadingPdf(false);
    setPdfStatusMessage(null);
    setPdfErrorMessage(null);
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
      const previousReportId = reportDetail?.report_id || currentSession?.report_id;
      if (previousReportId && previousReportId !== detail.report_id) {
        setAnalysisResult(null);
        setComplaintDraft(null);
        setReviewValues(null);
        setIsEditingReview(false);
      }
      setReportDetail(detail);
      setOpenedViaAccount(false);
      setRemovedReportId(null);
      setPdfStatusMessage(null);
      setPdfErrorMessage(null);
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
        state_code: detail.state_code || undefined,
        state_name:
          detail.state_name || getStateName(detail.state_code) || undefined,
        city: detail.city || undefined,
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
    if (openedViaAccount && reportDetail?.report_id) {
      await handleSelectMyReport(reportDetail.report_id);
      return;
    }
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
    setShowRemoveConfirm(false);
    if (!openedViaAccount) {
      setRemovedReportId(idToRemove);
      clearActiveReportSession();
      onClearSession();
    }
    setOpenedViaAccount(false);
    setReportDetail(null);
    setAnalysisResult(null);
    setComplaintDraft(null);
    setReviewValues(null);
    setIsEditingReview(false);
    setImageLoadError(false);
    setLookupRef('');
    setLookupToken('');
    setLookupError(null);
    setLookupSuccess(null);
    setIsDownloadingPdf(false);
    setPdfStatusMessage(null);
    setPdfErrorMessage(null);
    setRemovalNotice(
      'Report was removed from this device. Your report data remains safely stored on the server and can be accessed at any time using your reference code and access token.'
    );
  };

  // Determine which data to display: live backend reportDetail takes precedence over stored session
  const displayReference = reportDetail?.reference || currentSession?.reference;
  const displayStatus = reportDetail?.status || currentSession?.status;
  const displayLocality = reportDetail?.locality || currentSession?.locality;
  const displayLandmark = reportDetail?.landmark || currentSession?.landmark;
  const displayCity = reportDetail?.city || currentSession?.city;
  const displayStateName =
    reportDetail?.state_name ||
    currentSession?.state_name ||
    getStateName(reportDetail?.state_code || currentSession?.state_code) ||
    undefined;
  const displayDescription = reportDetail?.description || currentSession?.description;
  const displaySubmittedAt = reportDetail?.submitted_at || currentSession?.created_at;
  const displayHasCoords = Boolean(
    reportDetail
      ? reportDetail.latitude !== null &&
          reportDetail.latitude !== undefined &&
          reportDetail.longitude !== null &&
          reportDetail.longitude !== undefined
      : currentSession?.has_coordinates
  );
  const displayLat = reportDetail ? reportDetail.latitude : currentSession?.latitude;
  const displayLng = reportDetail ? reportDetail.longitude : currentSession?.longitude;
  const displayPhotoUrl = reportDetail?.evidence?.signed_url || currentSession?.image_preview_url;
  const displayEvents = reportDetail?.events || [];

  const isSignedUrlExpired = Boolean(
    reportDetail?.evidence?.signed_url_expires_at &&
      new Date(reportDetail.evidence.signed_url_expires_at).getTime() <= Date.now()
  );
  const isPhotoExpiredOrFailed = isSignedUrlExpired || imageLoadError;
  const activeAnalysis = analysisResult || currentSession?.analysis || null;
  const hasAnalysis = Boolean(activeAnalysis);
  const activeReportId =
    reportDetail?.report_id || currentSession?.report_id || activeSession?.report_id;
  const activeAccessToken = openedViaAccount
    ? ''
    : lookupToken || currentSession?.access_token || activeSession?.access_token;
  const canDownloadPdf = Boolean(
    activeReportId && displayReference && (activeAccessToken || signedIn)
  );

  const handleDownloadPdf = async () => {
    if (!activeReportId || !displayReference || !canDownloadPdf || isDownloadingPdf) {
      return;
    }
    setIsDownloadingPdf(true);
    setPdfErrorMessage(null);
    setPdfStatusMessage('Preparing your PDF report…');
    try {
      await downloadReportPdf(
        activeReportId,
        displayReference,
        openedViaAccount ? undefined : activeAccessToken
      );
      setPdfStatusMessage('PDF download started.');
    } catch (err: unknown) {
      setPdfStatusMessage(null);
      setPdfErrorMessage(
        err instanceof ApiError
          ? err.message
          : "The PDF couldn't be created right now. Please try again."
      );
    } finally {
      setIsDownloadingPdf(false);
    }
  };

  return (
    <div className="max-w-4xl mx-auto px-4 py-8 sm:py-12 space-y-8 animate-fade-in">
      {/* Page Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 border-b border-slate-200">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-2 mb-1">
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
          leftIcon={<PlusCircle className="w-4 h-4" aria-hidden="true" />}
          className="shrink-0 self-start sm:self-auto"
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
      {displayReference ? (
        <div className="space-y-6">
          <ReportDetailsCard
            reference={displayReference}
            status={displayStatus}
            isLiveBackendData={Boolean(reportDetail)}
            locality={displayLocality}
            landmark={displayLandmark}
            city={displayCity}
            stateName={displayStateName}
            description={displayDescription}
            submittedAt={displaySubmittedAt}
            hasCoordinates={displayHasCoords}
            latitude={displayLat}
            longitude={displayLng}
            photoUrl={displayPhotoUrl}
            evidence={reportDetail?.evidence}
            isPhotoExpiredOrFailed={isPhotoExpiredOrFailed}
            isRefreshingPhoto={isLookingUp}
            showRemoveConfirm={showRemoveConfirm}
            onOpenRemoveConfirm={() => setShowRemoveConfirm(true)}
            onCancelRemoveConfirm={() => setShowRemoveConfirm(false)}
            onConfirmRemove={handleConfirmRemove}
            onImageError={() => setImageLoadError(true)}
            onRefreshImage={handleRefreshImage}
            canDownloadPdf={canDownloadPdf}
            isDownloadingPdf={isDownloadingPdf}
            pdfStatusMessage={pdfStatusMessage}
            pdfErrorMessage={pdfErrorMessage}
            onDownloadPdf={handleDownloadPdf}
          />

          {/* AI ANALYSIS SECTION */}
          <IncidentAnalysisSection
            reportId={activeReportId}
            reference={displayReference}
            accessToken={activeAccessToken}
            hasAiConsent={currentSession?.has_ai_consent ?? true}
            initialAnalysis={activeAnalysis}
            onAnalysisComplete={handleAnalysisComplete}
          />

          {/* RESIDENT REVIEW & COMPLAINT DRAFT PREVIEW */}
          {activeAnalysis &&
            (complaintDraft && !isEditingReview ? (
              <ComplaintPreview
                draftResponse={complaintDraft}
                onEditReview={() => setIsEditingReview(true)}
                reportId={activeReportId}
                accessToken={activeAccessToken}
                onHandoffCreated={handleHandoffCreated}
              />
            ) : (
              <AssessmentReviewForm
                key={activeAnalysis.analysis_id}
                reportId={activeReportId}
                reference={displayReference}
                accessToken={activeAccessToken}
                analysis={activeAnalysis}
                hasCoordinates={displayHasCoords}
                initialValues={reviewValues}
                onDraftCreated={handleDraftCreated}
              />
            ))}

          {/* PER-CHANNEL HANDOFF STATUS & SELF-REPORTED CONFIRMATION (FE-3) */}
          <SubmissionStatusList
            reportId={activeReportId}
            accessToken={activeAccessToken}
            refreshTrigger={submissionsRefreshKey}
          />

          {/* OPTIONAL PUBLIC AWARENESS POST DRAFT (FE-4) — shown only after a complaint draft exists */}
          {complaintDraft && (
            <SocialShareSection
              reportId={activeReportId}
              accessToken={activeAccessToken}
              reviewedCategory={complaintDraft.reviewed_category}
            />
          )}

          <ReportTimeline
            events={displayEvents}
            submittedAt={displaySubmittedAt}
            hasAnalysis={hasAnalysis}
          />
        </div>
      ) : (
        /* Empty State */
        <Card className="p-6 sm:p-8 text-center space-y-4 border-dashed border-slate-300 bg-white">
          <div className="w-12 h-12 mx-auto rounded-full bg-slate-100 text-slate-500 flex items-center justify-center">
            <FileText className="w-6 h-6" aria-hidden="true" />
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
            leftIcon={<PlusCircle className="w-4 h-4" aria-hidden="true" />}
          >
            File New Incident Report
          </Button>
        </Card>
      )}

      {signedIn && (
        <MyReportsList
          onSelectReport={handleSelectMyReport}
          openingReportId={openingReportId}
          openError={myReportOpenError}
          onDismissOpenError={() => setMyReportOpenError(null)}
        />
      )}

      <ReportLookupForm
        lookupRef={lookupRef}
        lookupToken={lookupToken}
        isLookingUp={isLookingUp}
        lookupSuccess={lookupSuccess}
        lookupError={lookupError}
        onLookupRefChange={setLookupRef}
        onLookupTokenChange={setLookupToken}
        onSubmit={handleLookup}
        onDismissSuccess={() => setLookupSuccess(null)}
        onDismissError={() => setLookupError(null)}
      />

      {/* CIVIC PRIVACY DISCLOSURE */}
      <div className="bg-slate-100 rounded-xl p-4 sm:p-5 flex items-start gap-3 text-xs text-slate-600">
        <HelpCircle className="w-5 h-5 text-slate-400 shrink-0 mt-0.5" aria-hidden="true" />
        <div className="space-y-1 min-w-0">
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
