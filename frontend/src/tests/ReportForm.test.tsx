import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { ReportForm } from '../components/report/ReportForm';

describe('ReportForm Component', () => {
  const mockOnSuccess = vi.fn();
  const mockOnNavigateToDashboard = vi.fn();

  beforeEach(() => {
    vi.clearAllMocks();
    sessionStorage.clear();
    window.URL.createObjectURL = vi.fn(() => 'blob:mock-image-preview');
    window.URL.revokeObjectURL = vi.fn();
    window.scrollTo = vi.fn();
    vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            states: [
              { code: 'DL', name: 'Delhi', cities: [] },
              { code: 'GJ', name: 'Gujarat', cities: ['Ahmedabad'] },
            ],
          }),
        } as Response;
      }
      throw new TypeError(`Unexpected fetch in test: ${url}`);
    });
  });

  afterEach(() => {
    vi.restoreAllMocks();
  });

  it('renders all report form fields properly with 3-step progress indicator', () => {
    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    // Explicit 3-step progress indicator
    expect(screen.getByRole('navigation', { name: /Report progress/i })).toBeInTheDocument();
    expect(screen.getAllByText(/Evidence & Observation/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Location & Contact/i).length).toBeGreaterThanOrEqual(1);
    expect(screen.getAllByText(/Review & Submit/i).length).toBeGreaterThanOrEqual(1);

    // Image upload section
    expect(screen.getByText(/Incident Evidence Photograph/i)).toBeInTheDocument();
    expect(screen.getByText(/Click to upload or drag & drop photo/i)).toBeInTheDocument();

    // Description field
    expect(screen.getByLabelText(/What did you observe\?/i)).toBeInTheDocument();
    expect(screen.getByText(/0\/2000 chars/i)).toBeInTheDocument();

    // Locality and Landmark
    expect(screen.getByLabelText(/Locality \/ Colony \/ Sector/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Nearby Landmark/i)).toBeInTheDocument();

    // Optional GPS coordinates
    expect(screen.getByText(/GPS Map Coordinates/i)).toBeInTheDocument();
    expect(screen.getByText(/Fetch Current GPS Pin/i)).toBeInTheDocument();

    // AI consent checkbox
    expect(screen.getByLabelText(/AI Advisory Processing Consent/i)).toBeInTheDocument();

    // Contact info collapsible button
    expect(screen.getByText(/Contact Information/i)).toBeInTheDocument();

    // Submit button
    expect(screen.getByRole('button', { name: /Register Incident Report/i })).toBeInTheDocument();
  });

  it('validates required fields on empty submit without making an API request', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch');

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Please upload a photo of the observed incident/i)).toBeInTheDocument();
    expect(await screen.findByText(/Please describe what you observed/i)).toBeInTheDocument();
    expect(await screen.findByText(/Locality or sector is required/i)).toBeInTheDocument();
    expect(await screen.findByText(/AI processing consent is required to proceed/i)).toBeInTheDocument();
    expect(mockOnSuccess).not.toHaveBeenCalled();
    expect(
      fetchSpy.mock.calls.filter(([url]) => String(url).includes('/reports'))
    ).toHaveLength(0);
  });

  it('enforces description minimum character count of 10 characters', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch');

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const descInput = screen.getByLabelText(/What did you observe\?/i);
    fireEvent.change(descInput, { target: { value: 'Too short' } });

    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByText(/Description is too short \(9\/10 chars minimum\)/i)).toBeInTheDocument();
    expect(
      fetchSpy.mock.calls.filter(([url]) => String(url).includes('/reports'))
    ).toHaveLength(0);
  });

  it('toggles contact info section and ensures include_contact toggle is unchecked by default', () => {
    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const contactAccordion = screen.getByRole('button', { name: /Contact Information/i });
    expect(contactAccordion).toHaveAttribute('aria-expanded', 'false');
    expect(contactAccordion).toHaveAttribute('aria-controls', 'optional-contact-fields');
    fireEvent.click(contactAccordion);
    expect(contactAccordion).toHaveAttribute('aria-expanded', 'true');

    // Now contact fields are visible
    expect(screen.getByLabelText(/Your Name \(Optional\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Email Address \(Optional\)/i)).toBeInTheDocument();
    expect(screen.getByLabelText(/Phone Number \(Optional\)/i)).toBeInTheDocument();

    const includeContactToggle = screen.getByLabelText(
      /Include my contact details in the generated official complaint/i
    ) as HTMLInputElement;

    // Must be default false
    expect(includeContactToggle.checked).toBe(false);
  });

  it('submits actual FormData to backend and displays reference on HTTP success', async () => {
    const mockApiResponse = {
      report_id: '123e4567-e89b-12d3-a456-426614174000',
      reference: 'NG-2026-DEL101',
      access_token: 'tok_sec_999888777666',
      status: 'RECEIVED',
      created_at: '2026-11-08T10:00:00Z',
    };

    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            states: [
              { code: 'DL', name: 'Delhi', cities: [] },
              { code: 'GJ', name: 'Gujarat', cities: ['Ahmedabad'] },
            ],
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 201,
        json: async () => mockApiResponse,
      } as Response;
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    // 1. Photo file
    const file = new File(['binary-photo-content'], 'smoke_incident.jpg', {
      type: 'image/jpeg',
    });
    const fileInput = document.getElementById('incident-photo-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    // 2. Description
    const descInput = screen.getByLabelText(/What did you observe\?/i);
    fireEvent.change(descInput, {
      target: { value: 'Thick smoke plume rising from plastic waste pile in Bhalswa.' },
    });

    // 3. Locality & Landmark
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i);
    fireEvent.change(localityInput, { target: { value: 'Bhalswa Dairy, North West Delhi' } });

    const landmarkInput = screen.getByLabelText(/Nearby Landmark/i);
    fireEvent.change(landmarkInput, { target: { value: 'Near Primary School' } });

    // 4. AI consent
    const consentCheckbox = screen.getByLabelText(/AI Advisory Processing Consent/i);
    fireEvent.click(consentCheckbox);

    // Submit form
    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    // Verify loading state
    expect(
      screen.getByRole('button', { name: /Registering Incident Report\.\.\./i })
    ).toBeInTheDocument();
    expect(screen.getByRole('status')).toHaveTextContent(/please wait/i);

    // Verify fetch was called with FormData to /reports
    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.filter(([url]) => String(url).includes('/reports'))
      ).toHaveLength(1);
    });

    const [calledUrl, calledInit] = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/reports')
    )!;
    expect(calledUrl).toMatch(/\/reports$/);
    expect(calledInit?.method).toBe('POST');
    expect(calledInit?.body).toBeInstanceOf(FormData);

    const submittedFormData = calledInit?.body as FormData;
    expect(submittedFormData.get('image')).toBe(file);
    expect(submittedFormData.get('description')).toBe(
      'Thick smoke plume rising from plastic waste pile in Bhalswa.'
    );
    expect(submittedFormData.get('locality')).toBe('Bhalswa Dairy, North West Delhi');
    expect(submittedFormData.get('landmark')).toBe('Near Primary School');
    expect(submittedFormData.get('state_code')).toBeNull();
    expect(submittedFormData.get('city')).toBeNull();
    expect(submittedFormData.get('consent_ai_processing')).toBe('true');
    expect(submittedFormData.get('include_contact_in_complaint')).toBe('false');

    // Wait for success confirmation screen
    await waitFor(() => {
      expect(screen.getByText(/Incident Report Received/i)).toBeInTheDocument();
    });

    expect(screen.getByText(/Status: RECEIVED/i)).toBeInTheDocument();
    expect(screen.getByText('NG-2026-DEL101')).toBeInTheDocument();
    expect(screen.getByText('tok_sec_999888777666')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Copy Credentials/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download report \(PDF\)/i })).toBeInTheDocument();
    expect(screen.getByRole('button', { name: /Download access key \(\.txt\)/i })).toBeInTheDocument();
    expect(mockOnSuccess).toHaveBeenCalledTimes(1);

    // Verify token was stored in sessionStorage, NOT in URL or localStorage
    const stored = JSON.parse(sessionStorage.getItem('nigrani_active_report') || '{}');
    expect(stored.access_token).toBe('tok_sec_999888777666');
    expect(window.location.href).not.toContain('tok_sec_999888777666');
    expect(localStorage.getItem('nigrani_active_report')).toBeNull();
    expect(localStorage.length).toBe(0);
  });

  it('displays actual backend error and never shows RECEIVED when server returns an error', async () => {
    const backendErrorResponse = {
      error: {
        code: 'REPORT_PERSISTENCE_NOT_IMPLEMENTED',
        message: 'Report validation is available; persistence will be added in M1.2.',
        request_id: 'req_xyz_123',
      },
    };

    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ states: [] }),
        } as Response;
      }
      return {
        ok: false,
        status: 501,
        json: async () => backendErrorResponse,
      } as Response;
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const file = new File(['test-bytes'], 'waste.jpg', { type: 'image/jpeg' });
    const fileInput = document.getElementById('incident-photo-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const descInput = screen.getByLabelText(/What did you observe\?/i);
    fireEvent.change(descInput, {
      target: { value: 'Observed illegal burning behind municipal dumpster.' },
    });

    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i);
    fireEvent.change(localityInput, { target: { value: 'Bhalswa' } });

    const consentCheckbox = screen.getByLabelText(/AI Advisory Processing Consent/i);
    fireEvent.click(consentCheckbox);

    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.filter(([url]) => String(url).includes('/reports'))
      ).toHaveLength(1);
    });

    // Should display the user-facing validation passed notification
    expect(
      await screen.findByText(
        'Your incident details passed validation, but the report has not yet been saved. Please try again later.'
      )
    ).toBeInTheDocument();

    // MUST NEVER SHOW RECEIVED OR REFERENCE
    expect(screen.queryByText(/Incident Report Received/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Status: RECEIVED/i)).not.toBeInTheDocument();
    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('handles network failure gracefully and never shows RECEIVED', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ states: [] }),
        } as Response;
      }
      throw new TypeError('Failed to fetch');
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const file = new File(['test-bytes'], 'waste.jpg', { type: 'image/jpeg' });
    const fileInput = document.getElementById('incident-photo-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const descInput = screen.getByLabelText(/What did you observe\?/i);
    fireEvent.change(descInput, {
      target: { value: 'Observed dense black smoke plume across the road.' },
    });

    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i);
    fireEvent.change(localityInput, { target: { value: 'Bhalswa' } });

    const consentCheckbox = screen.getByLabelText(/AI Advisory Processing Consent/i);
    fireEvent.click(consentCheckbox);

    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.filter(([url]) => String(url).includes('/reports'))
      ).toHaveLength(1);
    });

    // Should display network failure error alert
    expect(
      await screen.findByText(/Unable to connect to Nigrani AI backend service/i)
    ).toBeInTheDocument();

    // MUST NEVER SHOW RECEIVED
    expect(screen.queryByText(/Incident Report Received/i)).not.toBeInTheDocument();
    expect(screen.queryByText(/Status: RECEIVED/i)).not.toBeInTheDocument();
    expect(mockOnSuccess).not.toHaveBeenCalled();
  });

  it('copies credentials to clipboard and provides feedback', async () => {
    const mockApiResponse = {
      report_id: '123e4567-e89b-12d3-a456-426614174001',
      reference: 'NG-2026-COPY01',
      access_token: 'tok_copy_credentials_test',
      status: 'RECEIVED',
      created_at: '2026-11-08T10:00:00Z',
    };

    vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ states: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 201,
        json: async () => mockApiResponse,
      } as Response;
    });

    const writeTextSpy = vi.fn().mockResolvedValue(undefined);
    Object.assign(navigator, {
      clipboard: {
        writeText: writeTextSpy,
      },
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const file = new File(['test-bytes'], 'waste.jpg', { type: 'image/jpeg' });
    const fileInput = document.getElementById('incident-photo-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const descInput = screen.getByLabelText(/What did you observe\?/i);
    fireEvent.change(descInput, {
      target: { value: 'Illegal waste fire reported near market.' },
    });

    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i);
    fireEvent.change(localityInput, { target: { value: 'Bhalswa' } });

    const consentCheckbox = screen.getByLabelText(/AI Advisory Processing Consent/i);
    fireEvent.click(consentCheckbox);

    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByText('NG-2026-COPY01')).toBeInTheDocument();
    expect(screen.getByText('tok_copy_credentials_test')).toBeInTheDocument();

    const copyBtn = screen.getByRole('button', { name: /Copy Credentials/i });
    fireEvent.click(copyBtn);

    await waitFor(() => {
      expect(writeTextSpy).toHaveBeenCalledTimes(1);
    });

    const copiedText = writeTextSpy.mock.calls[0][0];
    expect(copiedText).toContain('NG-2026-COPY01');
    expect(copiedText).toContain('tok_copy_credentials_test');

    expect(await screen.findByText(/Credentials Copied!/i)).toBeInTheDocument();
  });

  it('triggers download of credential receipt text file', async () => {
    const mockApiResponse = {
      report_id: '123e4567-e89b-12d3-a456-426614174002',
      reference: 'NG-2026-RCPT01',
      access_token: 'tok_receipt_download_test',
      status: 'RECEIVED',
      created_at: '2026-11-08T10:00:00Z',
    };

    vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({ states: [] }),
        } as Response;
      }
      return {
        ok: true,
        status: 201,
        json: async () => mockApiResponse,
      } as Response;
    });

    const linkClickSpy = vi.fn();
    const origCreateElement = document.createElement.bind(document);
    vi.spyOn(document, 'createElement').mockImplementation((tagName: string) => {
      const el = origCreateElement(tagName);
      if (tagName === 'a') {
        el.click = linkClickSpy;
      }
      return el;
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const file = new File(['test-bytes'], 'waste.jpg', { type: 'image/jpeg' });
    const fileInput = document.getElementById('incident-photo-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    const descInput = screen.getByLabelText(/What did you observe\?/i);
    fireEvent.change(descInput, {
      target: { value: 'Illegal waste fire reported near market.' },
    });

    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i);
    fireEvent.change(localityInput, { target: { value: 'Bhalswa' } });

    const consentCheckbox = screen.getByLabelText(/AI Advisory Processing Consent/i);
    fireEvent.click(consentCheckbox);

    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    expect(await screen.findByText('NG-2026-RCPT01')).toBeInTheDocument();

    const downloadBtn = screen.getByRole('button', { name: /Download access key \(\.txt\)/i });
    fireEvent.click(downloadBtn);

    expect(linkClickSpy).toHaveBeenCalledTimes(1);
  });

  it('sends state_code and city in FormData when filled and populates city datalist from jurisdictions', async () => {
    const fetchSpy = vi.spyOn(global, 'fetch').mockImplementation(async (input) => {
      const url = String(input);
      if (url.includes('/jurisdictions')) {
        return {
          ok: true,
          status: 200,
          json: async () => ({
            states: [{ code: 'GJ', name: 'Gujarat', cities: ['Ahmedabad', 'Surat'] }],
          }),
        } as Response;
      }
      return {
        ok: true,
        status: 201,
        json: async () => ({
          report_id: 'rep_gj_01',
          reference: 'NG-2026-GJ0001',
          access_token: 'tok_gj_test',
          status: 'RECEIVED',
          created_at: '2026-12-19T10:00:00Z',
        }),
      } as Response;
    });

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const stateSelect = await screen.findByLabelText(/State \/ UT/i);
    expect(
      await screen.findByRole('option', {
        name: /Gujarat \(verified contacts available\)/i,
      })
    ).toBeInTheDocument();

    fireEvent.change(stateSelect, { target: { value: 'GJ' } });
    const cityInput = screen.getByLabelText(/City/i);
    fireEvent.change(cityInput, { target: { value: 'Ahmedabad' } });

    const datalist = document.getElementById('jurisdiction-city-list');
    expect(datalist?.querySelectorAll('option')).toHaveLength(2);

    const file = new File(['test-bytes'], 'waste.jpg', { type: 'image/jpeg' });
    fireEvent.change(document.getElementById('incident-photo-input') as HTMLInputElement, {
      target: { files: [file] },
    });
    fireEvent.change(screen.getByLabelText(/What did you observe\?/i), {
      target: { value: 'Open waste pile visible near main street.' },
    });
    fireEvent.change(screen.getByLabelText(/Locality \/ Colony \/ Sector/i), {
      target: { value: 'Navrangpura' },
    });
    fireEvent.click(screen.getByLabelText(/AI Advisory Processing Consent/i));
    fireEvent.click(screen.getByRole('button', { name: /Register Incident Report/i }));

    await waitFor(() => {
      expect(
        fetchSpy.mock.calls.filter(([url]) => String(url).includes('/reports'))
      ).toHaveLength(1);
    });

    const reportCall = fetchSpy.mock.calls.find(([url]) =>
      String(url).includes('/reports')
    )!;
    const body = reportCall[1]?.body as FormData;
    expect(body.get('state_code')).toBe('GJ');
    expect(body.get('city')).toBe('Ahmedabad');
  });

  it('still shows the full static list of 36 states/UTs when jurisdictions call fails', async () => {
    vi.spyOn(global, 'fetch').mockRejectedValueOnce(new TypeError('Offline'));

    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const stateSelect = (await screen.findByLabelText(/State \/ UT/i)) as HTMLSelectElement;
    // 1 placeholder + 36 states/UTs
    await waitFor(() => {
      expect(stateSelect.options).toHaveLength(37);
    });
    expect(screen.getByRole('option', { name: 'Delhi' })).toBeInTheDocument();
    expect(screen.getByRole('option', { name: 'West Bengal' })).toBeInTheDocument();
  });
});
