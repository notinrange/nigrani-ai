import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LandingPage } from '../components/landing/LandingPage';

describe('LandingPage Component', () => {
  it('renders landing hero, CTAs, and disclaimers', () => {
    const mockToReport = vi.fn();
    const mockToDashboard = vi.fn();

    render(
      <LandingPage
        onNavigateToReport={mockToReport}
        onNavigateToDashboard={mockToDashboard}
        hasActiveReport={false}
      />
    );

    // Headline and brand statements
    expect(screen.getByText(/Turn Pollution Evidence Into/i)).toBeInTheDocument();
    expect(screen.getByText(/Actionable Reports/i)).toBeInTheDocument();
    expect(
      screen.getByText(/prepare evidence-backed civic complaints/i)
    ).toBeInTheDocument();
    expect(screen.getByText(/Independent Citizen Environmental Tool · Delhi NCR Pilot/i)).toBeInTheDocument();

    // CTA buttons
    const reportBtn = screen.getByRole('button', { name: /Report an Incident Now/i });
    expect(reportBtn).toBeInTheDocument();
    fireEvent.click(reportBtn);
    expect(mockToReport).toHaveBeenCalledTimes(1);

    const trackBtn = screen.getByRole('button', { name: /Track Existing Report/i });
    expect(trackBtn).toBeInTheDocument();
    fireEvent.click(trackBtn);
    expect(mockToDashboard).toHaveBeenCalledTimes(1);

    // Scope and Guardrails
    expect(screen.getByText(/What Nigrani AI Covers/i)).toBeInTheDocument();
    expect(screen.getByText(/Transparent Scientific Limits/i)).toBeInTheDocument();
    expect(screen.getByText(/No fake AQI \/ PM2.5 readings/i)).toBeInTheDocument();
  });
});
