import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { HandoffActions } from '../components/complaint/HandoffActions';
import { SubmissionStatusList } from '../components/complaint/SubmissionStatusList';
import {
  confirmSubmission,
  createHandoff,
  listSubmissions,
} from '../services/api';
import { ComplaintChannelOption } from '../types/complaint';
import { HandoffResponse, SubmissionSummary } from '../types/handoff';

describe('FE-3 Handoff & Submission Confirmation', () => {
  const mockReportId = 'rep_fe3_001';
  const mockAccessToken = 'tok_secret_fe3_999';

  const emailChannel: ComplaintChannelOption = {
    channel: 'CPCB_EMAIL',
    label: 'CPCB email',
    kind: 'EMAIL',
    destination: 'complaints@example.org',
    recommended: true,
  };

  const portalChannel: ComplaintChannelOption = {
    channel: 'MCD_GUIDED',
    label: 'MCD official portal',
    kind: 'PORTAL',
    destination: 'https://mcdonline.nic.in/',
    recommended: false,
  };

  const validSubject = 'Resident report NG-2026-ABC234: suspected open burning';
  const validBody =
    'Dear Sir/Madam, I observed smoke rising from waste near the roadside plot.';

  const emailHandoffResponse: HandoffResponse = {
    submission_id: 'sub_email_001',
    channel: 'CPCB_EMAIL',
    kind: 'EMAIL',
    status: 'COMPOSE_OPENED',
    destination: 'complaints@example.org',
    compose_url:
      'https://mail.google.com/mail/?view=cm&fs=1&to=complaints%40example.org&su=Test&body=Details',
    fallback_url: 'mailto:complaints@example.org?subject=Test&body=Details',
    official_url: null,
    copy_text: `${validSubject}\n\n${validBody}`,
    attachment_instruction:
      'Attach the original incident photo yourself before sending or submitting. Nigrani AI cannot attach it for you.',
    next_step:
      'Your email app will open with the complaint filled in. Attach the photo, check the text and press Send yourself. It is not sent until you do.',
    created_at: '2026-12-19T10:00:00Z',
  };

  const portalHandoffResponse: HandoffResponse = {
    submission_id: 'sub_portal_001',
    channel: 'MCD_GUIDED',
    kind: 'PORTAL',
    status: 'PORTAL_OPENED',
    destination: 'https://mcdonline.nic.in/',
    compose_url: null,
    fallback_url: null,
    official_url: 'https://mcdonline.nic.in/',
    copy_text: `${validSubject}\n\n${validBody}`,
    attachment_instruction:
      'Attach the original incident photo yourself before sending or submitting. Nigrani AI cannot attach it for you.',
    next_step:
      'Paste the complaint text on the portal and complete login, OTP, and submission yourself.',
    created_at: '2026-12-19T10:02:00Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('gates handoff button on destination, approval checkbox, and subject/body limits', () => {
    const { rerender } = render(
      <HandoffActions
        reportId={mockReportId}
        accessToken={mockAccessToken}
        selectedOption={null}
        subject={validSubject}
        body={validBody}
        onHandoffCreated={vi.fn()}
      />
    );

    const approvalCheckbox = screen.getByLabelText(
      /I approve this complaint text and destination/i
    ) as HTMLInputElement;
    expect(approvalCheckbox.checked).toBe(false);

    const selectPromptBtn = screen.getByRole('button', {
      name: /Select a destination to open/i,
    });
    expect(selectPromptBtn).toBeDisabled();

    fireEvent.click(approvalCheckbox);
    expect(selectPromptBtn).toBeDisabled();

    // Selecting email destination changes label and resets approval
    rerender(
      <HandoffActions
        reportId={mockReportId}
        accessToken={mockAccessToken}
        selectedOption={emailChannel}
        subject={validSubject}
        body={validBody}
        onHandoffCreated={vi.fn()}
      />
    );

    const gmailBtn = screen.getByRole('button', { name: /Open Gmail compose/i });
    expect(gmailBtn).toBeDisabled();
    expect(approvalCheckbox.checked).toBe(false);

    fireEvent.click(approvalCheckbox);
    expect(gmailBtn).toBeEnabled();

    // Short body keeps button disabled even if approved
    rerender(
      <HandoffActions
        reportId={mockReportId}
        accessToken={mockAccessToken}
        selectedOption={portalChannel}
        subject={validSubject}
        body="Too short"
        onHandoffCreated={vi.fn()}
      />
    );

    const portalBtn = screen.getByRole('button', { name: /Open official portal/i });
    expect(portalBtn).toBeDisabled();
    fireEvent.click(approvalCheckbox);
    expect(portalBtn).toBeDisabled();
  });

  it('calls handoff with exact contract body, opens Gmail compose with opener severed, shows mailto fallback and truthful status', async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => emailHandoffResponse,
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    const openedTab = { opener: window } as unknown as Window;
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(openedTab);
    const onHandoffCreated = vi.fn();

    const { container } = render(
      <HandoffActions
        reportId={mockReportId}
        accessToken={mockAccessToken}
        selectedOption={emailChannel}
        subject={validSubject}
        body={validBody}
        onHandoffCreated={onHandoffCreated}
      />
    );

    fireEvent.click(
      screen.getByLabelText(/I approve this complaint text and destination/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Open Gmail compose/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toContain(`/api/v1/reports/${mockReportId}/handoff`);
    expect(calledUrl).not.toContain(mockAccessToken);
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers['X-Report-Access-Token']).toBe(mockAccessToken);

    const parsedBody = JSON.parse(calledInit.body as string) as Record<
      string,
      unknown
    >;
    expect(Object.keys(parsedBody).sort()).toEqual([
      'body',
      'channel',
      'subject',
      'user_approved',
    ]);
    expect(parsedBody).toEqual({
      channel: 'CPCB_EMAIL',
      subject: validSubject,
      body: validBody,
      user_approved: true,
    });
    expect(parsedBody).not.toHaveProperty('destination');

    expect(openSpy).toHaveBeenCalledWith(emailHandoffResponse.compose_url, '_blank');
    // Opener link is severed, and a successful open is NOT reported as blocked.
    expect(openedTab.opener).toBeNull();
    expect(screen.queryByText(/blocked the new tab/i)).toBeNull();
    expect(onHandoffCreated).toHaveBeenCalledWith(emailHandoffResponse);

    // Truthful status and disclosures
    expect(
      await screen.findByText('Compose opened — not sent yet')
    ).toBeInTheDocument();
    expect(screen.getByText(emailHandoffResponse.next_step)).toBeInTheDocument();
    expect(
      screen.getByText(emailHandoffResponse.attachment_instruction)
    ).toBeInTheDocument();

    // Must never display raw compose_url text or access token
    expect(container.textContent).not.toContain(
      emailHandoffResponse.compose_url as string
    );
    expect(container.innerHTML).not.toContain(mockAccessToken);

    // Email includes mailto fallback link
    const mailtoLink = screen.getByRole('link', {
      name: /Use my default email app instead/i,
    });
    expect(mailtoLink).toHaveAttribute(
      'href',
      emailHandoffResponse.fallback_url
    );

    // Must not claim completed submission/filing/sending
    expect(container.textContent).not.toMatch(/You reported: sent/i);
    expect(container.textContent).not.toMatch(/\bfiled\b|\bregistered\b/i);
  });

  it('opens official portal without mailto fallback and shows popup-blocked link when window.open returns null', async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => portalHandoffResponse,
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    const openSpy = vi.spyOn(window, 'open').mockReturnValue(null);

    render(
      <HandoffActions
        reportId={mockReportId}
        accessToken={mockAccessToken}
        selectedOption={portalChannel}
        subject={validSubject}
        body={validBody}
        onHandoffCreated={vi.fn()}
      />
    );

    fireEvent.click(
      screen.getByLabelText(/I approve this complaint text and destination/i)
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Open official portal/i })
    );

    expect(
      await screen.findByText('Portal opened — submit it there')
    ).toBeInTheDocument();
    expect(openSpy).toHaveBeenCalledWith(portalHandoffResponse.official_url, '_blank');

    // Popup blocked fallback link shown
    expect(
      screen.getByText(/Your browser blocked the new tab/i)
    ).toBeInTheDocument();
    const portalFallbackLink = screen.getByRole('link', {
      name: /Open official portal/i,
    });
    expect(portalFallbackLink).toHaveAttribute(
      'href',
      portalHandoffResponse.official_url
    );
    expect(portalFallbackLink).toHaveAttribute('rel', 'noopener noreferrer');

    // No mailto fallback link for portal
    expect(
      screen.queryByRole('link', { name: /Use my default email app instead/i })
    ).not.toBeInTheDocument();
  });

  it('renders empty state when there are no submissions', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ report_id: mockReportId, submissions: [] }),
      } as Response)
    );

    render(
      <SubmissionStatusList
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    expect(await screen.findByText(/No handoffs yet\./i)).toBeInTheDocument();
  });

  it('renders all 4 submission statuses with truthful badges and self-reported labels', async () => {
    const submissions: SubmissionSummary[] = [
      {
        submission_id: 'sub_1',
        channel: 'CPCB_EMAIL',
        status: 'COMPOSE_OPENED',
        self_reported: false,
        acknowledgement_reference: null,
        acknowledgement_reference_source: null,
        created_at: '2026-12-19T09:00:00Z',
        confirmed_at: null,
      },
      {
        submission_id: 'sub_2',
        channel: 'MCD_GUIDED',
        status: 'PORTAL_OPENED',
        self_reported: false,
        acknowledgement_reference: null,
        acknowledgement_reference_source: null,
        created_at: '2026-12-19T09:05:00Z',
        confirmed_at: null,
      },
      {
        submission_id: 'sub_3',
        channel: 'CPCB_EMAIL',
        status: 'USER_CONFIRMED_SENT',
        self_reported: true,
        acknowledgement_reference: null,
        acknowledgement_reference_source: null,
        created_at: '2026-12-19T09:10:00Z',
        confirmed_at: '2026-12-19T09:12:00Z',
      },
      {
        submission_id: 'sub_4',
        channel: 'CM_JANSUNWAI_GUIDED',
        status: 'USER_CONFIRMED_SUBMITTED',
        self_reported: true,
        acknowledgement_reference: 'CMJS/2026/7788',
        acknowledgement_reference_source: 'RESIDENT',
        created_at: '2026-12-19T09:15:00Z',
        confirmed_at: '2026-12-19T09:20:00Z',
      },
    ];

    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => ({ report_id: mockReportId, submissions }),
      } as Response)
    );

    render(
      <SubmissionStatusList
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    expect(
      await screen.findByText('Compose opened — not sent')
    ).toBeInTheDocument();
    expect(screen.getByText('Portal opened — not submitted')).toBeInTheDocument();
    expect(screen.getByText('You reported: sent')).toBeInTheDocument();
    expect(screen.getByText('You reported: submitted')).toBeInTheDocument();
    expect(
      screen.getAllByText(
        /Self-reported by you — not an official acknowledgement/i
      )
    ).toHaveLength(2);
    expect(
      screen.getByText(/Number you provided: CMJS\/2026\/7788/i)
    ).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'I sent it' })).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: 'I submitted it' })
    ).toBeInTheDocument();
  });

  it('validates acknowledgement number and confirms submission with and without reference', async () => {
    const openedEmail: SubmissionSummary = {
      submission_id: 'sub_confirm_email',
      channel: 'CPCB_EMAIL',
      status: 'COMPOSE_OPENED',
      self_reported: false,
      acknowledgement_reference: null,
      acknowledgement_reference_source: null,
      created_at: '2026-12-19T09:00:00Z',
      confirmed_at: null,
    };

    const confirmedWithoutAck: SubmissionSummary = {
      ...openedEmail,
      status: 'USER_CONFIRMED_SENT',
      self_reported: true,
      confirmed_at: '2026-12-19T09:30:00Z',
    };

    const confirmedWithAck: SubmissionSummary = {
      ...confirmedWithoutAck,
      acknowledgement_reference: 'CPCB/2026/001',
      acknowledgement_reference_source: 'RESIDENT',
    };

    let confirmCount = 0;
    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            report_id: mockReportId,
            submissions: [openedEmail],
          }),
        } as Response;
      }
      confirmCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => (confirmCount === 1 ? confirmedWithoutAck : confirmedWithAck),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <SubmissionStatusList
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    const sentBtn = await screen.findByRole('button', { name: 'I sent it' });
    fireEvent.click(sentBtn);

    const ackInput = screen.getByLabelText(
      /Acknowledgement \/ complaint number \(optional\)/i
    );

    // Invalid leading character
    fireEvent.change(ackInput, { target: { value: '-BAD-REF' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm I sent it' }));
    expect(
      await screen.findByText(/starting with a letter or digit/i)
    ).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.filter(([u]) =>
        String(u).includes('/submission-confirmation')
      )
    ).toHaveLength(0);

    // Disallowed symbol
    fireEvent.change(ackInput, { target: { value: 'REF@123' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm I sent it' }));
    expect(
      await screen.findByText(/starting with a letter or digit/i)
    ).toBeInTheDocument();

    // Clear and confirm without acknowledgement number
    fireEvent.change(ackInput, { target: { value: '' } });
    fireEvent.click(screen.getByRole('button', { name: 'Confirm I sent it' }));

    expect(await screen.findByText('You reported: sent')).toBeInTheDocument();
    const firstConfirmBody = JSON.parse(
      fetchSpy.mock.calls.find(([u]) =>
        String(u).includes('/submission-confirmation')
      )![1].body as string
    );
    expect(firstConfirmBody).toEqual({ submission_id: 'sub_confirm_email' });

    // Now add acknowledgement number on confirmed item
    fireEvent.click(
      screen.getByRole('button', { name: 'Add complaint number' })
    );
    fireEvent.change(
      screen.getByLabelText(/Acknowledgement \/ complaint number \(optional\)/i),
      { target: { value: 'CPCB/2026/001' } }
    );
    fireEvent.click(
      screen.getByRole('button', { name: 'Save complaint number' })
    );

    expect(
      await screen.findByText(/Number you provided: CPCB\/2026\/001/i)
    ).toBeInTheDocument();
  });

  it.each([
    {
      name: 'createHandoff 401',
      fn: () =>
        createHandoff(mockReportId, mockAccessToken, {
          channel: 'CPCB_EMAIL',
          subject: validSubject,
          body: validBody,
          user_approved: true,
        }),
      status: 401,
      code: 'REPORT_ACCESS_TOKEN_REQUIRED',
      expected: /Access token is required to open this handoff/i,
    },
    {
      name: 'createHandoff 404 REPORT_ACCESS_DENIED',
      fn: () =>
        createHandoff(mockReportId, mockAccessToken, {
          channel: 'CPCB_EMAIL',
          subject: validSubject,
          body: validBody,
          user_approved: true,
        }),
      status: 404,
      code: 'REPORT_ACCESS_DENIED',
      expected: /Report access denied.*30 days by default/i,
    },
    {
      name: 'createHandoff 409 COMPLAINT_DRAFT_REQUIRED',
      fn: () =>
        createHandoff(mockReportId, mockAccessToken, {
          channel: 'CPCB_EMAIL',
          subject: validSubject,
          body: validBody,
          user_approved: true,
        }),
      status: 409,
      code: 'COMPLAINT_DRAFT_REQUIRED',
      expected: /Prepare a complaint draft before opening/i,
    },
    {
      name: 'createHandoff 409 CHANNEL_NOT_AVAILABLE',
      fn: () =>
        createHandoff(mockReportId, mockAccessToken, {
          channel: 'CPCB_EMAIL',
          subject: validSubject,
          body: validBody,
          user_approved: true,
        }),
      status: 409,
      code: 'CHANNEL_NOT_AVAILABLE',
      expected: /This destination is not currently available/i,
    },
    {
      name: 'createHandoff 422 USER_APPROVAL_REQUIRED',
      fn: () =>
        createHandoff(mockReportId, mockAccessToken, {
          channel: 'CPCB_EMAIL',
          subject: validSubject,
          body: validBody,
          user_approved: false,
        }),
      status: 422,
      code: 'USER_APPROVAL_REQUIRED',
      expected: /Please approve the complaint text and destination/i,
    },
    {
      name: 'createHandoff 422 VALIDATION_ERROR',
      fn: () =>
        createHandoff(mockReportId, mockAccessToken, {
          channel: 'CPCB_EMAIL',
          subject: validSubject,
          body: validBody,
          user_approved: true,
        }),
      status: 422,
      code: 'VALIDATION_ERROR',
      expected: /Validation failed/i,
    },
    {
      name: 'createHandoff 503',
      fn: () =>
        createHandoff(mockReportId, mockAccessToken, {
          channel: 'CPCB_EMAIL',
          subject: validSubject,
          body: validBody,
          user_approved: true,
        }),
      status: 503,
      code: 'HANDOFF_PERSISTENCE_FAILED',
      expected: /temporarily unavailable/i,
    },
    {
      name: 'confirmSubmission 404 SUBMISSION_NOT_FOUND',
      fn: () =>
        confirmSubmission(mockReportId, mockAccessToken, {
          submission_id: 'sub_missing',
        }),
      status: 404,
      code: 'SUBMISSION_NOT_FOUND',
      expected: /could not be found for your report/i,
    },
    {
      name: 'confirmSubmission 409 SUBMISSION_NOT_CONFIRMABLE',
      fn: () =>
        confirmSubmission(mockReportId, mockAccessToken, {
          submission_id: 'sub_bad_state',
        }),
      status: 409,
      code: 'SUBMISSION_NOT_CONFIRMABLE',
      expected: /cannot be confirmed in its current state/i,
    },
    {
      name: 'listSubmissions 404 REPORT_ACCESS_DENIED',
      fn: () => listSubmissions(mockReportId, mockAccessToken),
      status: 404,
      code: 'REPORT_ACCESS_DENIED',
      expected: /Report access denied.*30 days by default/i,
    },
  ])('maps $name error cleanly without token in URL', async ({ fn, status, code, expected }) => {
    const fetchSpy = vi.fn().mockResolvedValueOnce({
      ok: false,
      status,
      json: async () => ({
        error: {
          code,
          message: code === 'VALIDATION_ERROR' ? 'Validation failed.' : undefined,
        },
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    await expect(fn()).rejects.toThrow(expected);
    expect(String(fetchSpy.mock.calls[0][0])).not.toContain(mockAccessToken);
  });

  it('maps network failure cleanly for createHandoff', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'))
    );

    await expect(
      createHandoff(mockReportId, mockAccessToken, {
        channel: 'CPCB_EMAIL',
        subject: validSubject,
        body: validBody,
        user_approved: true,
      })
    ).rejects.toThrow(/Unable to connect to Nigrani AI backend service/i);
  });

  it('refreshes submission list when refreshTrigger increments', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({ report_id: mockReportId, submissions: [] }),
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    const { rerender } = render(
      <SubmissionStatusList
        reportId={mockReportId}
        accessToken={mockAccessToken}
        refreshTrigger={0}
      />
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    rerender(
      <SubmissionStatusList
        reportId={mockReportId}
        accessToken={mockAccessToken}
        refreshTrigger={1}
      />
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(2);
    });
  });
});
