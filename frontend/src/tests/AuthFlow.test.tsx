import React from 'react';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const mockAuthState = vi.hoisted(() => ({
  authEnabled: false,
  signedIn: false,
  email: null as string | null,
  loading: false,
  bearerToken: null as string | null,
  signInWithGoogle: vi.fn().mockResolvedValue(undefined),
  signOut: vi.fn().mockResolvedValue(undefined),
}));

vi.mock('../services/auth', () => ({
  get authEnabled() {
    return mockAuthState.authEnabled;
  },
  getAccessToken: () => mockAuthState.bearerToken,
  signInWithGoogle: () => mockAuthState.signInWithGoogle(),
  signOut: () => mockAuthState.signOut(),
  useAuth: () => ({
    email: mockAuthState.email,
    signedIn: mockAuthState.signedIn,
    loading: mockAuthState.loading,
  }),
  AuthProvider: ({ children }: { children: React.ReactNode }) => children,
}));

import { Header } from '../components/common/Header';
import { ReportSuccessCard } from '../components/report/ReportSuccessCard';
import { MyReportsList } from '../components/dashboard/MyReportsList';
import { DashboardShell } from '../components/dashboard/DashboardShell';
import { IncidentAnalysisSection } from '../components/analysis/IncidentAnalysisSection';
import { AssessmentReviewForm } from '../components/complaint/AssessmentReviewForm';
import { HandoffActions } from '../components/complaint/HandoffActions';
import { SubmissionStatusList } from '../components/complaint/SubmissionStatusList';
import { SocialShareSection } from '../components/social/SocialShareSection';
import {
  fetchReportByReference,
  getMyReports,
} from '../services/api';
import { IncidentAnalysisResponse } from '../types/analysis';

