import React, { useEffect, useState } from 'react';
import {
  Clock,
  CheckCircle2,
  ClipboardList,
  RefreshCw,
} from 'lucide-react';
import {
  ACK_REFERENCE_MAX_LENGTH,
  ACK_REFERENCE_PATTERN,
  HandoffStatus,
  SubmissionSummary,
  getSubmissionHeading,
} from '../../types/handoff';
import {
  ApiError,
  confirmSubmission,
  listSubmissions,
} from '../../services/api';
import { getAccessToken } from '../../services/auth';
import { Card } from '../common/Card';
import { Badge, BadgeVariant } from '../common/Badge';
import { Button } from '../common/Button';
import { Alert } from '../common/Alert';

export interface SubmissionStatusListProps {
  reportId: string | null | undefined;
  accessToken: string | null | undefined;
  refreshTrigger?: number;
  className?: string;
}

const STATUS_BADGE_MAP: Record<
  HandoffStatus,
  { label: string; variant: BadgeVariant }
> = {
  COMPOSE_OPENED: {
    label: 'Compose opened — not sent',
    variant: 'info',
  },
  PORTAL_OPENED: {
    label: 'Portal opened — not submitted',
    variant: 'info',
  },
  USER_CONFIRMED_SENT: {
    label: 'You reported: sent',
    variant: 'warning',
  },
  USER_CONFIRMED_SUBMITTED: {
    label: 'You reported: submitted',
    variant: 'warning',
  },
};

function isConfirmedStatus(status: HandoffStatus): boolean {
  return (
    status === 'USER_CONFIRMED_SENT' || status === 'USER_CONFIRMED_SUBMITTED'
  );
}

