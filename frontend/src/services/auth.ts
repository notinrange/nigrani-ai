import React, { createContext, useContext, useEffect, useState } from 'react';
import {
  createClient,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';

/**
 * Optional Google sign-in via Supabase Auth ONLY (decision D-011).
 * Never use this client for database or storage operations.
 * All data/evidence requests go through the FastAPI backend.
 * Never log access tokens.
 */

const supabaseUrl = (import.meta.env.VITE_SUPABASE_URL || '').trim();
const supabasePublishableKey = (
  import.meta.env.VITE_SUPABASE_PUBLISHABLE_KEY || ''
).trim();

export const authEnabled = Boolean(supabaseUrl && supabasePublishableKey);

const supabase: SupabaseClient | null = authEnabled
  ? createClient(supabaseUrl, supabasePublishableKey, {
      auth: {
        flowType: 'pkce',
        persistSession: true,
        autoRefreshToken: true,
        detectSessionInUrl: true,
      },
    })
  : null;

let currentSession: Session | null = null;

export interface AuthState {
  email: string | null;
  signedIn: boolean;
  loading: boolean;
}

const DEFAULT_AUTH_STATE: AuthState = {
  email: null,
  signedIn: false,
  loading: false,
};

const AuthContext = createContext<AuthState>(DEFAULT_AUTH_STATE);

export function getAccessToken(): string | null {
  return currentSession?.access_token ?? null;
}

export async function signInWithGoogle(): Promise<void> {
  if (!supabase) return;
  const { error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: {
      redirectTo: window.location.origin,
    },
  });
  if (error) {
    throw new Error('Unable to start Google sign-in. Please try again.');
  }
}

export async function signOut(): Promise<void> {
  if (!supabase) {
    currentSession = null;
    return;
  }
  const { error } = await supabase.auth.signOut();
  currentSession = null;
  if (error) {
    throw new Error('Unable to sign out right now. Please try again.');
  }
}

export interface AuthProviderProps {
  children: React.ReactNode;
}

export const AuthProvider: React.FC<AuthProviderProps> = ({ children }) => {
  const [state, setState] = useState<AuthState>(() =>
    authEnabled
      ? { email: null, signedIn: false, loading: true }
      : DEFAULT_AUTH_STATE
  );

  useEffect(() => {
    if (!supabase) {
      currentSession = null;
      return;
    }

    let cancelled = false;

    supabase.auth
      .getSession()
      .then(({ data }) => {
        if (cancelled) return;
        currentSession = data.session ?? null;
        setState({
          email: currentSession?.user?.email ?? null,
          signedIn: Boolean(currentSession),
          loading: false,
        });
      })
      .catch(() => {
        if (cancelled) return;
        currentSession = null;
        setState(DEFAULT_AUTH_STATE);
      });

    const { data: authListener } = supabase.auth.onAuthStateChange(
      (_event, session) => {
        currentSession = session ?? null;
        setState({
          email: currentSession?.user?.email ?? null,
          signedIn: Boolean(currentSession),
          loading: false,
        });
      }
    );

    return () => {
      cancelled = true;
      authListener.subscription.unsubscribe();
    };
  }, []);

  return React.createElement(AuthContext.Provider, { value: state }, children);
};

export function useAuth(): AuthState {
  return useContext(AuthContext);
}
