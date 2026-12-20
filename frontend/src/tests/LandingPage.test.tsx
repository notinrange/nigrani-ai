import { render, screen, fireEvent } from '@testing-library/react';
import { describe, it, expect, vi } from 'vitest';
import { LandingPage } from '../components/landing/LandingPage';

describe('LandingPage Component', () => {
  it('renders civic alert hero, incident ticket, incident types, steps, and guardrails', () => {
    const mockToReport = vi.fn();
    const mockToDashboard = vi.fn();

    render(
      <LandingPage
        onNavigateToReport={mockToReport}
        onNavigateToDashboard={mockToDashboard}
        hasActiveReport={false}
      />
    );

    // Eyebrow and Archivo hero headline
    expect(
      screen.getByText(/Independent citizen reporting · Delhi pilot/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Saw garbage, smoke or sewage\? Report it properly in two minutes\./i)
    ).toBeInTheDocument();

    // Primary and secondary hero CTAs
    const reportBtns = screen.getAllByRole('button', { name: /Report an incident/i });
    expect(reportBtns.length).toBeGreaterThanOrEqual(1);
    fireEvent.click(reportBtns[0]);
    expect(mockToReport).toHaveBeenCalledTimes(1);

    const openBtn = screen.getByRole('button', { name: /Open my report/i });
    expect(openBtn).toBeInTheDocument();
    fireEvent.click(openBtn);
    expect(mockToDashboard).toHaveBeenCalledTimes(1);

    // Example incident ticket preview
    expect(screen.getByText('Example')).toBeInTheDocument();
    expect(screen.getByText('NG-2026-SAMPLE')).toBeInTheDocument();
    expect(screen.getByText('OPEN')).toBeInTheDocument();
    expect(screen.getByText(/Email opened — not sent yet/i)).toBeInTheDocument();

    // Incident types row (4 tiles)
    expect(screen.getAllByText(/Garbage accumulation/i).length).toBeGreaterThanOrEqual(2);
    expect(screen.getByText(/Open burning \/ smoke/i)).toBeInTheDocument();
    expect(screen.getByText(/Sewage \/ stagnant water/i)).toBeInTheDocument();
    expect(screen.getByText(/Construction dust \/ debris/i)).toBeInTheDocument();

    // 4-step workflow
    expect(screen.getByText(/Photo & place/i)).toBeInTheDocument();
    expect(screen.getByText(/AI describes what's visible/i)).toBeInTheDocument();
    expect(screen.getByText(/You review & pick the authority/i)).toBeInTheDocument();
    expect(screen.getByText(/You send \/ share/i)).toBeInTheDocument();

    // Honest guardrails list
    expect(screen.getByText(/What Nigrani won't do/i)).toBeInTheDocument();
    expect(screen.getByText(/Never sends or posts for you/i)).toBeInTheDocument();
    expect(
      screen.getByText(/Never claims a violation or culprit from a photo/i)
    ).toBeInTheDocument();
    expect(
      screen.getByText(/Never shows your contact details publicly/i)
    ).toBeInTheDocument();
  });
});
