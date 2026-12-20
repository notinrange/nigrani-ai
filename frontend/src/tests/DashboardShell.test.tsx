import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { DashboardShell } from '../components/dashboard/DashboardShell';
import { StoredReportSession, ReportDetailResponse } from '../types/report';

describe('DashboardShell Component', () => {
  const mockReportSession: StoredReportSession = {
    report_id: 'rep_123',
    reference: 'NG-2026-TEST99',
    access_token: 'tok_test',
    status: 'RECEIVED',
    created_at: '2026-11-08T10:00:00Z',
    locality: 'Bhalswa Dairy, Delhi',
    landmark: 'Near Water Tank',
    description: 'Heavy smoke plume observed rising from open waste burning.',
    has_coordinates: true,
    latitude: 28.74,
    longitude: 77.15,
    include_contact_in_complaint: false,
  };

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: 'rep_123', submissions: [] }),
        } as Response;
      }
      throw new TypeError(`Unexpected fetch in test: ${url}`);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders active report session with truthful timeline', () => {
    const mockToReport = vi.fn();
    const mockClearSession = vi.fn();

    render(
      <DashboardShell
        onNavigateToReport={mockToReport}
        activeSession={mockReportSession}
        onClearSession={mockClearSession}
      />
    );

    expect(screen.getByText('NG-2026-TEST99')).toBeInTheDocument();
    expect(screen.getByText(/Status: RECEIVED/i)).toBeInTheDocument();
    expect(screen.getByText(/Bhalswa Dairy, Delhi/i)).toBeInTheDocument();
    expect(screen.getByText(/Near Water Tank/i)).toBeInTheDocument();
    expect(screen.getByText(/Heavy smoke plume observed/i)).toBeInTheDocument();

    // Truthful timeline
    expect(screen.getByText(/1\. Evidence Received/i)).toBeInTheDocument();
    expect(screen.getByText(/2\. Advisory AI Assessment/i)).toBeInTheDocument();
    expect(screen.getByText(/Compose opened != Sent/i)).toBeInTheDocument();
  });

  it('renders empty state when no report exists', () => {
    const mockToReport = vi.fn();
    const mockClearSession = vi.fn();

    render(
      <DashboardShell
        onNavigateToReport={mockToReport}
        activeSession={null}
        onClearSession={mockClearSession}
      />
    );

    expect(
      screen.getByText(/No Active Incident Report on this Device/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Each report is private\. Open it below with its reference and access key/i)
    ).toBeInTheDocument();

    const newBtn = screen.getByRole('button', { name: /File New Incident Report/i });
    fireEvent.click(newBtn);
    expect(mockToReport).toHaveBeenCalledTimes(1);
  });

  it('looks up report via GET /api/v1/reports/lookup/{ref} and renders backend data, photo, and event timeline', async () => {
    const mockDetailResponse: ReportDetailResponse = {
      report_id: 'rep_live_uuid_001',
      reference: 'NG-2026-LIVE01',
      description: 'Massive open dump fire producing dense black fumes near landfill.',
      locality: 'Bhalswa Landfill North Ward',
      landmark: 'Near MCD Secondary Gate',
      state_code: 'DL',
      state_name: 'Delhi',
      city: 'New Delhi',
      latitude: 28.7456,
      longitude: 77.1523,
      submitted_at: '2026-11-08T08:30:00Z',
      status: 'RECEIVED',
      evidence: {
        mime_type: 'image/jpeg',
        size_bytes: 524288,
        signed_url: 'https://storage.supabase.co/private/evidence/photo_demo.jpg?token=safe_signed',
        signed_url_expires_at: '2099-11-08T09:30:00Z',
      },
      events: [
        {
          id: 'ev_001',
          event_type: 'REPORT_CREATED',
          channel: null,
          message: 'Report received and metadata persisted.',
          created_at: '2026-11-08T08:30:00Z',
        },
      ],
    };

    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: mockDetailResponse.report_id, submissions: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => mockDetailResponse,
      } as Response;
    });

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    // Fill in reference and token
    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'NG-2026-LIVE01' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_live_secret_42' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    // Check fetch was called with X-Report-Access-Token header to /reports/lookup/NG-2026-LIVE01
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([url]) => String(url).includes('/reports/lookup/NG-2026-LIVE01'))
      ).toBe(true);
    });

    const lookupCall = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/reports/lookup/NG-2026-LIVE01')
    )!;
    const [calledUrl, calledInit] = lookupCall;
    expect(calledUrl).toContain('/reports/lookup/NG-2026-LIVE01');
    expect(calledInit?.method).toBe('GET');
    expect(calledInit?.headers).toEqual({
      Accept: 'application/json',
      'X-Report-Access-Token': 'tok_live_secret_42',
    });

    // Check retrieved report renders actual backend data
    expect(await screen.findByText('NG-2026-LIVE01')).toBeInTheDocument();
    expect(screen.getByText(/Live Backend Data/i)).toBeInTheDocument();
    expect(screen.getByText(/Bhalswa Landfill North Ward/i)).toBeInTheDocument();
    expect(screen.getByText(/New Delhi, Delhi/i)).toBeInTheDocument();
    expect(screen.getByText(/Near MCD Secondary Gate/i)).toBeInTheDocument();
    expect(screen.getByText(/GPS: 28.7456, 77.1523/i)).toBeInTheDocument();
    expect(screen.getByText(/Massive open dump fire/i)).toBeInTheDocument();

    // Check evidence photograph with signed URL is displayed
    const photoImg = screen.getByAltText(/Incident evidence photo/i) as HTMLImageElement;
    expect(photoImg).toBeInTheDocument();
    expect(photoImg.src).toBe(
      'https://storage.supabase.co/private/evidence/photo_demo.jpg?token=safe_signed'
    );
    expect(screen.getByText(/IMAGE\/JPEG · 512.0 KB/i)).toBeInTheDocument();

    // Check recorded backend server events
    expect(screen.getByText(/Recorded Server Events/i)).toBeInTheDocument();
    expect(screen.getByText('REPORT_CREATED')).toBeInTheDocument();
    expect(screen.getByText(/Report received and metadata persisted/i)).toBeInTheDocument();
  });

  it('displays unauthorized error state when backend returns 401', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 401,
      json: async () => ({
        error: {
          code: 'REPORT_ACCESS_TOKEN_REQUIRED',
          message: 'A report access token is required.',
        },
      }),
    } as Response);

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'NG-2026-UNAUTH' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_bad' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    expect(
      await screen.findByText(/Unauthorized: Access Token Required/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Access token is required to view this report/i)
    ).toBeInTheDocument();
  });

  it('displays expired-token / access denied state when backend returns 404', async () => {
    vi.spyOn(global, 'fetch').mockResolvedValueOnce({
      ok: false,
      status: 404,
      json: async () => ({
        error: {
          code: 'REPORT_ACCESS_DENIED',
          message: 'Report access could not be authorized.',
        },
      }),
    } as Response);

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'NG-2026-EXPIR1' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_expired_old' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    expect(
      await screen.findByText(/Access Denied \/ Incorrect or Expired Token/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Report access denied: The access token is incorrect, expired/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Access tokens expire after a limited period; 30 days by default\./i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Tip: Access tokens expire after a limited period \(30 days by default\)\./i)
    ).toBeInTheDocument();
    expect(screen.queryByText(/7 days/i)).not.toBeInTheDocument();
  });

  it('displays invalid reference error without making network request', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch');

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'MALFORMED-REF' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_test_valid' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    expect(
      await screen.findByText(/Invalid Report Reference/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Report reference must follow the format NG-YYYY-XXXXXX/i)
    ).toBeInTheDocument();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('displays expired signed image URL state and enables refresh', async () => {
    const expiredDetailResponse: ReportDetailResponse = {
      report_id: 'rep_expired_url_002',
      reference: 'NG-2026-EXPPIC',
      description: 'Open waste burning along canal boundary.',
      locality: 'Narela Industrial Area',
      landmark: 'Behind Sector A5',
      latitude: null,
      longitude: null,
      submitted_at: '2026-11-08T07:00:00Z',
      status: 'RECEIVED',
      evidence: {
        mime_type: 'image/png',
        size_bytes: 123456,
        signed_url: 'https://storage.supabase.co/private/evidence/expired.png',
        signed_url_expires_at: '2020-01-01T00:00:00Z', // In the past
      },
      events: [],
    };

    const refreshedDetailResponse: ReportDetailResponse = {
      ...expiredDetailResponse,
      evidence: {
        ...expiredDetailResponse.evidence,
        signed_url: 'https://storage.supabase.co/private/evidence/fresh.png',
        signed_url_expires_at: '2099-01-01T00:00:00Z', // Far in future
      },
    };

    let lookupCount = 0;
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: expiredDetailResponse.report_id, submissions: [] }),
        } as Response;
      }
      lookupCount += 1;
      return {
        ok: true,
        status: 200,
        json: async () => (lookupCount === 1 ? expiredDetailResponse : refreshedDetailResponse),
      } as Response;
    });

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'NG-2026-EXPPIC' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_pic_refresh' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    // Verify expired state UI is displayed
    expect(await screen.findByText(/URL Expired/i)).toBeInTheDocument();
    expect(
      screen.getByText(/The signed photograph link has expired/i)
    ).toBeInTheDocument();

    const refreshBtn = screen.getByRole('button', { name: /Refresh Image Link/i });
    expect(refreshBtn).toBeInTheDocument();

    // Click refresh image
    fireEvent.click(refreshBtn);

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.filter(([url]) => String(url).includes('/reports/lookup/NG-2026-EXPPIC'))
      ).toHaveLength(2);
    });

    // After refresh with fresh url, image is displayed
    expect(await screen.findByAltText(/Incident evidence photo/i)).toBeInTheDocument();
    expect(screen.queryByText(/The signed photograph link has expired/i)).not.toBeInTheDocument();
  });

  it('displays network-error state when fetch rejects', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValueOnce(
      new TypeError('Failed to fetch')
    );

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'NG-2026-NETERR' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_net_test' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    expect(
      await screen.findByText(/Network Connection Failure/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Unable to connect to Nigrani AI backend service/i)
    ).toBeInTheDocument();
  });

  it('displays loading state while lookup is pending', async () => {
    let resolveFetch: (val: unknown) => void = () => {};
    const pendingPromise = new Promise((resolve) => {
      resolveFetch = resolve;
    });

    vi.spyOn(global, 'fetch').mockImplementationOnce(
      () => pendingPromise as Promise<Response>
    );

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'NG-2026-LOAD01' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_loading_state' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    // Assert loading state
    expect(screen.getByRole('button', { name: /Looking Up Report\.\.\./i })).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveAttribute('aria-live', 'polite');
    expect(refInput).toBeDisabled();
    expect(tokenInput).toBeDisabled();

    // Resolve the promise to finish
    resolveFetch({
      ok: true,
      status: 200,
      json: async () => ({
        report_id: 'rep_load_01',
        reference: 'NG-2026-LOAD01',
        description: 'Resolved report after loading.',
        locality: 'Delhi',
        submitted_at: '2026-11-08T08:00:00Z',
        status: 'RECEIVED',
        evidence: {
          mime_type: 'image/jpeg',
          size_bytes: 1024,
          signed_url: 'https://storage.supabase.co/img.jpg',
          signed_url_expires_at: '2099-01-01T00:00:00Z',
        },
        events: [],
      }),
    });

    expect(await screen.findByText(/Live report record NG-2026-LOAD01 retrieved/i)).toBeInTheDocument();
  });

  it('retrieves access token from browser session state when input is left blank', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: 'rep_session_01', submissions: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          report_id: 'rep_session_01',
          reference: 'NG-2026-SESS01',
          description: 'Report from session token.',
          locality: 'Bawana',
          submitted_at: '2026-11-08T08:00:00Z',
          status: 'RECEIVED',
          evidence: {
            mime_type: 'image/jpeg',
            size_bytes: 2048,
            signed_url: 'https://storage.supabase.co/sess.jpg',
            signed_url_expires_at: '2099-01-01T00:00:00Z',
          },
          events: [],
        }),
      } as Response;
    });

    const sessionWithToken: StoredReportSession = {
      report_id: 'rep_session_01',
      reference: 'NG-2026-SESS01',
      access_token: 'tok_from_session_storage',
      status: 'RECEIVED',
      created_at: '2026-11-08T08:00:00Z',
      locality: 'Bawana',
      description: 'Report from session token.',
      has_coordinates: false,
      include_contact_in_complaint: false,
    };

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={sessionWithToken}
        onClearSession={vi.fn()}
      />
    );

    // Click look up report directly without manually typing token
    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([url]) => String(url).includes('/reports/lookup/NG-2026-SESS01'))
      ).toBe(true);
    });

    const [, calledInit] = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/reports/lookup/NG-2026-SESS01')
    )!;
    expect(calledInit?.headers).toEqual({
      Accept: 'application/json',
      'X-Report-Access-Token': 'tok_from_session_storage',
    });

    expect(await screen.findByText(/Live report record NG-2026-SESS01 retrieved/i)).toBeInTheDocument();
  });

  it('prompts with explicit warning and removes report from this device without deleting server data', async () => {
    const mockClearSession = vi.fn();

    // Store in sessionStorage
    sessionStorage.setItem('nigrani_active_report', JSON.stringify(mockReportSession));

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={mockReportSession}
        onClearSession={mockClearSession}
      />
    );

    // Verify report is initially visible
    expect(screen.getByText('NG-2026-TEST99')).toBeInTheDocument();

    // Verify no misleading destructive trash button
    expect(screen.queryByLabelText(/Clear active report session/i)).not.toBeInTheDocument();

    // Verify "Remove from this device" button exists
    const removeBtn = screen.getByRole('button', { name: /Remove from this device/i });
    expect(removeBtn).toBeInTheDocument();

    // Click "Remove from this device" to trigger confirmation
    fireEvent.click(removeBtn);

    // Verify confirmation warning text is displayed
    expect(screen.getByText(/Remove report from this device\?/i)).toBeInTheDocument();
    expect(
      screen.getByText(/It does not delete your incident report or evidence from the Nigrani AI server/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Your report data remains safely stored on the server/i)
    ).toBeInTheDocument();

    // Click confirm removal
    const confirmBtn = screen.getByRole('button', { name: /Confirm Removal/i });
    fireEvent.click(confirmBtn);

    // Verify onClearSession callback was executed
    expect(mockClearSession).toHaveBeenCalledTimes(1);

    // Verify removed from sessionStorage
    expect(sessionStorage.getItem('nigrani_active_report')).toBeNull();

    // Verify removal notification banner is displayed
    expect(
      await screen.findByText(/Report was removed from this device/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Your report data remains safely stored on the server and can be accessed at any time/i)
    ).toBeInTheDocument();

    // Verify empty state is displayed
    expect(screen.getByText(/No Active Incident Report on this Device/i)).toBeInTheDocument();
  });

  it('allows canceling device removal without clearing session', () => {
    const mockClearSession = vi.fn();

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={mockReportSession}
        onClearSession={mockClearSession}
      />
    );

    const removeBtn = screen.getByRole('button', { name: /Remove from this device/i });
    fireEvent.click(removeBtn);

    expect(screen.getByText(/Remove report from this device\?/i)).toBeInTheDocument();

    const cancelBtn = screen.getByRole('button', { name: /Cancel/i });
    fireEvent.click(cancelBtn);

    // Confirmation closed, report still visible
    expect(screen.queryByText(/Remove report from this device\?/i)).not.toBeInTheDocument();
    expect(screen.getByText('NG-2026-TEST99')).toBeInTheDocument();
    expect(mockClearSession).not.toHaveBeenCalled();
  });

  it('rehydrates active report from sessionStorage upon simulated refresh with zero localStorage usage', () => {
    // Populate sessionStorage (simulating prior report creation in current session)
    sessionStorage.setItem('nigrani_active_report', JSON.stringify(mockReportSession));

    // Render component with activeSession=null to simulate fresh mount / browser refresh
    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    // Verify report details rehydrated from sessionStorage
    expect(screen.getByText('NG-2026-TEST99')).toBeInTheDocument();
    expect(screen.getByText(/Heavy smoke plume observed rising/i)).toBeInTheDocument();
    expect(screen.getByText(/Bhalswa Dairy, Delhi/i)).toBeInTheDocument();

    // Verify strict security: localStorage must never be used
    expect(localStorage.getItem('nigrani_active_report')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('retrieves live report from backend using reference and token after device removal', async () => {
    const mockDetailResponse: ReportDetailResponse = {
      report_id: 'rep_after_removal_01',
      reference: 'NG-2026-AFTR01',
      description: 'Illegal waste fire re-verified from server after device clearance.',
      locality: 'Bawana Industrial Area Sector 2',
      landmark: 'Near Electrical Substation',
      latitude: 28.791,
      longitude: 77.052,
      submitted_at: '2026-11-08T09:15:00Z',
      status: 'RECEIVED',
      evidence: {
        mime_type: 'image/png',
        size_bytes: 345678,
        signed_url: 'https://storage.supabase.co/private/evidence/after_remove.png',
        signed_url_expires_at: '2099-01-01T00:00:00Z',
      },
      events: [
        {
          id: 'ev_after_01',
          event_type: 'REPORT_RECEIVED',
          channel: 'SYSTEM',
          message: 'Report received.',
          created_at: '2026-11-08T09:15:00Z',
        },
      ],
    };

    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/submissions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ report_id: mockDetailResponse.report_id, submissions: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => mockDetailResponse,
      } as Response;
    });

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    // Empty state is rendered
    expect(screen.getByText(/No Active Incident Report on this Device/i)).toBeInTheDocument();

    // Look up using reference and token
    const refInput = screen.getByLabelText(/Report Reference/i);
    const tokenInput = screen.getByLabelText(/Access Token/i);
    fireEvent.change(refInput, { target: { value: 'NG-2026-AFTR01' } });
    fireEvent.change(tokenInput, { target: { value: 'tok_after_removal_valid' } });

    const lookupBtn = screen.getByRole('button', { name: /Look Up Report/i });
    fireEvent.click(lookupBtn);

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.some(([url]) => String(url).includes('/reports/lookup/NG-2026-AFTR01'))
      ).toBe(true);
    });

    const [calledUrl, calledInit] = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/reports/lookup/NG-2026-AFTR01')
    )!;
    expect(calledUrl).toContain('/reports/lookup/NG-2026-AFTR01');
    expect(calledInit?.headers).toEqual({
      Accept: 'application/json',
      'X-Report-Access-Token': 'tok_after_removal_valid',
    });

    // Displays retrieved live report details
    expect(await screen.findByText('NG-2026-AFTR01')).toBeInTheDocument();
    expect(screen.getByText(/Bawana Industrial Area Sector 2/i)).toBeInTheDocument();
    expect(screen.getByText(/Near Electrical Substation/i)).toBeInTheDocument();
    expect(screen.getByText(/GPS: 28.791, 77.052/i)).toBeInTheDocument();
    expect(screen.getByText(/Illegal waste fire re-verified/i)).toBeInTheDocument();
  });

  it('renders Environmental Incident Analysis section with CTA in DashboardShell', () => {
    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={mockReportSession}
        onClearSession={vi.fn()}
      />
    );

    expect(screen.getByText('Environmental Incident Analysis')).toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Analyse Incident with AI/i })
    ).toBeInTheDocument();
  });
});
