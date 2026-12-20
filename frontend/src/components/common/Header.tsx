import React, { useState } from 'react';
import { Menu, X, LogIn, LogOut } from 'lucide-react';
import { authEnabled, signInWithGoogle, signOut, useAuth } from '../../services/auth';

interface HeaderProps {
  currentScreen: 'landing' | 'report' | 'dashboard';
  onNavigate: (screen: 'landing' | 'report' | 'dashboard') => void;
  hasActiveReport?: boolean;
}

const NigraniMark: React.FC<{ className?: string }> = ({ className = 'w-6 h-6' }) => (
  <svg
    viewBox="0 0 24 24"
    fill="none"
    xmlns="http://www.w3.org/2000/svg"
    className={className}
    aria-hidden="true"
  >
    <circle cx="12" cy="12" r="9.5" stroke="currentColor" strokeWidth="1.75" />
    <path
      d="M5.5 12C7.2 9.2 9.4 7.8 12 7.8C14.6 7.8 16.8 9.2 18.5 12C16.8 14.8 14.6 16.2 12 16.2C9.4 16.2 7.2 14.8 5.5 12Z"
      stroke="currentColor"
      strokeWidth="1.75"
      strokeLinejoin="round"
    />
    <circle cx="12" cy="12" r="2" fill="currentColor" />
  </svg>
);

