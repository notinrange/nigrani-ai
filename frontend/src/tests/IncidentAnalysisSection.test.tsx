import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { IncidentAnalysisSection } from '../components/analysis/IncidentAnalysisSection';
import { IncidentAnalysisResponse } from '../types/analysis';

describe('IncidentAnalysisSection Component', () => {
  const mockReportId = 'rep_test_001';
  const mockReference = 'NG-2026-TEST99';
  const mockAccessToken = 'sec_token_valid_123';

  const mockAnalysisResponse: IncidentAnalysisResponse = {
    report_id: mockReportId,
    analysis_id: 'anl_test_999',
    provider: 'adk_gemini',
    model_name: 'gemini-2.0-flash',
    prompt_version: 'v1.0.0',
    schema_version: 'v1.0.0',
    created_at: '2026-11-10T20:00:00Z',
    result: {
      incident_category: 'garbage_accumulation',
      factual_summary:
        'A large accumulation of uncollected municipal solid waste along a roadside footpath.',
      visual_observations: [
        'Discarded single-use plastics and packaging materials.',
        'Spillage extending across pedestrian walkway.',
      ],
      visible_evidence: [
        'Visible plastic bags and organic decay.',
        'Obstructed road shoulder adjacent to drain.',
      ],
      uncertainties: [
        'Depth of pile cannot be verified from a single 2D photograph.',
        'Underlying source of dumping remains unverified.',
      ],
      confidence_level: 'high',
      requires_human_review: true,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders initial idle state with heading, description, and primary CTA button', () => {
    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={true}
      />
    );

    // Expected heading and description from specification
    expect(screen.getByText('Environmental Incident Analysis')).toBeInTheDocument();
    expect(
      screen.getByText(
        /Analyse your submitted photograph and incident description using AI to identify potential environmental issues and visible evidence\./i
      )
    ).toBeInTheDocument();

    // Primary CTA button
    const ctaButton = screen.getByRole('button', { name: /Analyse Incident with AI/i });
    expect(ctaButton).toBeInTheDocument();
  });

  it('calls POST /api/v1/reports/{report_id}/analysis with X-Report-Access-Token header and empty body', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockAnalysisResponse,
    });
    vi.stubGlobal('fetch', fetchSpy);

    const onComplete = vi.fn();

    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={true}
        onAnalysisComplete={onComplete}
      />
    );

    const ctaButton = screen.getByRole('button', { name: /Analyse Incident with AI/i });
    fireEvent.click(ctaButton);

    await waitFor(() => {
      expect(fetchSpy).toHaveBeenCalledTimes(1);
    });

    const [requestUrl, requestOptions] = fetchSpy.mock.calls[0];
    expect(requestUrl).toContain(`/api/v1/reports/${mockReportId}/analysis`);
    expect(requestOptions.method).toBe('POST');
    expect(requestOptions.headers['X-Report-Access-Token']).toBe(mockAccessToken);
    expect(requestOptions.headers['Accept']).toBe('application/json');
    // Body must be empty / not set
    expect(requestOptions.body).toBeUndefined();

    // Callback invoked
    expect(onComplete).toHaveBeenCalledWith(mockAnalysisResponse);
  });

  it('displays loading state and prevents duplicate clicks while analysing', async () => {
    let resolvePromise: (value: any) => void;
    const pendingPromise = new Promise((resolve) => {
      resolvePromise = resolve;
    });

    const fetchSpy = vi.fn().mockImplementation(() => pendingPromise);
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={true}
      />
    );

    const ctaButton = screen.getByRole('button', { name: /Analyse Incident with AI/i });
    fireEvent.click(ctaButton);

    // Verify loading indicator is present with polite aria-live status
    const statusRegion = screen.getByRole('status');
    expect(statusRegion).toHaveAttribute('aria-live', 'polite');
    expect(statusRegion).toHaveAttribute('aria-busy', 'true');
    expect(
      screen.getByText(/Analyzing Incident Evidence with AI\.\.\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Reviewing the photo and your description\. This can take up to 30 seconds\./i)
    ).toBeInTheDocument();
    expect(
      screen.queryByText(/Examining photograph signatures/i)
    ).not.toBeInTheDocument();

    // Verify loading button is disabled
    const loadingBtn = screen.getByRole('button', { name: /Analyzing Incident with AI\.\.\./i });
    expect(loadingBtn).toBeDisabled();

    // Multiple clicks do not trigger additional fetch requests
    fireEvent.click(loadingBtn);
    expect(fetchSpy).toHaveBeenCalledTimes(1);

    // Resolve the promise
    resolvePromise!({
      ok: true,
      status: 200,
      json: async () => mockAnalysisResponse,
    });

    await waitFor(() => {
      expect(screen.getByText('Garbage Accumulation')).toBeInTheDocument();
    });
  });

  it('renders all required assessment sections with human review disclaimer', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockAnalysisResponse,
    });
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={true}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Analyse Incident with AI/i }));

    await waitFor(() => {
      expect(screen.getByText('Garbage Accumulation')).toBeInTheDocument();
    });

    // 1. Category label
    expect(screen.getByText('Garbage Accumulation')).toBeInTheDocument();

    // 2. Confidence level badge
    expect(screen.getByText('High Confidence')).toBeInTheDocument();

    // 3. Factual summary
    expect(
      screen.getByText(/A large accumulation of uncollected municipal solid waste/i)
    ).toBeInTheDocument();

    // 4. Visual observations
    expect(screen.getByText('Discarded single-use plastics and packaging materials.')).toBeInTheDocument();
    expect(screen.getByText('Spillage extending across pedestrian walkway.')).toBeInTheDocument();

    // 5. Visible evidence
    expect(screen.getByText('Visible plastic bags and organic decay.')).toBeInTheDocument();
    expect(screen.getByText('Obstructed road shoulder adjacent to drain.')).toBeInTheDocument();

    // 6. Uncertainties
    expect(
      screen.getByText('Depth of pile cannot be verified from a single 2D photograph.')
    ).toBeInTheDocument();

    // 7. Human review requirement exact text
    expect(
      screen.getByText(
        'AI findings are preliminary and must be reviewed before being used in an official complaint.'
      )
    ).toBeInTheDocument();

    // Clearly labeled as AI-generated
    expect(screen.getByText('AI-Generated')).toBeInTheDocument();
    expect(screen.getByText('Advisory AI')).toBeInTheDocument();

    // Provenance metadata
    expect(screen.getByText(/Model: gemini-2\.0-flash/i)).toBeInTheDocument();
    expect(screen.getByText(/Provider: adk_gemini/i)).toBeInTheDocument();

    // Reload saved result button replaces misleading Re-check label
    expect(screen.getByRole('button', { name: /Reload saved result/i })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Re-check/i })).not.toBeInTheDocument();
  });

  it('renders cached initial analysis immediately without calling API', () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={true}
        initialAnalysis={mockAnalysisResponse}
      />
    );

    // Rendered directly from cached props
    expect(screen.getByText('Garbage Accumulation')).toBeInTheDocument();
    expect(screen.getByText('High Confidence')).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: /Analyse Incident with AI/i })).not.toBeInTheDocument();

    // No API call made on load
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('guards against missing AI consent without calling API', async () => {
    const fetchSpy = vi.fn();
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={false} // Consent withheld
      />
    );

    const ctaButton = screen.getByRole('button', { name: /Analyse Incident with AI/i });
    fireEvent.click(ctaButton);

    // API must NEVER be called without consent
    expect(fetchSpy).not.toHaveBeenCalled();

    // Consent warning displayed
    expect(screen.getByText(/AI Processing Consent Required/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Analysis cannot proceed without resident consent/i)
    ).toBeInTheDocument();
  });

  it('handles 401 / 404 unauthorized and access denied errors cleanly', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: false,
      status: 404,
      json: async () => ({
        error: {
          code: 'REPORT_ACCESS_DENIED',
          message: 'Report access denied: The access token is incorrect, expired, or the report does not exist.',
        },
      }),
    });
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken="wrong_token"
        hasAiConsent={true}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Analyse Incident with AI/i }));

    await waitFor(() => {
      expect(screen.getByText(/Unauthorized: Report Access Token Required/i)).toBeInTheDocument();
    });

    expect(
      screen.getByText(/Report access denied: The access token is incorrect, expired, or the report does not exist\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Access tokens expire after a limited period \(30 days by default\)\./i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/7 days/i)).not.toBeInTheDocument();
    expect(screen.getByRole('alert')).toHaveAttribute('aria-live', 'assertive');
  });

  it('handles retryable service errors and provides Retry Analysis button', async () => {
    const fetchSpy = vi
      .fn()
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({
          error: {
            code: 'AI_ANALYSIS_FAILED',
            message: 'AI provider is temporarily busy. Please retry.',
          },
        }),
      })
      .mockResolvedValueOnce({
        ok: true,
        status: 200,
        json: async () => mockAnalysisResponse,
      });
    vi.stubGlobal('fetch', fetchSpy);

    render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={true}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Analyse Incident with AI/i }));

    await waitFor(() => {
      expect(screen.getByText(/Analysis Request Failed/i)).toBeInTheDocument();
    });

    // Retry button is available
    const retryBtn = screen.getByRole('button', { name: /Retry Analysis/i });
    expect(retryBtn).toBeInTheDocument();

    // Click retry
    fireEvent.click(retryBtn);

    await waitFor(() => {
      expect(screen.getByText('Garbage Accumulation')).toBeInTheDocument();
    });

    expect(fetchSpy).toHaveBeenCalledTimes(2);
  });

  it('never exposes raw access tokens in URLs or rendered text', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => mockAnalysisResponse,
    });
    vi.stubGlobal('fetch', fetchSpy);

    const { container } = render(
      <IncidentAnalysisSection
        reportId={mockReportId}
        reference={mockReference}
        accessToken={mockAccessToken}
        hasAiConsent={true}
      />
    );

    fireEvent.click(screen.getByRole('button', { name: /Analyse Incident with AI/i }));

    await waitFor(() => {
      expect(screen.getByText('Garbage Accumulation')).toBeInTheDocument();
    });

    // Check that access token never appears anywhere in the rendered HTML
    expect(container.innerHTML).not.toContain(mockAccessToken);
  });
});