export const SubmissionStatusList: React.FC<SubmissionStatusListProps> = ({
  reportId,
  accessToken,
  refreshTrigger = 0,
  className = '',
}) => {
  const [submissions, setSubmissions] = useState<SubmissionSummary[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [loadError, setLoadError] = useState<string | null>(null);

  const [editingId, setEditingId] = useState<string | null>(null);
  const [ackInput, setAckInput] = useState('');
  const [ackError, setAckError] = useState<string | null>(null);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [isSaving, setIsSaving] = useState(false);

  useEffect(() => {
    const cleanId = (reportId || '').trim();
    const cleanToken = (accessToken || '').trim();

    if (!cleanId || (!cleanToken && !getAccessToken())) {
      setSubmissions([]);
      setLoadError(null);
      setIsLoading(false);
      return;
    }

    let cancelled = false;
    setIsLoading(true);
    setLoadError(null);

    listSubmissions(cleanId, cleanToken)
      .then((res) => {
        if (!cancelled) {
          setSubmissions(res.submissions);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) {
          setLoadError(
            err instanceof ApiError
              ? err.message
              : err instanceof Error
              ? err.message
              : 'Unable to load handoff statuses.'
          );
        }
      })
      .finally(() => {
        if (!cancelled) {
          setIsLoading(false);
        }
      });

    return () => {
      cancelled = true;
    };
  }, [reportId, accessToken, refreshTrigger]);

  const handleOpenConfirm = (sub: SubmissionSummary) => {
    setEditingId(sub.submission_id);
    setAckInput(sub.acknowledgement_reference || '');
    setAckError(null);
    setSubmitError(null);
  };

  const handleCancelConfirm = () => {
    setEditingId(null);
    setAckInput('');
    setAckError(null);
    setSubmitError(null);
  };

  const handleSaveConfirmation = async (sub: SubmissionSummary) => {
    if (isSaving) return;

    setAckError(null);
    setSubmitError(null);

    const trimmedAck = ackInput.trim();
    if (trimmedAck) {
      if (trimmedAck.length > ACK_REFERENCE_MAX_LENGTH) {
        setAckError(
          `Complaint number must be ${ACK_REFERENCE_MAX_LENGTH} characters or fewer.`
        );
        return;
      }
      if (!ACK_REFERENCE_PATTERN.test(trimmedAck)) {
        setAckError(
          'Use only letters, digits, spaces, and . / _ # : - starting with a letter or digit.'
        );
        return;
      }
    }

    const cleanId = (reportId || '').trim();
    const cleanToken = (accessToken || '').trim();
    if (!cleanId || (!cleanToken && !getAccessToken())) {
      setSubmitError(
        'A report access token or Google sign-in is required to confirm this handoff.'
      );
      return;
    }

    setIsSaving(true);
    try {
      const updated = await confirmSubmission(cleanId, cleanToken, {
        submission_id: sub.submission_id,
        ...(trimmedAck ? { acknowledgement_reference: trimmedAck } : {}),
      });
      setSubmissions((prev) =>
        prev.map((item) =>
          item.submission_id === updated.submission_id ? updated : item
        )
      );
      setEditingId(null);
      setAckInput('');
    } catch (err: unknown) {
      setSubmitError(
        err instanceof ApiError
          ? err.message
          : err instanceof Error
          ? err.message
          : 'Could not save confirmation. Please try again.'
      );
    } finally {
      setIsSaving(false);
    }
  };

  return (
    <Card className={`p-5 sm:p-6 space-y-4 ${className}`}>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-3 border-b border-line">
        <h2 className="font-display font-bold text-xl text-ink flex items-center gap-2">
          <ClipboardList className="w-5 h-5 text-ink-2 shrink-0" aria-hidden="true" />
          <span>Handoff Status by Channel</span>
        </h2>
        <span className="text-xs text-ink-muted uppercase tracking-[0.06em]">
          Self-reported tracking
        </span>
      </div>

      {isLoading && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 text-xs text-ink-muted py-2"
        >
          <RefreshCw className="w-4 h-4 animate-spin motion-reduce:animate-none shrink-0" aria-hidden="true" />
          <span>Loading handoff statuses...</span>
        </div>
      )}

      {loadError && (
        <Alert type="error" title="Could Not Load Handoffs" className="text-xs sm:text-sm">
          <p>{loadError}</p>
        </Alert>
      )}

      {!isLoading && !loadError && submissions.length === 0 && (
        <p className="text-sm text-ink-muted">No handoffs yet.</p>
      )}

      {submissions.length > 0 && (
        <ul className="divide-y divide-line border-t border-b border-line">
          {submissions.map((sub) => {
            const badgeInfo = STATUS_BADGE_MAP[sub.status] ?? {
              label: sub.status,
              variant: 'neutral' as BadgeVariant,
            };
            const confirmed = isConfirmedStatus(sub.status);
            const emailChannel = sub.kind === 'EMAIL';
            const isEditing = editingId === sub.submission_id;
            const ackInputId = `ack-ref-${sub.submission_id}`;
            const ackErrorId = `ack-err-${sub.submission_id}`;

            return (
              <li
                key={sub.submission_id}
                className="py-4 space-y-3 text-sm"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2.5">
                  <div className="space-y-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-semibold text-ink">
                        {getSubmissionHeading(sub)}
                      </span>
                      <Badge variant={badgeInfo.variant} size="sm">
                        {badgeInfo.label}
                      </Badge>
                    </div>
                    <p className="text-xs text-ink-muted flex items-center gap-1.5 font-mono tabular-nums">
                      <Clock className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                      <span>
                        {new Date(sub.created_at).toLocaleString([], {
                          year: 'numeric',
                          month: 'short',
                          day: 'numeric',
                          hour: '2-digit',
                          minute: '2-digit',
                        })}
                      </span>
                    </p>
                  </div>

                  {!isEditing && (
                    <Button
                      type="button"
                      variant="secondary"
                      size="sm"
                      onClick={() => handleOpenConfirm(sub)}
                      className="self-start sm:self-auto shrink-0"
                    >
                      {confirmed
                        ? sub.acknowledgement_reference
                          ? 'Update complaint number'
                          : 'Add complaint number'
                        : emailChannel
                        ? 'I sent it'
                        : 'I submitted it'}
                    </Button>
                  )}
                </div>

                {confirmed && (
                  <div className="rounded-lg border border-warning/35 bg-warning-soft p-3 text-xs text-ink space-y-1">
                    <p className="flex items-center gap-1.5 font-medium">
                      <CheckCircle2
                        className="w-4 h-4 text-warning shrink-0"
                        aria-hidden="true"
                      />
                      <span>
                        Self-reported by you — not an official acknowledgement
                      </span>
                    </p>
                    {sub.acknowledgement_reference && (
                      <p className="font-mono break-all text-ink-2 pl-5 tabular-nums">
                        Number you provided: {sub.acknowledgement_reference}
                      </p>
                    )}
                  </div>
                )}

                {isEditing && (
                  <div className="animate-panel-enter rounded-xl border border-line bg-paper-sunken p-4 space-y-3">
                    <div className="min-w-0">
                      <label
                        htmlFor={ackInputId}
                        className="block text-sm font-medium text-ink mb-1.5"
                      >
                        Acknowledgement / complaint number (optional)
                      </label>
                      <input
                        id={ackInputId}
                        type="text"
                        value={ackInput}
                        disabled={isSaving}
                        onChange={(e) => {
                          setAckInput(e.target.value);
                          if (ackError) setAckError(null);
                        }}
                        placeholder="e.g., MCD/2026/12345"
                        aria-invalid={Boolean(ackError) || undefined}
                        aria-describedby={ackError ? ackErrorId : undefined}
                        className={`w-full min-h-[44px] px-3.5 py-2.5 text-base font-mono rounded-lg border bg-surface text-ink disabled:bg-paper-sunken ${
                          ackError
                            ? 'border-danger bg-danger-soft/40'
                            : 'border-line-strong'
                        }`}
                      />
                      {ackError ? (
                        <p
                          id={ackErrorId}
                          role="alert"
                          className="text-xs text-danger mt-1.5"
                        >
                          {ackError}
                        </p>
                      ) : (
                        <p className="text-xs text-ink-muted mt-1.5">
                          Max 100 chars. Start with a letter or digit; letters, digits, spaces, and . / _ # : - allowed.
                        </p>
                      )}
                    </div>

                    {submitError && (
                      <Alert
                        type="error"
                        title="Confirmation Failed"
                        onDismiss={() => setSubmitError(null)}
                        className="text-xs"
                      >
                        <p>{submitError}</p>
                      </Alert>
                    )}

                    <div className="flex flex-wrap items-center gap-2">
                      <Button
                        type="button"
                        variant="primary"
                        size="sm"
                        disabled={isSaving}
                        isLoading={isSaving}
                        onClick={() => handleSaveConfirmation(sub)}
                      >
                        {confirmed
                          ? 'Save complaint number'
                          : emailChannel
                          ? 'Confirm I sent it'
                          : 'Confirm I submitted it'}
                      </Button>
                      <Button
                        type="button"
                        variant="secondary"
                        size="sm"
                        disabled={isSaving}
                        onClick={handleCancelConfirm}
                      >
                        Cancel
                      </Button>
                    </div>
                  </div>
                )}
              </li>
            );
          })}
        </ul>
      )}
    </Card>
  );
};
