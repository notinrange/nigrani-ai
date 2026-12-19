import React, { useState } from 'react';
import { ShieldAlert, PlusCircle, LayoutDashboard, Menu, X, Info, LogIn, LogOut } from 'lucide-react';
import { Badge } from './Badge';
import { authEnabled, signInWithGoogle, signOut, useAuth } from '../../services/auth';

interface HeaderProps {
  currentScreen: 'landing' | 'report' | 'dashboard';
  onNavigate: (screen: 'landing' | 'report' | 'dashboard') => void;
  hasActiveReport?: boolean;
}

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

  // Close mobile menu on Escape key press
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

  return (
    <header className="sticky top-0 z-40 bg-white/95 backdrop-blur-md border-b border-slate-200">
      {/* Top micro-bar: independence disclosure */}
      <div className="bg-slate-900 text-slate-300 text-[11px] py-1 px-4 text-center font-medium flex items-center justify-center gap-2">
        <Info className="w-3.5 h-3.5 text-brand-400 shrink-0" />
        <span>
          Independent citizen reporting assistant. Not affiliated with CPCB, MCD, or Delhi Government.
        </span>
      </div>

      <div className="max-w-6xl mx-auto px-4 sm:px-6 h-16 flex items-center justify-between">
        {/* Brand identity */}
        <button
          onClick={() => handleNav('landing')}
          className="flex items-center gap-2.5 text-left group focus-visible:outline-none"
          aria-label="Nigrani AI Home"
        >
          <div className="w-9 h-9 rounded-lg bg-brand-700 flex items-center justify-center text-white shadow-xs group-hover:bg-brand-800 transition-colors">
            <ShieldAlert className="w-5 h-5 text-emerald-200" />
          </div>
          <div>
            <div className="flex items-center gap-2">
              <span className="font-bold text-slate-900 text-lg tracking-tight">Nigrani AI</span>
              <span className="hidden sm:inline-block">
                <Badge variant="brand" size="sm">Pilot</Badge>
              </span>
            </div>
            <p className="text-[11px] text-slate-500 font-medium -mt-0.5">
              Citizen Environmental Reporting
            </p>
          </div>
        </button>

        {/* Desktop Navigation */}
        <nav className="hidden md:flex items-center gap-1.5" aria-label="Main Navigation">
          <button
            onClick={() => handleNav('landing')}
            className={`px-3.5 py-2 text-sm font-medium rounded-lg transition-colors ${
              currentScreen === 'landing'
                ? 'text-brand-800 bg-brand-50 font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            Overview
          </button>

          <button
            onClick={() => handleNav('report')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors ${
              currentScreen === 'report'
                ? 'bg-brand-600 text-white shadow-xs'
                : 'bg-emerald-50 text-brand-800 hover:bg-emerald-100 font-semibold'
            }`}
          >
            <PlusCircle className="w-4 h-4" />
            <span>Report Incident</span>
          </button>

          <button
            onClick={() => handleNav('dashboard')}
            className={`flex items-center gap-1.5 px-3.5 py-2 text-sm font-medium rounded-lg transition-colors ${
              currentScreen === 'dashboard'
                ? 'text-brand-800 bg-brand-50 font-semibold'
                : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100'
            }`}
          >
            <LayoutDashboard className="w-4 h-4" />
            <span>My Report</span>
            {hasActiveReport && (
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
            )}
          </button>
        </nav>

        {/* Mobile menu toggle */}
        <button
          type="button"
          onClick={() => setMobileMenuOpen(!mobileMenuOpen)}
          className="md:hidden p-2 text-slate-600 hover:text-slate-900 hover:bg-slate-100 rounded-lg"
          aria-expanded={mobileMenuOpen}
          aria-label="Toggle navigation menu"
        >
          {mobileMenuOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
        </button>
      </div>

      {/* Optional Google Sign-in Bar (hidden when auth env vars are empty) */}
      {authEnabled && !loading && (
        <div className="border-t border-slate-100 bg-slate-50/80 px-4 sm:px-6 py-2">
          <div className="max-w-6xl mx-auto flex flex-col sm:flex-row sm:items-center sm:justify-end gap-2">
            {signedIn ? (
              <div className="flex flex-wrap items-center sm:justify-end gap-2 text-xs min-w-0">
                <span className="text-slate-700 font-medium break-all">
                  {email || 'Signed in'}
                </span>
                <button
                  type="button"
                  disabled={isAuthBusy}
                  onClick={handleSignOut}
                  className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-700 hover:bg-slate-100 text-xs font-medium disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <LogOut className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Sign out</span>
                </button>
              </div>
            ) : (
              <div className="flex flex-col sm:items-end gap-1 min-w-0">
                <button
                  type="button"
                  disabled={isAuthBusy}
                  onClick={handleSignIn}
                  className="self-start sm:self-end inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 bg-white text-slate-800 hover:bg-slate-100 text-xs font-medium disabled:opacity-50 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-brand-500"
                >
                  <LogIn className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                  <span>Sign in with Google</span>
                </button>
                <p className="text-[11px] text-slate-500 leading-snug">
                  Optional. Signing in saves your reports to your account so you don&apos;t need the access token.
                </p>
              </div>
            )}
          </div>
          {authActionError && (
            <p role="alert" aria-live="assertive" className="max-w-6xl mx-auto text-[11px] text-rose-700 mt-1 sm:text-right">
              {authActionError}
            </p>
          )}
        </div>
      )}

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div className="md:hidden border-t border-slate-200 bg-white px-4 py-3 space-y-1.5 shadow-lg">
          <button
            onClick={() => handleNav('landing')}
            className={`w-full text-left px-3 py-2.5 rounded-lg text-sm font-medium ${
              currentScreen === 'landing' ? 'bg-brand-50 text-brand-800 font-semibold' : 'text-slate-700'
            }`}
          >
            Overview & How It Works
          </button>
          <button
            onClick={() => handleNav('report')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium ${
              currentScreen === 'report'
                ? 'bg-brand-600 text-white font-semibold'
                : 'bg-emerald-50 text-brand-800'
            }`}
          >
            <span className="flex items-center gap-2">
              <PlusCircle className="w-4 h-4" />
              Report Incident
            </span>
            <span className="text-xs bg-emerald-700/20 px-2 py-0.5 rounded text-inherit">New</span>
          </button>
          <button
            onClick={() => handleNav('dashboard')}
            className={`w-full flex items-center justify-between px-3 py-2.5 rounded-lg text-sm font-medium ${
              currentScreen === 'dashboard' ? 'bg-brand-50 text-brand-800 font-semibold' : 'text-slate-700'
            }`}
          >
            <span className="flex items-center gap-2">
              <LayoutDashboard className="w-4 h-4" />
              My Report Status
            </span>
            {hasActiveReport && (
              <Badge variant="success" size="sm">Active Session</Badge>
            )}
          </button>
        </div>
      )}
    </header>
  );
};
