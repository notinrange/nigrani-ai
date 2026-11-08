import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import { describe, it, expect, vi, beforeEach } from 'vitest';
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
  });

  it('renders all report form fields properly', () => {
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

  it('validates required fields on empty submit', async () => {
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
  });

  it('enforces description minimum character count of 10 characters', async () => {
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
  });

  it('toggles contact info section and ensures include_contact toggle is unchecked by default', () => {
    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    const contactAccordion = screen.getByRole('button', { name: /Contact Information/i });
    fireEvent.click(contactAccordion);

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

  it('successfully submits valid mock report and displays reference code', async () => {
    render(
      <ReportForm
        onSuccess={mockOnSuccess}
        onNavigateToDashboard={mockOnNavigateToDashboard}
      />
    );

    // Create a mock file
    const file = new File(['mock-image-binary-data'], 'test-smoke.jpg', {
      type: 'image/jpeg',
    });

    const fileInput = document.getElementById('incident-photo-input') as HTMLInputElement;
    fireEvent.change(fileInput, { target: { files: [file] } });

    // Fill description
    const descInput = screen.getByLabelText(/What did you observe\?/i);
    fireEvent.change(descInput, {
      target: { value: 'Large dark plume of smoke rising from a waste heap in Bhalswa.' },
    });

    // Fill locality
    const localityInput = screen.getByLabelText(/Locality \/ Colony \/ Sector/i);
    fireEvent.change(localityInput, { target: { value: 'Bhalswa Dairy, North West Delhi' } });

    // Check AI consent
    const consentCheckbox = screen.getByLabelText(/AI Advisory Processing Consent/i);
    fireEvent.click(consentCheckbox);

    // Submit form
    const submitBtn = screen.getByRole('button', { name: /Register Incident Report/i });
    fireEvent.click(submitBtn);

    // Expect loading state
    expect(screen.getByText(/Registering Incident Report.../i)).toBeInTheDocument();

    // Wait for submission confirmation
    await waitFor(
      () => {
        expect(screen.getByText(/Incident Report Received/i)).toBeInTheDocument();
      },
      { timeout: 3000 }
    );

    expect(screen.getByText(/Status: RECEIVED/i)).toBeInTheDocument();
    expect(screen.getByText(/NG-2026-/i)).toBeInTheDocument();
    expect(mockOnSuccess).toHaveBeenCalledTimes(1);
  });
});
