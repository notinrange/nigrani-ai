import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { AssessmentReviewForm } from '../components/complaint/AssessmentReviewForm';
import { ComplaintPreview } from '../components/complaint/ComplaintPreview';
import { DashboardShell } from '../components/dashboard/DashboardShell';
import { IncidentAnalysisResponse } from '../types/analysis';
import { ComplaintDraftResponse } from '../types/complaint';
import { StoredReportSession } from '../types/report';

describe('FE-2 Complaint Flow (AssessmentReviewForm & ComplaintPreview)', () => {
  const mockReportId = 'rep_fe2_001';
  const mockReference = 'NG-2026-ABC234';
  const mockAccessToken = 'tok_super_secret_fe2';

  const mockAnalysis: IncidentAnalysisResponse = {
    report_id: mockReportId,
    analysis_id: 'anl_fe2_001',
    provider: 'mock',
    model_name: 'mock',
    prompt_version: 'incident-analysis-prompt-v1',
    schema_version: 'incident-analysis-result-v1',
    created_at: '2026-12-19T10:00:00Z',
    result: {
      incident_category: 'garbage_accumulation',
      factual_summary: 'Mixed waste is piled beside the road next to a drain.',
      visual_observations: ['Plastic and household waste visible.'],
      visible_evidence: ['A roadside waste pile is visible.'],
      uncertainties: ['Source and duration are unknown.'],
      confidence_level: 'medium',
      requires_human_review: true,
    },
  };

  const mockSuggestedDraft: ComplaintDraftResponse = {
    report_id: mockReportId,
    reference: mockReference,
    reviewed_category: 'garbage_accumulation',
    route: {
      status: 'SUGGESTED',
      recommended_contact_id: 'contact_mcd_001',
      reason:
        'Suggested for this category in your area: Municipal Corporation of Delhi (MCD) (email). This is a suggestion, not a guarantee of jurisdiction; you choose where to send.',
    },
    channels: [
      {
        contact_id: 'contact_mcd_001',
        authority_name: 'Municipal Corporation of Delhi (MCD)',
        label: 'Municipal Corporation of Delhi (MCD) (email)',
        kind: 'EMAIL',
        destination: 'support-mcd@mcd.nic.in',
        recommended: true,
      },
      {
        contact_id: 'contact_cm_002',
        authority_name: 'CM Jan Sunwai (Delhi)',
        label: 'CM Jan Sunwai (Delhi) (official portal)',
        kind: 'PORTAL',
        destination: 'https://cmjansunwai.delhi.gov.in/onlineComplaint',
        recommended: false,
      },
    ],
    draft: {
      subject: 'Resident report NG-2026-ABC234: garbage accumulation at Bhalswa Dairy',
      body: 'Dear Sir/Madam,\n\nI observed mixed waste piled beside the road.',
    },
    contact_included: false,
    coordinates_included: false,
    attachment_instruction:
      'Attach the original incident photo yourself before sending or submitting. Nigrani AI cannot attach it for you.',
    disclaimer:
      'Nigrani AI is an independent citizen reporting tool, not a government department. This draft is not sent or submitted until you send or submit it yourself.',
    generated_at: '2026-12-19T10:05:00Z',
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('prefills category and summary from analysis and gates submit on human confirmation checkbox', () => {
    render(
      <AssessmentReviewForm
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        analysis={mockAnalysis}
        hasCoordinates={false}
        onDraftCreated={vi.fn()}
      />
    );

    const categorySelect = screen.getByLabelText(
      /Reviewed Incident Category/i
    ) as HTMLSelectElement;
    const summaryInput = screen.getByLabelText(
      /Reviewed Factual Summary/i
    ) as HTMLTextAreaElement;
    const confirmCheckbox = screen.getByLabelText(
      /I have reviewed this assessment and it reflects what I saw/i
    ) as HTMLInputElement;
    const submitBtn = screen.getByRole('button', {
      name: /Prepare complaint draft/i,
    });

    expect(categorySelect.value).toBe('garbage_accumulation');
    expect(summaryInput.value).toBe(mockAnalysis.result.factual_summary);
    expect(categorySelect.options).toHaveLength(7);
    expect(confirmCheckbox.checked).toBe(false);
    expect(submitBtn).toBeDisabled();

    // Coordinates checkbox must NOT render when report has no coordinates
    expect(
      screen.queryByLabelText(/Include map coordinates in the complaint/i)
    ).not.toBeInTheDocument();

    fireEvent.click(confirmCheckbox);
    expect(confirmCheckbox.checked).toBe(true);
    expect(submitBtn).toBeEnabled();
  });

  it('submits exact contract request body with changed category and no extra fields', async () => {
    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: mockReportId, submissions: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => mockSuggestedDraft,
      } as Response;
    });
    vi.stubGlobal('fetch', fetchSpy);

    const onDraftCreated = vi.fn();

    render(
      <AssessmentReviewForm
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        analysis={mockAnalysis}
        hasCoordinates={false}
        onDraftCreated={onDraftCreated}
      />
    );

    fireEvent.change(screen.getByLabelText(/Reviewed Incident Category/i), {
      target: { value: 'suspected_open_waste_burning' },
    });
    fireEvent.change(screen.getByLabelText(/Reviewed Factual Summary/i), {
      target: { value: 'Dark smoke rising from a small roadside pile.' },
    });
    fireEvent.click(
      screen.getByLabelText(/I have reviewed this assessment and it reflects what I saw/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Prepare complaint draft/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const [url, options] = fetchSpy.mock.calls[0];
    expect(url).toContain(`/api/v1/reports/${mockReportId}/complaint-draft`);
    expect(url).not.toContain(mockAccessToken);
    expect(options.method).toBe('POST');
    expect(options.headers['X-Report-Access-Token']).toBe(mockAccessToken);
    expect(options.headers['Content-Type']).toBe('application/json');

    const parsedBody = JSON.parse(options.body as string) as Record<string, unknown>;
    expect(Object.keys(parsedBody).sort()).toEqual([
      'human_confirmed',
      'reviewed_category',
      'reviewed_summary',
    ]);
    expect(parsedBody).toEqual({
      reviewed_category: 'suspected_open_waste_burning',
      reviewed_summary: 'Dark smoke rising from a small roadside pile.',
      human_confirmed: true,
    });
    expect(onDraftCreated).toHaveBeenCalledWith(mockSuggestedDraft, parsedBody);
  });

  it('renders coordinates checkbox unchecked by default only when coordinates exist and sends include_coordinates', async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => ({
        ...mockSuggestedDraft,
        coordinates_included: true,
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <AssessmentReviewForm
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        analysis={mockAnalysis}
        hasCoordinates={true}
        onDraftCreated={vi.fn()}
      />
    );

    const coordsCheckbox = screen.getByLabelText(
      /Include map coordinates in the complaint/i
    ) as HTMLInputElement;
    expect(coordsCheckbox.checked).toBe(false);

    fireEvent.click(coordsCheckbox);
    fireEvent.click(
      screen.getByLabelText(/I have reviewed this assessment and it reflects what I saw/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Prepare complaint draft/i }));

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const parsedBody = JSON.parse(fetchSpy.mock.calls[0][1].body as string) as Record<
      string,
      unknown
    >;
    expect(Object.keys(parsedBody).sort()).toEqual([
      'human_confirmed',
      'include_coordinates',
      'reviewed_category',
      'reviewed_summary',
    ]);
    expect(parsedBody.include_coordinates).toBe(true);
  });

  it.each([
    {
      name: '401 REPORT_ACCESS_TOKEN_REQUIRED',
      status: 401,
      code: 'REPORT_ACCESS_TOKEN_REQUIRED',
      message: 'Token required.',
      expectedText: /Access token is required to prepare this complaint draft/i,
    },
    {
      name: '404 REPORT_ACCESS_DENIED',
      status: 404,
      code: 'REPORT_ACCESS_DENIED',
      message: 'Denied.',
      expectedText: /Report access denied.*30 days by default/i,
    },
    {
      name: '409 ANALYSIS_NOT_READY',
      status: 409,
      code: 'ANALYSIS_NOT_READY',
      message: 'Analysis not ready.',
      expectedText: /Complete the AI analysis before preparing a complaint draft/i,
    },
    {
      name: '422 HUMAN_REVIEW_REQUIRED',
      status: 422,
      code: 'HUMAN_REVIEW_REQUIRED',
      message: 'Human review required.',
      expectedText: /Please confirm that you have reviewed the assessment/i,
    },
    {
      name: '422 VALIDATION_ERROR',
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Summary must be between 10 and 1000 characters.',
      expectedText: /Summary must be between 10 and 1000 characters\./i,
    },
    {
      name: '503 COMPLAINT_DRAFT_PERSISTENCE_FAILED',
      status: 503,
      code: 'COMPLAINT_DRAFT_PERSISTENCE_FAILED',
      message: 'Draft persistence unavailable.',
      expectedText: /Draft persistence unavailable\./i,
    },
  ])(
    'displays clear error message for $name without exposing access token',
    async ({ status, code, message, expectedText }) => {
      const fetchSpy = vi.fn().mockResolvedValueOnce({
        ok: false,
        status,
        json: async () => ({ error: { code, message } }),
      } as Response);
      vi.stubGlobal('fetch', fetchSpy);

      const { container } = render(
        <AssessmentReviewForm
          reportId={mockReportId}
          reference={mockReference}
          accessToken={mockAccessToken}
          analysis={mockAnalysis}
          hasCoordinates={false}
          onDraftCreated={vi.fn()}
        />
      );

      fireEvent.click(
        screen.getByLabelText(/I have reviewed this assessment and it reflects what I saw/i)
      );
      fireEvent.click(screen.getByRole('button', { name: /Prepare complaint draft/i }));

      expect(await screen.findByText(expectedText)).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
      expect(fetchSpy.mock.calls[0][0]).not.toContain(mockAccessToken);
      expect(container.innerHTML).not.toContain(mockAccessToken);
    }
  );

  it('displays clear error message on network failure', async () => {
    const fetchSpy = vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'));
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <AssessmentReviewForm
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        analysis={mockAnalysis}
        hasCoordinates={false}
        onDraftCreated={vi.fn()}
      />
    );

    fireEvent.click(
      screen.getByLabelText(/I have reviewed this assessment and it reflects what I saw/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Prepare complaint draft/i }));

    expect(
      await screen.findByText(/Unable to connect to Nigrani AI backend service/i)
    ).toBeInTheDocument();
  });

  it('preselects recommended destination, shows required disclosures, and hides handoff buttons', () => {
    render(
      <ComplaintPreview
        draftResponse={mockSuggestedDraft}
        onEditReview={vi.fn()}
      />
    );

    const mcdRadio = screen.getByRole('radio', {
      name: /Municipal Corporation of Delhi \(MCD\)/i,
    }) as HTMLInputElement;
    const cmRadio = screen.getByRole('radio', {
      name: /CM Jan Sunwai \(Delhi\)/i,
    }) as HTMLInputElement;

    expect(mcdRadio.checked).toBe(true);
    expect(cmRadio.checked).toBe(false);

    expect(screen.getByText(mockSuggestedDraft.route.reason)).toBeInTheDocument();
    expect(screen.getByText(/Your contact details are not included/i)).toBeInTheDocument();
    expect(screen.getByText(mockSuggestedDraft.attachment_instruction)).toBeInTheDocument();
    expect(screen.getByText(mockSuggestedDraft.disclaimer)).toBeInTheDocument();

    // FE-2 must NOT expose handoff, send, or submit buttons
    expect(screen.queryByRole('button', { name: /Open Gmail/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Open portal/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\bsend\b/i })).not.toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /\bsubmit\b/i })).not.toBeInTheDocument();
  });

  it('shows neutral notice and preselects nothing on NEEDS_MANUAL_REVIEW', () => {
    const manualReviewDraft: ComplaintDraftResponse = {
      ...mockSuggestedDraft,
      route: {
        status: 'NEEDS_MANUAL_REVIEW',
        recommended_contact_id: null,
        reason: 'Category is unclear; please choose a destination manually.',
      },
      channels: mockSuggestedDraft.channels.map((ch) => ({
        ...ch,
        recommended: false,
      })),
    };

    render(
      <ComplaintPreview
        draftResponse={manualReviewDraft}
        onEditReview={vi.fn()}
      />
    );

    expect(
      screen.getByText(/No destination is suggested for this report/i)
    ).toBeInTheDocument();

    const radios = screen.getAllByRole('radio') as HTMLInputElement[];
    expect(radios).toHaveLength(2);
    radios.forEach((radio) => {
      expect(radio.checked).toBe(false);
    });
  });

  it('shows empty-channels message and hides selector when no channels are configured', () => {
    const noChannelsDraft: ComplaintDraftResponse = {
      ...mockSuggestedDraft,
      route: {
        status: 'NEEDS_MANUAL_REVIEW',
        recommended_contact_id: null,
        reason: 'No verified destinations are currently configured.',
      },
      channels: [],
    };

    render(
      <ComplaintPreview
        draftResponse={noChannelsDraft}
        onEditReview={vi.fn()}
      />
    );

    expect(
      screen.getByText(/No verified destinations are configured yet\./i)
    ).toBeInTheDocument();
    expect(screen.queryAllByRole('radio')).toHaveLength(0);
  });

  it('allows editing subject/body locally and copies subject + blank line + body', async () => {
    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextSpy },
    });

    render(
      <ComplaintPreview
        draftResponse={{ ...mockSuggestedDraft, contact_included: true }}
        onEditReview={vi.fn()}
      />
    );

    expect(screen.getByText(/Your contact details are included/i)).toBeInTheDocument();

    const subjectInput = screen.getByLabelText(/Complaint Subject/i) as HTMLInputElement;
    const bodyInput = screen.getByLabelText(/Complaint Body/i) as HTMLTextAreaElement;

    fireEvent.change(subjectInput, {
      target: { value: 'Edited subject line' },
    });
    fireEvent.change(bodyInput, {
      target: { value: 'Edited complaint body paragraph.' },
    });

    expect(subjectInput.value).toBe('Edited subject line');
    expect(bodyInput.value).toBe('Edited complaint body paragraph.');

    fireEvent.click(screen.getByRole('button', { name: /Copy complaint text/i }));

    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledTimes(1);
    });
    expect(writeTextSpy).toHaveBeenCalledWith(
      'Edited subject line\n\nEdited complaint body paragraph.'
    );
    expect(
      await screen.findByRole('button', { name: /Copied complaint text/i })
    ).toBeInTheDocument();
  });

  it('wires DashboardShell review -> preview -> Edit review while keeping edited values', async () => {
    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: mockReportId, submissions: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => mockSuggestedDraft,
      } as Response;
    });
    vi.stubGlobal('fetch', fetchSpy);

    const sessionWithAnalysis: StoredReportSession = {
      report_id: mockReportId,
      reference: mockReference,
      access_token: mockAccessToken,
      status: 'ANALYZED',
      created_at: '2026-12-19T09:00:00Z',
      locality: 'Bhalswa Dairy, Delhi',
      description: 'Roadside mixed waste observed near drain.',
      has_coordinates: false,
      include_contact_in_complaint: false,
      has_ai_consent: true,
      analysis: mockAnalysis,
    };

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={sessionWithAnalysis}
        onClearSession={vi.fn()}
      />
    );

    const categorySelect = screen.getByLabelText(
      /Reviewed Incident Category/i
    ) as HTMLSelectElement;
    const summaryInput = screen.getByLabelText(
      /Reviewed Factual Summary/i
    ) as HTMLTextAreaElement;

    fireEvent.change(categorySelect, {
      target: { value: 'construction_dust_or_debris' },
    });
    fireEvent.change(summaryInput, {
      target: { value: 'Unsecured debris pile visible beside the road.' },
    });
    fireEvent.click(
      screen.getByLabelText(/I have reviewed this assessment and it reflects what I saw/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Prepare complaint draft/i }));

    expect(
      await screen.findByText('Complaint Draft Preview')
    ).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Edit review/i }));

    expect(
      (screen.getByLabelText(/Reviewed Incident Category/i) as HTMLSelectElement).value
    ).toBe('construction_dust_or_debris');
    expect(
      (screen.getByLabelText(/Reviewed Factual Summary/i) as HTMLTextAreaElement).value
    ).toBe('Unsecured debris pile visible beside the road.');
    // Values are kept, but the resident must confirm again before a new draft.
    expect(
      (
        screen.getByLabelText(
          /I have reviewed this assessment and it reflects what I saw/i
        ) as HTMLInputElement
      ).checked
    ).toBe(false);
    expect(screen.getByRole('button', { name: /Prepare complaint draft/i })).toBeDisabled();
  });

  it('never claims a copy succeeded when the clipboard write fails', async () => {
    Object.assign(navigator, {
      clipboard: { writeText: vi.fn().mockRejectedValue(new Error('denied')) },
    });

    render(<ComplaintPreview draftResponse={mockSuggestedDraft} onEditReview={vi.fn()} />);
    fireEvent.click(screen.getByRole('button', { name: /Copy complaint text/i }));

    expect(await screen.findByText(/Copy failed/i)).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Copied complaint text/i })).toBeNull();
  });
});
