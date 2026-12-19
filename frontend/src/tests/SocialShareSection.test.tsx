import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { SocialShareSection } from '../components/social/SocialShareSection';
import {
  SHARE_CARD_FILENAME,
  buildShareCardLines,
  drawShareCard,
  extractCategoryPhrase,
} from '../components/social/shareCard';
import { DashboardShell } from '../components/dashboard/DashboardShell';
import { IncidentAnalysisResponse } from '../types/analysis';
import { ComplaintDraftResponse } from '../types/complaint';
import { StoredReportSession } from '../types/report';
import { SocialDraftResponse } from '../types/social';

describe('FE-5 SocialShareSection (resident posts from own account)', () => {
  const mockReportId = 'rep_fe5_001';
  const mockReference = 'NG-2026-SOC001';
  const mockAccessToken = 'tok_secret_fe5_social';

  const mockXDraft: SocialDraftResponse = {
    submission_id: 'sub_soc_x_001',
    platform: 'X',
    channel: 'SOCIAL_X',
    status: 'SOCIAL_READY',
    text: 'Possible garbage accumulation reported in Bhalswa Dairy, Delhi.\nMixed waste piled beside the road.\n@MCD_Delhi please check and take action.',
    character_count: 138,
    character_limit: 280,
    public_locality: 'Bhalswa Dairy, Delhi',
    authority_tags: [
      {
        authority_name: 'Municipal Corporation of Delhi (MCD)',
        handle: 'MCD_Delhi',
        profile_url: 'https://x.com/MCD_Delhi',
      },
    ],
    share_url: 'https://x.com/intent/tweet?text=Possible%20garbage',
    image_included: false,
    privacy_notes: [
      'Your name, phone, email, landmark and exact coordinates are never included.',
      'This will be public on your own account.',
    ],
    posting_note:
      'Nothing is posted automatically. "Open X" fills in the text; check it and press Post yourself from your own account. A social post is not an official complaint.',
    created_at: '2026-12-19T10:00:00Z',
  };

  const mockFacebookDraft: SocialDraftResponse = {
    ...mockXDraft,
    submission_id: 'sub_soc_fb_001',
    platform: 'FACEBOOK',
    channel: 'SOCIAL_FACEBOOK',
    character_count: 342,
    character_limit: null,
    share_url: null,
    authority_tags: [
      {
        authority_name: 'Municipal Corporation of Delhi (MCD)',
        handle: null,
        profile_url: 'https://facebook.com/MCDDelhiOfficial',
      },
    ],
  };

  const mockInstagramDraft: SocialDraftResponse = {
    ...mockXDraft,
    submission_id: 'sub_soc_ig_001',
    platform: 'INSTAGRAM',
    channel: 'SOCIAL_INSTAGRAM',
    character_count: 290,
    character_limit: null,
    share_url: null,
    authority_tags: [
      {
        authority_name: 'Municipal Corporation of Delhi (MCD)',
        handle: 'mcd_delhi_official',
        profile_url: 'https://instagram.com/mcd_delhi_official',
      },
    ],
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    Object.assign(navigator, {
      share: undefined,
      canShare: undefined,
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('offers X, Facebook, and Instagram with none selected, unchecked consent box, and gates submit', () => {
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
    const igRadio = screen.getByRole('radio', {
      name: 'Instagram',
    }) as HTMLInputElement;
    const consentCheckbox = screen.getByLabelText(
      /public sharing on my own social media account/i
    ) as HTMLInputElement;
    const submitBtn = screen.getByRole('button', {
      name: /Prepare post draft/i,
    });

    expect(xRadio.checked).toBe(false);
    expect(fbRadio.checked).toBe(false);
    expect(igRadio.checked).toBe(false);
    expect(consentCheckbox.checked).toBe(false);
    expect(submitBtn).toBeDisabled();

    fireEvent.click(consentCheckbox);
    expect(submitBtn).toBeDisabled();

    fireEvent.click(igRadio);
    expect(igRadio.checked).toBe(true);
    expect(consentCheckbox.checked).toBe(false);
    expect(submitBtn).toBeDisabled();

    fireEvent.click(consentCheckbox);
    expect(submitBtn).toBeEnabled();

    // Intro copy reflects resident posting from own account
    expect(
      screen.getByText(/Nigrani AI never posts for you\./i)
    ).toBeInTheDocument();
  });

  it('renders X draft, opens share_url once with opener severed, removes old operator/photo block, and has no posted/published claims', async () => {
    const fetchSpy = vi.fn().mockResolvedValueOnce({
      ok: true,
      status: 200,
      json: async () => mockXDraft,
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    const openedTab = { opener: window } as unknown as Window;
    const openSpy = vi.spyOn(window, 'open').mockReturnValue(openedTab);

    const { container } = render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(/public sharing on my own social media account/i)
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
    expect(JSON.parse(calledInit.body as string)).toEqual({
      platform: 'X',
      consent_public_sharing: true,
    });

    // Status badge and exact text
    expect(
      await screen.findByText('Draft ready — you post it yourself')
    ).toBeInTheDocument();
    expect(screen.getByLabelText('Social post draft text').textContent).toBe(
      mockXDraft.text
    );
    expect(screen.getByText('138 / 280')).toBeInTheDocument();
    expect(
      screen.getByText(/Broad area: Bhalswa Dairy, Delhi/i)
    ).toBeInTheDocument();

    // Tagged authority + handle
    expect(
      screen.getByText('Municipal Corporation of Delhi (MCD)')
    ).toBeInTheDocument();
    expect(screen.getByText('@MCD_Delhi')).toBeInTheDocument();

    // Privacy notes & posting note
    mockXDraft.privacy_notes.forEach((note) => {
      expect(screen.getByText(note)).toBeInTheDocument();
    });
    expect(screen.getByText(mockXDraft.posting_note)).toBeInTheDocument();

    // Old operator / photo notice removed
    expect(screen.queryByText(/No photo will be posted/i)).not.toBeInTheDocument();
    expect(container.querySelectorAll('img')).toHaveLength(0);

    // Did NOT auto-open anything on draft load
    expect(openSpy).not.toHaveBeenCalled();

    // Clicking "Open X to post" opens share_url once and severs opener
    fireEvent.click(screen.getByRole('button', { name: /Open X to post/i }));
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith(mockXDraft.share_url, '_blank');
    expect(openedTab.opener).toBeNull();
    expect(screen.queryByText(/blocked the new tab/i)).not.toBeInTheDocument();

    // Never exposes token or claims posted/published
    expect(container.innerHTML).not.toContain(mockAccessToken);
    expect(container.textContent).not.toMatch(/\bpublished\b/i);
  });

  it('shows popup-blocked fallback link for X using share_url from response', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockXDraft,
      } as Response)
    );
    vi.spyOn(window, 'open').mockReturnValue(null);

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(/public sharing on my own social media account/i)
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    fireEvent.click(
      await screen.findByRole('button', { name: /Open X to post/i })
    );

    expect(
      screen.getByText(/Your browser blocked the new tab/i)
    ).toBeInTheDocument();
    const fallbackLink = screen.getByRole('link', { name: /Open X to post/i });
    expect(fallbackLink).toHaveAttribute('href', mockXDraft.share_url);
    expect(fallbackLink).toHaveAttribute('rel', 'noopener noreferrer');
  });

  it('copies text and opens profile_url once with opener severed for Facebook and Instagram', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockFacebookDraft,
      } as Response)
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockInstagramDraft,
      } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextSpy },
      share: undefined,
      canShare: undefined,
    });

    const fbTab = { opener: window } as unknown as Window;
    const igTab = { opener: window } as unknown as Window;
    const openSpy = vi
      .spyOn(window, 'open')
      .mockReturnValueOnce(fbTab)
      .mockReturnValueOnce(igTab);

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    // Facebook
    fireEvent.click(screen.getByRole('radio', { name: 'Facebook' }));
    fireEvent.click(
      screen.getByLabelText(/public sharing on my own social media account/i)
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    expect(await screen.findByText('342 characters')).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Open X to post/i })
    ).not.toBeInTheDocument();
    // Native share button hidden when navigator.canShare is missing
    expect(
      screen.queryByRole('button', { name: /Share…/i })
    ).not.toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: /Share to Facebook/i }));
    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(openSpy).toHaveBeenCalledWith(
      'https://facebook.com/MCDDelhiOfficial',
      '_blank'
    );
    // The clipboard write must start before the new tab takes focus.
    expect(writeTextSpy.mock.invocationCallOrder[0]).toBeLessThan(
      openSpy.mock.invocationCallOrder[0]
    );
    expect(fbTab.opener).toBeNull();
    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(mockFacebookDraft.text);
    });
    expect(
      await screen.findByText(
        /Text copied — paste it into your post \(Ctrl\+V or long-press → Paste\)/i
      )
    ).toBeInTheDocument();

    // Switch to Instagram (resets consent)
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare for another platform/i })
    );
    const consentCheckbox = screen.getByLabelText(
      /public sharing on my own social media account/i
    ) as HTMLInputElement;
    expect(consentCheckbox.checked).toBe(false);

    fireEvent.click(screen.getByRole('radio', { name: 'Instagram' }));
    fireEvent.click(consentCheckbox);
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    expect(await screen.findByText('290 characters')).toBeInTheDocument();
    expect(screen.getByText('@mcd_delhi_official')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Share to Instagram/i }));
    expect(openSpy).toHaveBeenCalledTimes(2);
    expect(openSpy).toHaveBeenLastCalledWith(
      'https://instagram.com/mcd_delhi_official',
      '_blank'
    );
    expect(igTab.opener).toBeNull();
  });

  it('still opens Facebook page and shows manual copy guidance when clipboard write fails', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockFacebookDraft,
      } as Response)
    );
    Object.assign(navigator, {
      clipboard: {
        writeText: vi.fn().mockRejectedValueOnce(new Error('Clipboard denied')),
      },
      share: undefined,
      canShare: undefined,
    });
    const fbTab = { opener: window } as unknown as Window;
    const openSpy = vi.spyOn(window, 'open').mockReturnValueOnce(fbTab);

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Facebook' }));
    fireEvent.click(
      screen.getByLabelText(/public sharing on my own social media account/i)
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    fireEvent.click(
      await screen.findByRole('button', { name: /Share to Facebook/i })
    );

    expect(openSpy).toHaveBeenCalledTimes(1);
    expect(fbTab.opener).toBeNull();
    expect(await screen.findByText(/Copy failed/i)).toBeInTheDocument();
    expect(
      screen.queryByText(/Text copied — paste it into your post/i)
    ).not.toBeInTheDocument();
  });

  it('shares PNG file and text via navigator.share when supported and ignores AbortError silently', async () => {
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockInstagramDraft,
      } as Response)
    );

    const mockCtx = {
      fillStyle: '',
      font: '',
      textBaseline: '',
      textAlign: '',
      fillRect: vi.fn(),
      fillText: vi.fn(),
      measureText: (txt: string) => ({ width: txt.length * 10 }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['fake-png'], { type: 'image/png' }));
    });

    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    const shareSpy = vi.fn().mockResolvedValueOnce(undefined);
    Object.assign(navigator, {
      clipboard: { writeText: writeTextSpy },
      canShare: vi.fn().mockReturnValue(true),
      share: shareSpy,
    });

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
        reviewedCategory="garbage_accumulation"
      />
    );

    fireEvent.click(screen.getByRole('radio', { name: 'Instagram' }));
    fireEvent.click(
      screen.getByLabelText(/public sharing on my own social media account/i)
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    const shareBtn = await screen.findByRole('button', { name: /Share…/i });
    fireEvent.click(shareBtn);

    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledTimes(1);
    });
    const sharePayload = shareSpy.mock.calls[0][0] as {
      files: File[];
      text: string;
      title: string;
    };
    expect(sharePayload.text).toBe(mockInstagramDraft.text);
    expect(sharePayload.files).toHaveLength(1);
    expect(sharePayload.files[0]).toBeInstanceOf(File);
    expect(sharePayload.files[0].type).toBe('image/png');

    // AbortError must not display any error message
    const abortErr = new Error('User cancelled');
    abortErr.name = 'AbortError';
    shareSpy.mockRejectedValueOnce(abortErr);
    fireEvent.click(shareBtn);

    await waitFor(() => {
      expect(shareSpy).toHaveBeenCalledTimes(2);
    });
    expect(screen.queryByRole('alert')).not.toBeInTheDocument();
  });

  it('draws only safe fields on the share card and downloads a PNG', async () => {
    const drawnStrings: string[] = [];
    const mockCtx = {
      fillStyle: '',
      font: '',
      textBaseline: '',
      textAlign: '',
      fillRect: vi.fn(),
      fillText: vi.fn((text: string) => {
        drawnStrings.push(text);
      }),
      measureText: (txt: string) => ({ width: txt.length * 10 }),
    };
    vi.spyOn(HTMLCanvasElement.prototype, 'getContext').mockReturnValue(
      mockCtx as unknown as CanvasRenderingContext2D
    );
    vi.spyOn(HTMLCanvasElement.prototype, 'toBlob').mockImplementation((cb) => {
      cb(new Blob(['fake-png'], { type: 'image/png' }));
    });
    const createObjUrlSpy = vi.fn(() => 'blob:share-card');
    const revokeObjUrlSpy = vi.fn();
    window.URL.createObjectURL = createObjUrlSpy;
    window.URL.revokeObjectURL = revokeObjUrlSpy;

    const categoryPhrase = extractCategoryPhrase(
      mockXDraft.text,
      'garbage_accumulation'
    );
    const input = {
      categoryPhrase,
      publicLocality: 'Bhalswa Dairy, Delhi',
      handles: ['@MCD_Delhi'],
    };

    const lines = buildShareCardLines(input);
    expect(lines).toEqual([
      'CITIZEN INCIDENT REPORT',
      'Garbage Accumulation reported',
      'Bhalswa Dairy, Delhi',
      '@MCD_Delhi',
      'via Nigrani AI — independent citizen tool',
    ]);

    const canvas = document.createElement('canvas');
    expect(drawShareCard(canvas, input)).toBe(true);
    const joined = drawnStrings.join(' ');
    expect(joined).toContain('Garbage Accumulation reported');
    expect(joined).toContain('Bhalswa Dairy, Delhi');
    expect(joined).toContain('@MCD_Delhi');
    expect(joined).toContain('via Nigrani AI — independent citizen tool');
    expect(joined).not.toContain(mockReference);
    expect(joined).not.toContain(mockAccessToken);
    expect(joined).not.toMatch(/98765|@example\.com|28\.74/);

    // Verify Download image triggers a PNG download
    vi.stubGlobal(
      'fetch',
      vi.fn().mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockXDraft,
      } as Response)
    );
    let downloadedName = '';
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName === 'a') {
        el.click = () => {
          downloadedName = el.getAttribute('download') || '';
        };
      }
      return el;
    });

    render(
      <SocialShareSection
        reportId={mockReportId}
        accessToken={mockAccessToken}
        reviewedCategory="garbage_accumulation"
      />
    );
    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(/public sharing on my own social media account/i)
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    fireEvent.click(
      await screen.findByRole('button', { name: /Download image/i })
    );
    await waitFor(() => {
      expect(downloadedName).toBe(SHARE_CARD_FILENAME);
    });
    expect(createObjUrlSpy).toHaveBeenCalledTimes(1);
    expect(revokeObjUrlSpy).toHaveBeenCalledWith('blob:share-card');
  });

  it('handles copy success and failure honestly', async () => {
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
      screen.getByLabelText(/public sharing on my own social media account/i)
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare post draft/i })
    );

    fireEvent.click(
      await screen.findByRole('button', { name: /Copy post text/i })
    );
    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledWith(mockXDraft.text);
    });
    expect(
      await screen.findByRole('button', { name: /Copied post text/i })
    ).toBeInTheDocument();

    writeTextSpy.mockRejectedValueOnce(new Error('Clipboard blocked'));
    fireEvent.click(screen.getByRole('button', { name: /Copied post text/i }));
    expect(await screen.findByText(/Copy failed/i)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Copied post text/i })
    ).not.toBeInTheDocument();
  });

  it('is hidden in DashboardShell before a complaint draft exists and shown after draft creation', async () => {
    const analysis: IncidentAnalysisResponse = {
      report_id: mockReportId,
      analysis_id: 'anl_fe5_001',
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
        recommended_contact_id: 'contact_mcd_001',
        reason: 'Suggested for this category.',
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
      state_code: 'DL',
      state_name: 'Delhi',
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

    expect(
      screen.queryByText('Optional: public awareness post')
    ).not.toBeInTheDocument();

    fireEvent.click(
      screen.getByLabelText(
        /I have reviewed this assessment and it reflects what I saw/i
      )
    );
    fireEvent.click(
      screen.getByRole('button', { name: /Prepare complaint draft/i })
    );

    expect(
      await screen.findByText('Optional: public awareness post')
    ).toBeInTheDocument();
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
      name: '422 VALIDATION_ERROR generic fallback',
      status: 422,
      code: 'VALIDATION_ERROR',
      message: undefined,
      expected: /X, Facebook, or Instagram/i,
    },
    {
      name: '503 generic status fallback via friendlyMessage',
      status: 503,
      code: 'SOCIAL_DRAFT_PERSISTENCE_FAILED',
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
        screen.getByLabelText(/public sharing on my own social media account/i)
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
});
