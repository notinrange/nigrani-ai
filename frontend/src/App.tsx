import React, { useState, useEffect } from 'react';
import { Header } from './components/common/Header';
import { Footer } from './components/common/Footer';
import { LandingPage } from './components/landing/LandingPage';
import { ReportForm } from './components/report/ReportForm';
import { DashboardShell } from './components/dashboard/DashboardShell';
import { getActiveReportSession } from './services/api';
import { AuthProvider } from './services/auth';
import { StoredReportSession, CreateReportResponse } from './types/report';

export type ScreenType = 'landing' | 'report' | 'dashboard';

export const App: React.FC = () => {
  // Sync state with URL hash for browser history / direct linking support
  const getInitialScreen = (): ScreenType => {
    const hash = window.location.hash.replace('#', '');
    if (hash === 'report') return 'report';
    if (hash === 'dashboard') return 'dashboard';
    return 'landing';
  };

  const [currentScreen, setCurrentScreen] = useState<ScreenType>(getInitialScreen);
  const [activeSession, setActiveSession] = useState<StoredReportSession | null>(() =>
    getActiveReportSession()
  );

  useEffect(() => {
    const handleHashChange = () => {
      const hash = window.location.hash.replace('#', '');
      if (hash === 'report') setCurrentScreen('report');
      else if (hash === 'dashboard') setCurrentScreen('dashboard');
      else setCurrentScreen('landing');
    };

    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, []);

  const navigateTo = (screen: ScreenType) => {
    setCurrentScreen(screen);
    window.location.hash = screen === 'landing' ? '' : screen;
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleReportSuccess = (_response: CreateReportResponse) => {
    // Refresh session state
    const session = getActiveReportSession();
    setActiveSession(session);
  };

  const handleClearSession = () => {
    setActiveSession(null);
  };

  return (
    <AuthProvider>
      <div className="min-h-screen flex flex-col bg-slate-50 text-slate-900">
        <Header
          currentScreen={currentScreen}
          onNavigate={navigateTo}
          hasActiveReport={!!activeSession}
        />

        <main className="flex-1">
          {currentScreen === 'landing' && (
            <LandingPage
              onNavigateToReport={() => navigateTo('report')}
              onNavigateToDashboard={() => navigateTo('dashboard')}
              hasActiveReport={!!activeSession}
            />
          )}

          {currentScreen === 'report' && (
            <ReportForm
              onSuccess={handleReportSuccess}
              onNavigateToDashboard={() => navigateTo('dashboard')}
            />
          )}

          {currentScreen === 'dashboard' && (
            <DashboardShell
              onNavigateToReport={() => navigateTo('report')}
              activeSession={activeSession}
              onClearSession={handleClearSession}
            />
          )}
        </main>

        <Footer />
      </div>
    </AuthProvider>
  );
};

export default App;
