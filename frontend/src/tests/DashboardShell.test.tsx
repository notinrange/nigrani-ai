import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { DashboardShell } from '../components/dashboard/DashboardShell';
import { StoredReportSession } from '../types/report';

describe('DashboardShell Component', () => {
  const mockReportSession: StoredReportSession = {
    report_id: 'rep_123',
    reference: 'NG-2026-TEST99',
    access_token: 'tok_test',
    status: 'RECEIVED',
    created_at: new Date().toISOString(),
    locality: 'Bhalswa Dairy, Delhi',
    landmark: 'Near Water Tank',
    description: 'Heavy smoke plume observed rising from open waste burning.',
    has_coordinates: true,
    latitude: 28.74,
    longitude: 77.15,
    include_contact_in_complaint: false,
  };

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
      screen.getByText(/No Active Incident Report in this Browser/i)
    ).toBeInTheDocument();

    const newBtn = screen.getByRole('button', { name: /File New Incident Report/i });
    fireEvent.click(newBtn);
    expect(mockToReport).toHaveBeenCalledTimes(1);
  });
});
