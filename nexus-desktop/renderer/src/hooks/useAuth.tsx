import React, { createContext, useContext, useEffect, useState } from 'react';
import { signInWithEmailAndPassword, signOut, onAuthStateChanged } from 'firebase/auth';
import type { User } from 'firebase/auth';
import { firebaseAuth, DEV_MODE } from '../firebase';

interface NexusUser {
  uid: string;
  email: string;
  role: 'admin' | 'operator' | 'viewer';
  displayName?: string;
}

interface AuthState {
  user: NexusUser | null;
  loading: boolean;
  error: string | null;
}

interface AuthActions {
  login: (email: string, password: string) => Promise<void>;
  logout: () => Promise<void>;
}

const AuthContext = createContext<(AuthState & AuthActions) | null>(null);

// Electron context = window.nexusAPI present (preload bridge). Browser = Tailscale web access.
const IS_ELECTRON = typeof window !== 'undefined' && 'nexusAPI' in window;
const API_BASE = IS_ELECTRON ? 'http://127.0.0.1:7700/api/v1' : '/api/v1';

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [state, setState] = useState<AuthState>({ user: null, loading: true, error: null });

  useEffect(() => {
    if (DEV_MODE) {
      // Auto-login in dev mode
      devLogin();
      return;
    }

    if (!firebaseAuth) {
      setState({ user: null, loading: false, error: 'Firebase not initialized' });
      return;
    }

    const unsub = onAuthStateChanged(firebaseAuth, async (fbUser: User | null) => {
      if (!fbUser) {
        setState({ user: null, loading: false, error: null });
        return;
      }
      await exchangeToken(fbUser);
    });

    return unsub;
  }, []);

  async function devLogin() {
    try {
      const res = await fetch(`${API_BASE}/health`);
      if (!res.ok) throw new Error(`Server returned ${res.status}`);
      setState({
        user: { uid: 'dev-admin', email: 'dev@nexus.local', role: 'admin', displayName: 'Dev Admin' },
        loading: false,
        error: null,
      });
    } catch (err) {
      console.error('[devLogin] failed:', err);
      setState({ user: null, loading: false, error: 'Cannot reach NEXUS Server' });
    }
  }

  async function exchangeToken(fbUser: User) {
    try {
      const idToken = await fbUser.getIdToken();
      const res = await fetch(`${API_BASE}/auth/verify`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        credentials: 'include',
        body: JSON.stringify({ idToken }),
      });

      if (!res.ok) throw new Error('Auth exchange failed');
      const json = await res.json() as { data: { user: NexusUser } };
      setState({ user: json.data.user, loading: false, error: null });
    } catch {
      setState({ user: null, loading: false, error: 'Session exchange failed' });
    }
  }

  async function login(email: string, password: string) {
    setState((s) => ({ ...s, loading: true, error: null }));
    try {
      if (DEV_MODE) {
        await devLogin();
        return;
      }
      if (!firebaseAuth) throw new Error('Firebase not initialized');
      await signInWithEmailAndPassword(firebaseAuth, email, password);
      // onAuthStateChanged will call exchangeToken
    } catch (err) {
      setState((s) => ({
        ...s,
        loading: false,
        error: err instanceof Error ? err.message : 'Login failed',
      }));
      throw err;
    }
  }

  async function logout() {
    try {
      await fetch(`${API_BASE}/auth/logout`, {
        method: 'POST',
        credentials: 'include',
      });
      if (!DEV_MODE && firebaseAuth) await signOut(firebaseAuth);
    } finally {
      setState({ user: null, loading: false, error: null });
    }
  }

  return (
    <AuthContext.Provider value={{ ...state, login, logout }}>
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth() {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