export const Header: React.FC<HeaderProps> = ({
  currentScreen,
  onNavigate,
  hasActiveReport = false,
}) => {
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [authActionError, setAuthActionError] = useState<string | null>(null);
  const [isAuthBusy, setIsAuthBusy] = useState(false);
  const { email, signedIn, loading } = useAuth();

  const handleSignIn = async () => {
    setAuthActionError(null);
    setIsAuthBusy(true);
    try {
      await signInWithGoogle();
    } catch (err: unknown) {
      setAuthActionError(
        err instanceof Error ? err.message : 'Unable to start Google sign-in.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleSignOut = async () => {
    setAuthActionError(null);
    setIsAuthBusy(true);
    try {
      await signOut();
    } catch (err: unknown) {
      setAuthActionError(
        err instanceof Error ? err.message : 'Unable to sign out right now.'
      );
    } finally {
      setIsAuthBusy(false);
    }
  };

  const handleNav = (screen: 'landing' | 'report' | 'dashboard') => {
    onNavigate(screen);
    setMobileMenuOpen(false);
  };

  React.useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setMobileMenuOpen(false);
      }
    };
    if (mobileMenuOpen) {
      window.addEventListener('keydown', handleKeyDown);
    }
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [mobileMenuOpen]);

  const navLinkClass = (active: boolean) =>
    `btn-press min-h-[44px] inline-flex items-center gap-2 px-1 py-2 text-sm font-medium border-b-2 transition-colors whitespace-nowrap ${
      active
        ? 'border-accent text-ink font-semibold'
        : 'border-transparent text-ink-muted hover-underline-link'
    }`;

  return (
    <header className="sticky top-0 z-40 bg-paper border-b border-line">
      {/* Top disclosure bar */}
      <div className="bg-ink text-paper text-xs py-1.5 px-4 text-center">
        <span>
          Independent citizen reporting assistant. Not affiliated with CPCB, MCD, or Delhi Government.
        </span>
      </div>

      <div className="max-w-journal mx-auto px-3 sm:px-6 h-16 flex items-center justify-between gap-2 sm:gap-4">
        {/* Wordmark */}
        <button
          type="button"
          onClick={() => handleNav('landing')}
          className="btn-press min-h-[44px] inline-flex items-center gap-2 text-left rounded-lg shrink-0"
          aria-label="Nigrani AI Home"
        >
          <NigraniMark className="w-6 h-6 sm:w-7 sm:h-7 text-ink shrink-0" />
          <span className="flex items-baseline gap-1 sm:gap-1.5">
            <span className="font-display font-bold text-lg sm:text-xl tracking-tight text-ink">
              Nigrani
            </span>
            <span className="font-sans font-medium text-xs tracking-[0.08em] uppercase text-ink-muted">
              AI
            </span>
          </span>
        </button>

        {/* Right cluster: desktop nav + compact auth control + mobile menu toggle */}
        <div className="flex items-center gap-2 sm:gap-4 min-w-0">
          <nav className="hidden md:flex items-center gap-5 lg:gap-6" aria-label="Main Navigation">
            <button
              type="button"
              onClick={() => handleNav('landing')}
              className={navLinkClass(currentScreen === 'landing')}
            >
              Overview
            </button>

            <button
              type="button"
              onClick={() => handleNav('report')}
              className={navLinkClass(currentScreen === 'report')}
            >
              Report Incident
            </button>

            <button
              type="button"
              onClick={() => handleNav('dashboard')}
              className={navLinkClass(currentScreen === 'dashboard')}
            >
              <span>My Report</span>
              {hasActiveReport && (
                <span
                  className="w-2 h-2 rounded-full bg-accent shrink-0"
                  aria-label="Active report session"
                />
              )}
            </button>
          </nav>

          {/* Optional Google Sign-in inline inside header bar */}
          {authEnabled && !loading && (
            <div className="flex items-center gap-2 shrink-0 md:pl-3 md:border-l md:border-line">
              {signedIn ? (
                <>
                  <span
                    className="hidden lg:inline text-xs text-ink-2 font-medium max-w-[160px] truncate"
                    title={email || 'Signed in'}
                  >
                    {email || 'Signed in'}
                  </span>
                  <button
                    type="button"
                    disabled={isAuthBusy}
                    onClick={handleSignOut}
                    className="btn-press min-h-[40px] sm:min-h-[44px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-line-strong bg-surface text-ink hover-surface text-xs sm:text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <LogOut className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                    <span>Sign out</span>
                  </button>
                </>
              ) : (
                <>
                  <button
                    type="button"
                    disabled={isAuthBusy}
                    onClick={handleSignIn}
                    title="Optional. Signing in saves your reports to your account so you don't need the access token."
                    className="btn-press min-h-[40px] sm:min-h-[44px] inline-flex items-center gap-1.5 px-2.5 sm:px-3 py-1.5 rounded-lg border border-line-strong bg-surface text-ink hover-surface text-xs sm:text-sm font-medium disabled:opacity-50 disabled:cursor-not-allowed whitespace-nowrap"
                  >
                    <LogIn className="w-3.5 h-3.5 sm:w-4 sm:h-4 shrink-0" aria-hidden="true" />
                    <span>
                      Sign in<span className="hidden sm:inline"> with Google</span>
                    </span>
                  </button>
                  <span className="sr-only">
                    Optional. Signing in saves your reports to your account so you don&apos;t need the access token.
                  </span>
                </>
              )}
            </div>
          )}

          {/* Mobile menu toggle */}
          <button
            type="button"
            onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
            className="btn-press md:hidden min-h-[44px] min-w-[44px] inline-flex items-center justify-center text-ink hover-surface rounded-lg shrink-0"
            aria-expanded={mobileMenuOpen}
            aria-label="Toggle navigation menu"
          >
            {mobileMenuOpen ? <X className="w-5 h-5" aria-hidden="true" /> : <Menu className="w-5 h-5" aria-hidden="true" />}
          </button>
        </div>
      </div>

      {/* Inline auth error banner (only rendered on failure) */}
      {authActionError && (
        <div className="border-t border-danger/30 bg-danger-soft px-4 py-2">
          <p
            role="alert"
            aria-live="assertive"
            className="max-w-journal mx-auto text-xs text-danger font-medium text-center sm:text-right"
          >
            {authActionError}
          </p>
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="animate-panel-enter md:hidden border-t border-line bg-paper px-4 py-3 space-y-1 shadow-elevated overscroll-contain">
          <button
            type="button"
            onClick={() => handleNav('landing')}
            className={`btn-press w-full min-h-[44px] text-left px-3 py-2.5 rounded-lg text-sm font-medium border-l-2 ${
              currentScreen === 'landing'
                ? 'border-accent bg-accent-soft text-ink font-semibold'
                : 'border-transparent text-ink-2'
            }`}
          >
            Overview
          </button>
          <button
            type="button"
            onClick={() => handleNav('report')}
            className={`btn-press w-full min-h-[44px] text-left px-3 py-2.5 rounded-lg text-sm font-medium border-l-2 ${
              currentScreen === 'report'
                ? 'border-accent bg-accent-soft text-ink font-semibold'
                : 'border-transparent text-ink-2'
            }`}
          >
            Report Incident
          </button>
          <button
            type="button"
            onClick={() => handleNav('dashboard')}
            className={`btn-press w-full min-h-[44px] flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium border-l-2 ${
              currentScreen === 'dashboard'
                ? 'border-accent bg-accent-soft text-ink font-semibold'
                : 'border-transparent text-ink-2'
            }`}
          >
            <span>My Report</span>
            {hasActiveReport && (
              <span className="text-xs font-medium text-ink bg-accent-soft border border-accent/45 px-2 py-0.5 rounded-full">
                Active
              </span>
            )}
          </button>
        </div>
      )}
    </header>
  );
};