describe('FE-7 Optional Google sign-in and My reports', () => {
  const bearer = 'sb_jwt_secret_bearer_token_123';
  const reportToken = 'tok_report_access_456';
  const reportId = 'rep_auth_001';

  const mockAnalysis: IncidentAnalysisResponse = {
    report_id: reportId,
    analysis_id: 'anl_auth_001',
    provider: 'mock',
    model_name: 'mock',
    prompt_version: 'v1',
    schema_version: 'v1',
    created_at: '2026-12-19T09:00:00Z',
    result: {
      incident_category: 'garbage_accumulation',
      factual_summary: 'Waste piled beside the road near the drain.',
      visual_observations: ['Mixed waste visible.'],
      visible_evidence: ['Roadside pile.'],
      uncertainties: ['Source unknown.'],
      confidence_level: 'medium',
      requires_human_review: true,
    },
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockAuthState.authEnabled = false;
    mockAuthState.signedIn = false;
    mockAuthState.email = null;
    mockAuthState.loading = false;
    mockAuthState.bearerToken = null;
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('hides sign-in UI completely when auth env vars are empty', () => {
    mockAuthState.authEnabled = false;
    render(<Header currentScreen="landing" onNavigate={vi.fn()} />);

    expect(
      screen.queryByRole('button', { name: /Sign in with Google/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Sign out/i })
    ).not.toBeInTheDocument();
  });

  it('shows Sign in with Google when signed out and email + Sign out when signed in', async () => {
    mockAuthState.authEnabled = true;
    mockAuthState.signedIn = false;

    const { rerender } = render(
      <Header currentScreen="landing" onNavigate={vi.fn()} />
    );

    expect(
      screen.getByRole('button', { name: /Sign in with Google/i })
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Optional\. Signing in saves your reports to your account/i)
    ).toBeInTheDocument();

    fireEvent.click(
      screen.getByRole('button', { name: /Sign in with Google/i })
    );
    expect(mockAuthState.signInWithGoogle).toHaveBeenCalledTimes(1);

    mockAuthState.signedIn = true;
    mockAuthState.email = 'resident@example.com';
    rerender(<Header currentScreen="landing" onNavigate={vi.fn()} />);

    expect(screen.getByText('resident@example.com')).toBeInTheDocument();
    const signOutBtn = screen.getByRole('button', { name: /Sign out/i });
    // The sign-in click leaves the button busy until its promise settles.
    await waitFor(() => expect(signOutBtn).not.toBeDisabled());
    fireEvent.click(signOutBtn);
    expect(mockAuthState.signOut).toHaveBeenCalledTimes(1);
  });

  it('sends no Authorization header when signed out, and sends both Bearer and X-Report-Access-Token when signed in', async () => {
    const fetchSpy = vi.fn().mockResolvedValue({
      ok: true,
      status: 200,
      json: async () => ({
        report_id: reportId,
        reference: 'NG-2026-AUTH01',
        description: 'Smoke observed.',
        locality: 'Bhalswa',
        submitted_at: '2026-12-19T09:00:00Z',
        status: 'RECEIVED',
        evidence: {
          mime_type: 'image/jpeg',
          size_bytes: 1024,
          signed_url: 'https://storage.example/img.jpg',
          signed_url_expires_at: '2099-01-01T00:00:00Z',
        },
        events: [],
      }),
    } as Response);
    vi.stubGlobal('fetch', fetchSpy);

    // Signed out
    await fetchReportByReference('NG-2026-AUTH01', reportToken);
    expect(fetchSpy.mock.calls[0][1].headers).toEqual({
      Accept: 'application/json',
      'X-Report-Access-Token': reportToken,
    });
    expect(fetchSpy.mock.calls[0][1].headers).not.toHaveProperty('Authorization');

    // Signed in
    mockAuthState.signedIn = true;
    mockAuthState.bearerToken = bearer;
    await fetchReportByReference('NG-2026-AUTH01', reportToken);
    expect(fetchSpy.mock.calls[1][1].headers).toEqual({
      Accept: 'application/json',
      'X-Report-Access-Token': reportToken,
      Authorization: `Bearer ${bearer}`,
    });
    expect(String(fetchSpy.mock.calls[1][0])).not.toContain(bearer);
    expect(String(fetchSpy.mock.calls[1][0])).not.toContain(reportToken);
  });

  it('maps 401 AUTH_INVALID and 503 AUTH_UNAVAILABLE cleanly', async () => {
    mockAuthState.signedIn = true;
    mockAuthState.bearerToken = bearer;

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: false,
          status: 401,
          json: async () => ({ error: { code: 'AUTH_INVALID', message: 'Invalid' } }),
        } as Response)
        .mockResolvedValueOnce({
          ok: false,
          status: 503,
          json: async () => ({ error: { code: 'AUTH_UNAVAILABLE', message: 'Down' } }),
        } as Response)
    );

    await expect(getMyReports()).rejects.toThrow(
      'Your sign-in has expired. Please sign in again.'
    );
    await expect(getMyReports()).rejects.toThrow(
      /Sign-in verification is temporarily unavailable/i
    );
  });

  it('shows Saved to your account message on ReportSuccessCard while keeping reference and access token', () => {
    mockAuthState.signedIn = true;
    mockAuthState.email = 'resident@example.com';

    render(
      <ReportSuccessCard
        report={{
          report_id: reportId,
          reference: 'NG-2026-SAVED1',
          access_token: reportToken,
          status: 'RECEIVED',
          created_at: '2026-12-19T10:00:00Z',
        }}
        onNavigateToDashboard={vi.fn()}
        onSubmitAnother={vi.fn()}
      />
    );

    expect(screen.getByText('NG-2026-SAVED1')).toBeInTheDocument();
    expect(screen.getByText(reportToken)).toBeInTheDocument();
    expect(
      screen.getByText(/Saved to your account\. You can reopen it from My reports\./i)
    ).toBeInTheDocument();
  });

  it('renders My reports empty state and populated list', async () => {
    mockAuthState.signedIn = true;
    mockAuthState.bearerToken = bearer;

    vi.stubGlobal(
      'fetch',
      vi
        .fn()
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({ email: 'resident@example.com', reports: [] }),
        } as Response)
        .mockResolvedValueOnce({
          ok: true,
          status: 200,
          json: async () => ({
            email: 'resident@example.com',
            reports: [
              {
                report_id: reportId,
                reference: 'NG-2026-MYRPT1',
                status: 'DRAFT_READY',
                locality: 'Bhalswa Dairy',
                state_name: 'Delhi',
                city: null,
                submitted_at: '2026-12-19T09:00:00Z',
              },
            ],
          }),
        } as Response)
    );

    const { unmount } = render(<MyReportsList onSelectReport={vi.fn()} />);
    expect(await screen.findByText('No reports yet.')).toBeInTheDocument();
    unmount();

    const onSelect = vi.fn();
    render(<MyReportsList onSelectReport={onSelect} />);
    expect(await screen.findByText('NG-2026-MYRPT1')).toBeInTheDocument();
    expect(screen.getByText('Bhalswa Dairy, Delhi')).toBeInTheDocument();
    expect(screen.getByText('DRAFT_READY')).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: /Open report/i }));
    expect(onSelect).toHaveBeenCalledWith(reportId);
  });

  it('allows analysis, draft, handoff, status list, and social draft while signed in with NO report access token', async () => {
    mockAuthState.signedIn = true;
    mockAuthState.bearerToken = bearer;

    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/analysis')) {
        return { ok: true, status: 200, json: async () => mockAnalysis } as Response;
      }
      if (url.includes('/complaint-draft')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            report_id: reportId,
            reference: 'NG-2026-AUTH01',
            reviewed_category: 'garbage_accumulation',
            route: { status: 'NEEDS_MANUAL_REVIEW', recommended_contact_id: null, reason: 'Manual' },
            channels: [],
            draft: { subject: 'Subject', body: 'Body text with enough characters.' },
            contact_included: false,
            coordinates_included: false,
            attachment_instruction: 'Attach photo.',
            disclaimer: 'Independent tool.',
            generated_at: '2026-12-19T09:05:00Z',
          }),
        } as Response;
      }
      if (url.includes('/handoff')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            submission_id: 'sub_1',
            contact_id: 'contact_1',
            authority_name: 'MCD',
            kind: 'EMAIL',
            status: 'COMPOSE_OPENED',
            destination: 'support-mcd@mcd.nic.in',
            compose_url: 'https://mail.google.com/mail/?view=cm&fs=1&to=a@b.c',
            fallback_url: 'mailto:a@b.c',
            official_url: null,
            copy_text: 'Sub\n\nBody',
            attachment_instruction: 'Attach photo.',
            next_step: 'Press Send yourself.',
            created_at: '2026-12-19T09:10:00Z',
          }),
        } as Response;
      }
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: reportId, submissions: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          submission_id: 'sub_soc_1',
          platform: 'X',
          channel: 'SOCIAL_X',
          status: 'SOCIAL_READY',
          text: 'Test post.',
          character_count: 10,
          character_limit: 280,
          public_locality: 'Delhi',
          authority_tags: [],
          share_url: 'https://x.com/intent/tweet?text=Test',
          image_included: false,
          privacy_notes: [],
          posting_note: 'Nothing is posted automatically.',
          created_at: '2026-12-19T09:15:00Z',
        }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchSpy);
    vi.spyOn(window, 'open').mockReturnValue({ opener: window } as unknown as Window);

    // 1. Analysis without report access token
    const { unmount: u1 } = render(
      <IncidentAnalysisSection
        reportId={reportId}
        reference="NG-2026-AUTH01"
        accessToken=""
        hasAiConsent={true}
      />
    );
    fireEvent.click(screen.getByRole('button', { name: /Analyse Incident with AI/i }));
    expect(await screen.findByText('Garbage Accumulation')).toBeInTheDocument();
    u1();

    // 2. Complaint draft without report access token
    const { unmount: u2 } = render(
      <AssessmentReviewForm
        reportId={reportId}
        reference="NG-2026-AUTH01"
        accessToken=""
        analysis={mockAnalysis}
        hasCoordinates={false}
        onDraftCreated={vi.fn()}
      />
    );
    fireEvent.click(
      screen.getByLabelText(/I have reviewed this assessment and it reflects what I saw/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Prepare complaint draft/i }));
    await waitFor(() => {
      expect(fetchSpy.mock.calls.some(([u]) => String(u).includes('/complaint-draft'))).toBe(true);
    });
    u2();

    // 3. Handoff without report access token
    const { unmount: u3 } = render(
      <HandoffActions
        reportId={reportId}
        accessToken=""
        selectedOption={{
          contact_id: 'contact_1',
          authority_name: 'MCD',
          label: 'MCD (email)',
          kind: 'EMAIL',
          destination: 'support-mcd@mcd.nic.in',
          recommended: true,
        }}
        subject="Valid subject"
        body="Valid complaint body with more than twenty characters."
        onHandoffCreated={vi.fn()}
      />
    );
    fireEvent.click(screen.getByLabelText(/I approve this complaint text and destination/i));
    fireEvent.click(screen.getByRole('button', { name: /Open Gmail compose/i }));
    expect(await screen.findByText('Compose opened — not sent yet')).toBeInTheDocument();
    u3();

    // 4. Status list without report access token
    const { unmount: u4 } = render(
      <SubmissionStatusList reportId={reportId} accessToken="" />
    );
    expect(await screen.findByText('No handoffs yet.')).toBeInTheDocument();
    u4();

    // 5. Social draft without report access token
    render(<SocialShareSection reportId={reportId} accessToken="" />);
    fireEvent.click(screen.getByRole('radio', { name: 'X' }));
    fireEvent.click(
      screen.getByLabelText(/public sharing on my own social media account/i)
    );
    fireEvent.click(screen.getByRole('button', { name: /Prepare post draft/i }));
    expect(await screen.findByText('Draft ready — you post it yourself')).toBeInTheDocument();

    // Every request carried Bearer and NO X-Report-Access-Token and NO token in URL
    fetchSpy.mock.calls.forEach(([url, init]) => {
      expect(String(url)).not.toContain(bearer);
      expect(init?.headers).toMatchObject({ Authorization: `Bearer ${bearer}` });
      expect(init?.headers).not.toHaveProperty('X-Report-Access-Token');
    });
  });

  it('opens a report from My reports with bearer only and clears it on sign-out', async () => {
    mockAuthState.authEnabled = true;
    mockAuthState.signedIn = true;
    mockAuthState.email = 'resident@example.com';
    mockAuthState.bearerToken = bearer;

    const fetchSpy = vi.fn().mockImplementation(async (input: RequestInfo | URL) => {
      const url = String(input);
      if (url.includes('/me/reports')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            email: 'resident@example.com',
            reports: [
              {
                report_id: reportId,
                reference: 'NG-2026-MYRPT9',
                status: 'RECEIVED',
                locality: 'Bhalswa Dairy',
                state_name: 'Delhi',
                city: null,
                submitted_at: '2026-12-19T09:00:00Z',
              },
            ],
          }),
        } as Response;
      }
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: reportId, submissions: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          report_id: reportId,
          reference: 'NG-2026-MYRPT9',
          description: 'Opened from My reports.',
          locality: 'Bhalswa Dairy',
          state_code: 'DL',
          state_name: 'Delhi',
          city: null,
          latitude: null,
          longitude: null,
          submitted_at: '2026-12-19T09:00:00Z',
          status: 'RECEIVED',
          evidence: {
            mime_type: 'image/jpeg',
            size_bytes: 1024,
            signed_url: 'https://storage.example/img.jpg',
            signed_url_expires_at: '2099-01-01T00:00:00Z',
          },
          events: [],
        }),
      } as Response;
    });
    vi.stubGlobal('fetch', fetchSpy);

    const { rerender, container } = render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    const openBtn = await screen.findByRole('button', { name: /Open report/i });
    fireEvent.click(openBtn);

    expect(await screen.findByText(/Opened from My reports\./)).toBeInTheDocument();
    const detailCall = fetchSpy.mock.calls.find(([u]) =>
      String(u).endsWith(`/api/v1/reports/${reportId}`)
    )!;
    expect(detailCall[1].headers).toEqual({
      Accept: 'application/json',
      Authorization: `Bearer ${bearer}`,
    });
    expect(detailCall[1].headers).not.toHaveProperty('X-Report-Access-Token');
    expect(container.innerHTML).not.toContain(bearer);

    // Sign out clears the in-memory report opened via My reports
    mockAuthState.signedIn = false;
    mockAuthState.email = null;
    mockAuthState.bearerToken = null;
    rerender(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    expect(screen.queryByText(/Opened from My reports\./)).not.toBeInTheDocument();
    expect(
      screen.getByText(/No Active Incident Report on this Device/i)
    ).toBeInTheDocument();
  });
});
