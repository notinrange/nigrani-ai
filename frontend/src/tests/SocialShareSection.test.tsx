import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SocialShareSection } from '../components/social/SocialShareSection';
import { DashboardShell } from '../components/dashboard/DashboardShell';
import { IncidentAnalysisResponse } from '../types/analysis';
import { ComplaintDraftResponse } from '../types/complaint';
import { StoredReportSession } from '../types/report';
import { SocialDraftResponse } from '../types/social';

describe('FE-4 SocialShareSection', () => {
  const mockReportId = 'rep_fe4_001';
  const mockReference = 'NG-2026-SOC001';
  const mockAccessToken = 'tok_secret_fe4_social';

  const mockXDraft: SocialDraftResponse = {
    submission_id: 'sub_soc_x_001',
    platform: 'X',
    channel: 'CPCB_SOCIAL_X',
    status: 'SOCIAL_READY',
    text: 'Resident-reported concern in Bhalswa Dairy:\nPossible garbage accumulation.\nConcerned authorities, please verify.',
    character_count: 111,
    character_limit: 280,
    public_locality: 'Bhalswa Dairy',
    image_included: false,
    privacy_notes: [
      'Your name, phone, email, landmark and exact coordinates are never included.',
      'No photo is included: faces and number plates cannot be blurred reliably yet.',
      'An operator reviews the text before anything is posted.',
    ],
    publishing_note:
      "Not published. A Nigrani AI operator will check accuracy, privacy and tone, then may post it manually from Nigrani AI's own account. A social post is not an official complaint or acknowledgement.",
    created_at: '2026-12-19T10:00:00Z',
  };

  const mockFacebookDraft: SocialDraftResponse = {
    ...mockXDraft,
    submission_id: 'sub_soc_fb_001',
    platform: 'FACEBOOK',
    channel: 'CPCB_SOCIAL_FACEBOOK',
    character_count: 342,
    character_limit: null,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('starts with no platform selected, unchecked consent box, and gates Prepare post draft button', () => {
    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    const xRadio = screen.getByRole('radio', { name: 'X' }) as HTMLInputElement;
    const fbRadio = screen.getByRole('radio', {
      name: 'Facebook',
    }) as HTMLInputElement;
    const consentCheckbox = screen.getByLabelText(
      /I consent to public sharing of this incident on Nigrani AI's social accounts/i
    ) as HTMLInputElement;
    const submitBtn = screen.getByRole('button', {
      name: /Prepare post draft/i,
    });

    expect(xRadio.checked).toBe(false);
    expect(fbRadio.checked).toBe(false);
    expect(consentCheckbox.checked).toBe(false);
    expect(submitBtn).toBeDisabled();

    // Consent alone does not enable submit
    fireEvent.click(consentCheckbox);
    expect(submitBtn).toBeDisabled();

    // Selecting platform resets consent and keeps submit disabled
    fireEvent.click(xRadio);
    expect(xRadio.checked).toBe(true);
    expect(consentCheckbox.checked).toBe(false);
    expect(submitBtn).toBeDisabled();

    // Both selected and ticked enables submit
    fireEvent.click(consentCheckbox);
    expect(consentCheckbox.checked).toBe(true);
    expect(submitBtn).toBeEnabled();
  });

  it('submits exact request body, renders X draft with line breaks, / 280 count, privacy/publishing notes, and no photo or publish controls', async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockXDraft,
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    const { container } = render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(
        /I consent to public sharing of this incident on Nigrani AI's social accounts/i
      )
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const [calledUrl, calledInit] = fetchSpy.mock.calls[0];
    expect(calledUrl).toContain(`/api/v1/reports/${mockReportId}/social-drafts`);
    expect(calledUrl).not.toContain(mockAccessToken);
    expect(calledInit.method).toBe('POST');
    expect(calledInit.headers['X-Report-Access-Token']).toBe(mockAccessToken);

    const parsedBody = JSON.parse(calledInit.body as string) as Record<
      string,
      unknown
    >;
    expect(Object.keys(parsedBody).sort()).toEqual([
      'consent_public_sharing',
      'platform',
    ]);
    expect(parsedBody).toEqual({
      platform: 'X',
      consent_public_sharing: true,
    });

    // Status wording and exact text with line breaks preserved
    expect(
      await screen.findByText('Draft ready — not published')
    ).toBeInTheDocument();
    const textEl = screen.getByLabelText('Social post draft text');
    expect(textEl.textContent).toBe(mockXDraft.text);
    expect(textEl.textContent).toContain('\n');

    // Broad locality and X count with limit
    expect(screen.getByText(/Broad area: Bhalswa Dairy/i)).toBeInTheDocument();
    expect(screen.getByText('111 / 280')).toBeInTheDocument();

    // Privacy notes & publishing note
    mockXDraft.privacy_notes.forEach((note) => {
      expect(screen.getByText(note)).toBeInTheDocument();
    });
    expect(screen.getByText(mockXDraft.publishing_note)).toBeInTheDocument();

    // No photo notice and zero <img> elements
    expect(screen.getByText('No photo will be posted')).toBeInTheDocument();
    expect(container.querySelectorAll('img')).toHaveLength(0);

    // No post/publish/share-now buttons or social links
    // Action-verb buttons only; "Copy post text" / "Prepare post draft" are allowed.
    expect(
      screen.queryByRole('button', { name: /^\s*(post|publish|share)\b/i })
    ).not.toBeInTheDocument();
    expect(container.textContent).not.toMatch(/\b(has been|was) (posted|published)\b/i);
    expect(screen.queryAllByRole('link')).toHaveLength(0);

    // Never leaks access token
    expect(container.innerHTML).not.toContain(mockAccessToken);
  });

  it('shows character count without limit for Facebook and requires re-consent when switching platform', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockXDraft,
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockFacebookDraft,
      } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(
        /I consent to public sharing of this incident on Nigrani AI's social accounts/i
      )
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    expect(await screen.findByText('111 / 280')).toBeInTheDocument();

    // Switch to the other platform (Facebook)
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare for the other platform/i })
    );

    const fbRadio = screen.getByRole('radio', {
      name: 'Facebook',
    }) as HTMLInputElement;
    const consentCheckbox = screen.getByLabelText(
      /I consent to public sharing of this incident on Nigrani AI's social accounts/i
    ) as HTMLInputElement;
    const submitBtn = screen.getByRole('button', {
      name: /Prepare post draft/i,
    });

    expect(fbRadio.checked).toBe(true);
    expect(consentCheckbox.checked).toBe(false);
    expect(submitBtn).toBeDisabled();

    // Re-consent and prepare Facebook draft
    fireEvent.click(consentCheckbox);
    fireEvent.click(submitBtn);

    expect(await screen.findByText('342 characters')).toBeInTheDocument();
    expect(screen.queryByText(/342\s*\//)).not.toBeInTheDocument();
  });

  it('handles copy success and failure honestly without claiming failed copy succeeded', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockXDraft,
      } as Response)
    );

    const writeTextSpy = vi.fn().mockResolvedValueOnce(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextSpy },
    });

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(
        /I consent to public sharing of this incident on Nigrani AI's social accounts/i
      )
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    const copyBtn = await screen.findByRole('button', {
      name: /Copy post text/i,
    });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(mockXDraft.text);
    });
    expect(
      await screen.findByRole('button', { name: /Copied post text/i })
    ).toBeInTheDocument();

    // Now test copy failure
    writeTextSpy.mockRejectedValueOnce(new Error('Clipboard blocked'));
    fireEvent.click(screen.getByRole('button', { name: /Copied post text/i }));
    expect(await screen.findByText(/Copy failed/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Copied post text/i })
    ).not.toBeInTheDocument();
  });

  it.each([
    {
      name: '401 REPORT_ACCESS_TOKEN_REQUIRED',
      status: 401,
      code: 'REPORT_ACCESS_TOKEN_REQUIRED',
      message: 'Token required.',
      expected: /Access token is required to prepare a social post draft/i,
    },
    {
      name: '404 REPORT_ACCESS_DENIED',
      status: 404,
      code: 'REPORT_ACCESS_DENIED',
      message: 'Denied.',
      expected: /Report access denied.*30 days by default/i,
    },
    {
      name: '409 REVIEW_REQUIRED',
      status: 409,
      code: 'REVIEW_REQUIRED',
      message: 'Review required.',
      expected: /prepare a complaint draft before creating a social post draft/i,
    },
    {
      name: '422 PUBLIC_SHARING_CONSENT_REQUIRED',
      status: 422,
      code: 'PUBLIC_SHARING_CONSENT_REQUIRED',
      message: 'Consent required.',
      expected: /separate public-sharing consent box/i,
    },
    {
      name: '422 VALIDATION_ERROR',
      status: 422,
      code: 'VALIDATION_ERROR',
      message: 'Invalid platform.',
      expected: /Invalid platform\./i,
    },
    {
      name: '503 SOCIAL_DRAFT_PERSISTENCE_FAILED with backend message',
      status: 503,
      code: 'SOCIAL_DRAFT_PERSISTENCE_FAILED',
      message: 'Database temporarily unavailable.',
      expected: /Database temporarily unavailable\./i,
    },
    {
      name: '503 generic status fallback via friendlyMessage',
      status: 503,
      code: 'SERVICE_UNAVAILABLE',
      message: undefined,
      expected: /social post draft service is temporarily unavailable/i,
    },
  ])(
    'displays clear error message for $name without exposing access token',
    async ({ status, code, message, expected }) => {
      const fetchSpy = vi.fn().mockResolvedValueOnce({
        ok: false,
        status,
        json: async () => ({
          error: {
            code,
            ...(message ? { message } : {}),
          },
        }),
      } as Response);
      vi.stubGlobal('fetch', fetchSpy);

      const { container } = render(
        <SocialShareSection
          reportId={mockReportId}
          accessToken={mockAccessToken}
        />
      );

      fireEvent.click(screen.getByRole('radio', { name: 'X' }));
      fireEvent.click(
        screen.getByLabelText(
          /I consent to public sharing of this incident on Nigrani AI's social accounts/i
        )
      );
      fireEvent.click(
        screen.getByRole('button', { name: /Prepare post draft/i })
      );

      expect(await screen.findByText(expected)).toBeInTheDocument();
      expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
      expect(String(fetchSpy.mock.calls[0][0])).not.toContain(mockAccessToken);
      expect(container.innerHTML).not.toContain(mockAccessToken);
    }
  );

  it('displays clear error message on network failure', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockRejectedValueOnce(new TypeError('Failed to fetch'))
    );

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(
        /I consent to public sharing of this incident on Nigrani AI's social accounts/i
      )
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    expect(
      await screen.findByText(/Unable to connect to Nigrani AI backend service/i)
    ).toBeInTheDocument();
  });

  it('is hidden in DashboardShell before a complaint draft exists and shown after draft creation', async () => {
    const analysis: IncidentAnalysisResponse = {
      report_id: mockReportId,
      analysis_id: 'anl_fe4_001',
      provider: 'mock',
      model_name: 'mock',
      prompt_version: 'v1',
      schema_version: 'v1',
      created_at: '2026-12-19T09:00:00Z',
      result: {
        incident_category: 'garbage_accumulation',
        factual_summary: 'Waste piled beside a roadside drain.',
        visual_observations: ['Mixed litter visible.'],
        visible_evidence: ['Roadside pile.'],
        uncertainties: ['Source unknown.'],
        confidence_level: 'medium',
        requires_human_review: true,
      },
    };

    const draftResponse: ComplaintDraftResponse = {
      report_id: mockReportId,
      reference: mockReference,
      reviewed_category: 'garbage_accumulation',
      route: {
        status: 'SUGGESTED',
        recommended_channel: 'MCD_GUIDED',
        reason: 'Suggested for this category.',
      },
      channels: [
        {
          channel: 'MCD_GUIDED',
          label: 'MCD official portal',
          kind: 'PORTAL',
          destination: 'https://mcdonline.nic.in/',
          recommended: true,
        },
      ],
      draft: {
        subject: 'Report NG-2026-SOC001: garbage accumulation',
        body: 'Dear Sir/Madam, I observed mixed waste beside the roadside drain.',
      },
      contact_included: false,
      coordinates_included: false,
      attachment_instruction: 'Attach the original photo yourself.',
      disclaimer: 'Nigrani AI is independent.',
      generated_at: '2026-12-19T09:30:00Z',
    };

    vi.stubGlobal(
      'fetch',
      vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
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
          json: async () => draftResponse,
        } as Response;
      })
    );

    const session: StoredReportSession = {
      report_id: mockReportId,
      reference: mockReference,
      access_token: mockAccessToken,
      status: 'ANALYZED',
      created_at: '2026-12-19T08:00:00Z',
      locality: 'Bhalswa Dairy, Delhi',
      description: 'Waste piled beside roadside drain.',
      has_coordinates: false,
      include_contact_in_complaint: false,
      has_ai_consent: true,
      analysis,
    };

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={session}
        onClearSession={vi.fn()}
      />
    );

    // Hidden before complaint draft exists
    expect(
      screen.queryByText('Optional: public awareness post')
    ).not.toBeInTheDocument();

    // Complete FE-2 review to generate complaint draft
    fireEvent.click(
      screen.getByLabelText(
        /I have reviewed this assessment and it reflects what I saw/i
      )
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare complaint draft/i })
    );

    // Visible once complaint draft exists
    expect(
      await screen.findByText('Optional: public awareness post')
    ).toBeInTheDocument();
  });
});
