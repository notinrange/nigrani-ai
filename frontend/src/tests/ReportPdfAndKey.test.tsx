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

import { downloadReportPdf } from '../services/api';
import { ReportSuccessCard } from '../components/report/ReportSuccessCard';
import { DashboardShell } from '../components/dashboard/DashboardShell';

function createDeferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((res) => {
    resolve = res;
  });
  return { promise, resolve };
}

function readBlobText(blob: Blob): Promise<string> {
  if (typeof blob.text === 'function') {
    return blob.text();
  }
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => resolve(String(reader.result ?? ''));
    reader.onerror = () => reject(reader.error);
    reader.readAsText(blob);
  });
}

describe('FE-10 report PDF download and anonymous access-key .txt', () => {
  const reportId = 'rep_pdf_001';
  const reference = 'NG-2026-PDF123';
  const reportToken = 'tok_pdf_secret_789';
  const bearerToken = 'sb_jwt_pdf_bearer_456';
  const createdAt = '2026-12-19T10:15:00Z';

  let createdObjectUrls: Blob[];
  let createObjectURLMock: ReturnType<typeof vi.fn>;
  let revokeObjectURLMock: ReturnType<typeof vi.fn>;
  let capturedDownloads: Array<{ filename: string; href: string }>;

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    mockAuthState.authEnabled = false;
    mockAuthState.signedIn = false;
    mockAuthState.email = null;
    mockAuthState.loading = false;
    mockAuthState.bearerToken = null;

    createdObjectUrls = [];
    capturedDownloads = [];
    createObjectURLMock = vi.fn((blob: Blob) => {
      createdObjectUrls.push(blob);
      return `blob:mock-${createdObjectUrls.length}`;
    });
    revokeObjectURLMock = vi.fn();
    window.URL.createObjectURL = createObjectURLMock;
    window.URL.revokeObjectURL = revokeObjectURLMock;

    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName === 'a') {
        const anchor = el as HTMLAnchorElement;
        anchor.click = () => {
          capturedDownloads.push({
            filename: anchor.download,
            href: anchor.getAttribute('href') || '',
          });
        };
      }
      return el;
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('downloadReportPdf sends X-Report-Access-Token when anonymous, sets filename, revokes URL, and keeps token out of URL', async () => {
    const pdfBlob = new Blob(['%PDF-1.4 fake pdf'], { type: 'application/pdf' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      blob: async () => pdfBlob,
    } as Response);

    await downloadReportPdf(reportId, reference, reportToken);

    expect(fetchSpy).toHaveBeenCalledTimes(1);
    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).toContain(`/api/v1/reports/${reportId}/pdf`);
    expect(String(url)).not.toContain(reportToken);
    expect(init?.headers).toEqual({
      Accept: 'application/pdf',
      'X-Report-Access-Token': reportToken,
    });
    expect(init?.headers).not.toHaveProperty('Authorization');

    expect(capturedDownloads).toEqual([
      { filename: `nigrani-report-${reference}.pdf`, href: 'blob:mock-1' },
    ]);
    await waitFor(() => expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-1'), { timeout: 3000 });
  });

  it('downloadReportPdf sends Authorization Bearer only when signed in without token', async () => {
    mockAuthState.signedIn = true;
    mockAuthState.bearerToken = bearerToken;

    const pdfBlob = new Blob(['%PDF-1.4 owner pdf'], { type: 'application/pdf' });
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockResolvedValueOnce({
      ok: true,
      status: 200,
      blob: async () => pdfBlob,
    } as Response);

    await downloadReportPdf(reportId, reference);

    const [url, init] = fetchSpy.mock.calls[0];
    expect(String(url)).not.toContain(bearerToken);
    expect(init?.headers).toEqual({
      Accept: 'application/pdf',
      Authorization: `Bearer ${bearerToken}`,
    });
    expect(init?.headers).not.toHaveProperty('X-Report-Access-Token');
    expect(capturedDownloads[0].filename).toBe(`nigrani-report-${reference}.pdf`);
    await waitFor(() => expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-1'), { timeout: 3000 });
  });

  it('maps 404, 503 REPORT_PDF_FAILED, and network errors cleanly', async () => {
    vi.spyOn(globalThis, 'fetch')
      .mockResolvedValueOnce({
        ok: false,
        status: 404,
        json: async () => ({ error: { code: 'REPORT_ACCESS_DENIED', message: 'Denied' } }),
      } as Response)
      .mockResolvedValueOnce({
        ok: false,
        status: 503,
        json: async () => ({ error: { code: 'REPORT_PDF_FAILED', message: 'Failed' } }),
      } as Response)
      .mockRejectedValueOnce(new TypeError('Offline'));

    await expect(downloadReportPdf(reportId, reference, reportToken)).rejects.toThrow(
      "We couldn't open this report. Check your reference and key, or sign in."
    );
    await expect(downloadReportPdf(reportId, reference, reportToken)).rejects.toThrow(
      "The PDF couldn't be created right now. Please try again."
    );
    await expect(downloadReportPdf(reportId, reference, reportToken)).rejects.toThrow(
      "The PDF couldn't be created right now. Please try again."
    );
  });

  it('shows exact access-key .txt download and PDF download when signed out with token', async () => {
    const deferred = createDeferred<Response>();
    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockReturnValueOnce(deferred.promise);

    render(
      <ReportSuccessCard
        report={{
          report_id: reportId,
          reference,
          access_token: reportToken,
          status: 'RECEIVED',
          created_at: createdAt,
        }}
        onNavigateToDashboard={vi.fn()}
        onSubmitAnother={vi.fn()}
      />
    );

    const keyBtn = screen.getByRole('button', { name: /Download access key \(\.txt\)/i });
    const pdfBtn = screen.getByRole('button', { name: /Download report \(PDF\)/i });

    fireEvent.click(keyBtn);
    expect(capturedDownloads[0].filename).toBe(`nigrani-access-key-${reference}.txt`);
    const keyBlob = createdObjectUrls[0];
    expect(keyBlob.type).toContain('text/plain');
    const keyText = await readBlobText(keyBlob);
    expect(keyText).toContain('Nigrani AI - report access key');
    expect(keyText).toContain(
      'Keep this file private. Anyone with the reference and key can open your report.'
    );
    expect(keyText).toContain(`Reference: ${reference}`);
    expect(keyText).toContain(`Access key: ${reportToken}`);
    expect(keyText).toContain('Submitted:');
    expect(keyText).toContain('The key stops working 30 days after the report was submitted.');
    expect(keyText).toContain(
      'To open your report: go to Nigrani AI > My Report and enter the reference and key.'
    );
    expect(keyText).toContain('This key is not included in your PDF report.');
    await waitFor(() => expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-1'), { timeout: 3000 });

    fireEvent.click(pdfBtn);
    expect(
      screen.getByRole('button', { name: /Preparing PDF…/i })
    ).toBeDisabled();
    expect(screen.getByText(/Preparing your PDF report…/i)).toBeInTheDocument();

    deferred.resolve({
      ok: true,
      status: 200,
      blob: async () => new Blob(['%PDF-1.4'], { type: 'application/pdf' }),
    } as Response);

    await waitFor(() => {
      expect(screen.getByText(/PDF download started\./i)).toBeInTheDocument();
    });
    expect(String(fetchSpy.mock.calls[0][0])).not.toContain(reportToken);
    expect(capturedDownloads[1].filename).toBe(`nigrani-report-${reference}.pdf`);
  });

  it('hides access-key .txt button for replayed responses (null token) and signed-in residents', () => {
    const { unmount } = render(
      <ReportSuccessCard
        report={{
          report_id: reportId,
          reference,
          access_token: null,
          status: 'RECEIVED',
          created_at: createdAt,
        }}
        onNavigateToDashboard={vi.fn()}
        onSubmitAnother={vi.fn()}
      />
    );
    expect(
      screen.queryByRole('button', { name: /Download access key \(\.txt\)/i })
    ).not.toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: /Download report \(PDF\)/i })
    ).not.toBeInTheDocument();
    unmount();

    mockAuthState.signedIn = true;
    mockAuthState.bearerToken = bearerToken;
    mockAuthState.email = 'resident@example.com';

    render(
      <ReportSuccessCard
        report={{
          report_id: reportId,
          reference,
          access_token: reportToken,
          status: 'RECEIVED',
          created_at: createdAt,
        }}
        onNavigateToDashboard={vi.fn()}
        onSubmitAnother={vi.fn()}
      />
    );
    expect(
      screen.queryByRole('button', { name: /Download access key \(\.txt\)/i })
    ).not.toBeInTheDocument();
    expect(
      screen.getByRole('button', { name: /Download report \(PDF\)/i })
    ).toBeInTheDocument();
  });

  it('dashboard Download PDF works with bearer only for a My-reports report and shows no .txt button', async () => {
    mockAuthState.authEnabled = true;
    mockAuthState.signedIn = true;
    mockAuthState.email = 'resident@example.com';
    mockAuthState.bearerToken = bearerToken;

    const fetchSpy = vi.spyOn(globalThis, 'fetch').mockImplementation(async (input) => {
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
                reference,
                status: 'RECEIVED',
                locality: 'Bhalswa Dairy',
                state_name: 'Delhi',
                city: null,
                submitted_at: createdAt,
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
      if (url.endsWith(`/api/v1/reports/${reportId}/pdf`)) {
        return {
          ok: true,
          status: 200,
          blob: async () => new Blob(['%PDF-1.4 dashboard'], { type: 'application/pdf' }),
        } as Response;
      }
      return {
        ok: true,
        status: 200,
        json: async () => ({
          report_id: reportId,
          reference,
          description: 'Opened from My reports for PDF.',
          locality: 'Bhalswa Dairy',
          state_code: 'DL',
          state_name: 'Delhi',
          city: null,
          latitude: null,
          longitude: null,
          submitted_at: createdAt,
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

    render(
      <DashboardShell
        onNavigateToReport={vi.fn()}
        activeSession={null}
        onClearSession={vi.fn()}
      />
    );

    fireEvent.click(await screen.findByRole('button', { name: /Open report/i }));
    expect(await screen.findByText(/Opened from My reports for PDF\./i)).toBeInTheDocument();

    expect(
      screen.queryByRole('button', { name: /Download access key/i })
    ).not.toBeInTheDocument();

    const downloadBtn = screen.getByRole('button', { name: /^Download PDF$/i });
    fireEvent.click(downloadBtn);

    await waitFor(() => {
      expect(screen.getByText(/PDF download started\./i)).toBeInTheDocument();
    });

    const pdfCall = fetchSpy.mock.calls.find(([u]) =>
      String(u).endsWith(`/api/v1/reports/${reportId}/pdf`)
    )!;
    expect(String(pdfCall[0])).not.toContain(bearerToken);
    expect(pdfCall[1]?.headers).toEqual({
      Accept: 'application/pdf',
      Authorization: `Bearer ${bearerToken}`,
    });
    expect(pdfCall[1]?.headers).not.toHaveProperty('X-Report-Access-Token');
    expect(capturedDownloads[0].filename).toBe(`nigrani-report-${reference}.pdf`);
    await waitFor(() => expect(revokeObjectURLMock).toHaveBeenCalledWith('blob:mock-1'), { timeout: 3000 });
  });
});
