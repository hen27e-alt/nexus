import React, { useEffect, useState, useCallback } from 'react';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Engines } from './pages/Engines';
import { Jobs } from './pages/Jobs';
import { Channels } from './pages/Channels';
import { HomeInspector } from './pages/HomeInspector';
import { serverApi } from './hooks/useServerApi';

class AppErrorBoundary extends React.Component<{ children: React.ReactNode }, { error: Error | null }> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { error: null };
  }
  static getDerivedStateFromError(error: Error) { return { error }; }
  render() {
    if (this.state.error) {
      return (
        <div style={{ padding: 32, background: '#0a0f1e', color: '#f87171', minHeight: '100vh', fontFamily: 'monospace', fontSize: 13 }}>
          <div style={{ marginBottom: 12, fontSize: 16, fontWeight: 700 }}>NEXUS — Render Error</div>
          <pre style={{ whiteSpace: 'pre-wrap', wordBreak: 'break-all' }}>{this.state.error.message}</pre>
          <pre style={{ marginTop: 8, color: '#6b7280', whiteSpace: 'pre-wrap' }}>{this.state.error.stack}</pre>
        </div>
      );
    }
    return this.props.children;
  }
}

type Page = 'home' | 'engines' | 'jobs' | 'channels' | 'network' | 'settings';

const IS_ELECTRON = typeof window !== 'undefined' && 'nexusAPI' in window;

export default function App() {
  return (
    <AppErrorBoundary>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </AppErrorBoundary>
  );
}

function AppShell() {
  const { user, loading } = useAuth();

  if (loading) {
    return (
      <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'center', height: '100vh', background: '#0a0f1e', color: '#6b7280', fontSize: 14 }}>
        Loading…
      </div>
    );
  }

  if (!user) return <Login />;
  return <MainLayout />;
}

function MainLayout() {
  const { user, logout } = useAuth();
  const [page, setPage] = useState<Page>('home');
  const [connected, setConnected] = useState(false);
  const [version, setVersion] = useState<string | null>(null);
  const [engineCount, setEngineCount] = useState(0);
  const [onlineEngineCount, setOnlineEngineCount] = useState(0);
  const [activeJobCount, setActiveJobCount] = useState(0);

  // Web mode: poll server status every 30s
  const pollStatus = useCallback(async () => {
    try {
      const engines = await serverApi.engines.list();
      setConnected(true);
      setEngineCount(engines.length);
      setOnlineEngineCount(engines.filter((e) => e.operationalStatus === 'online').length);
    } catch {
      setConnected(false);
    }
    try {
      const jobs = await serverApi.jobs.list({ status: 'running', limit: 200 });
      setActiveJobCount(jobs.length);
    } catch { /* ignore */ }
  }, []);

  useEffect(() => {
    if (IS_ELECTRON) {
      // Electron mode: use IPC bridge
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const api = (window as any).nexusAPI;
      api.server.getStatus().then((s: { connected: boolean; version: string | null }) => {
        setConnected(s.connected);
        setVersion(s.version);
      });
      const unsub1 = api.server.onServerStatus((s: { connected: boolean; version: string | null }) => {
        setConnected(s.connected);
        setVersion(s.version);
      });
      const unsub2 = api.events.onJobUpdate((event: { type: string }) => {
        if (event.type === 'job.created') setActiveJobCount((n) => n + 1);
        if (event.type === 'job.completed' || event.type === 'job.failed') {
          setActiveJobCount((n) => Math.max(0, n - 1));
        }
      });
      return () => { unsub1(); unsub2(); };
    } else {
      // Web mode: poll
      void pollStatus();
      const interval = setInterval(() => { void pollStatus(); }, 30000);
      return () => clearInterval(interval);
    }
  }, [pollStatus]);

  useEffect(() => {
    if (connected && !IS_ELECTRON) {
      void pollStatus();
    }
  }, [connected, pollStatus]);

  const serverStatus = { connected, version, uptime_sec: null };

  const NAV_ITEMS = [
    { id: 'home' as Page, icon: '◉', label: 'Home' },
    { id: 'engines' as Page, icon: '⚙', label: 'Engines' },
    { id: 'jobs' as Page, icon: '▶', label: 'Jobs' },
    { id: 'channels' as Page, icon: '⬡', label: 'Channels' },
    { id: 'network' as Page, icon: '⌂', label: 'Network' },
  ];

  return (
    <div className="app">
      {/* Desktop sidebar */}
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="logo-icon">NX</div>
          <span className="logo-text">NEXUS</span>
          <span className="logo-version">0.1</span>
        </div>

        <nav className="sidebar-nav">
          {([
            { id: 'home', icon: '◉', label: 'Home' },
            { id: 'engines', icon: '⚙', label: 'Engines', badge: onlineEngineCount > 0 ? String(onlineEngineCount) : null, badgeColor: '#22c55e', badgeBg: '#052e16' },
            { id: 'jobs', icon: '▶', label: 'Jobs', badge: activeJobCount > 0 ? String(activeJobCount) : null, badgeColor: '#06b6d4', badgeBg: '#0c2a3a' },
            { id: 'channels', icon: '⬡', label: 'Channels' },
            { id: 'network', icon: '⌂', label: 'Network' },
            { id: 'settings', icon: '⚑', label: 'Settings' },
          ] as Array<{ id: Page; icon: string; label: string; badge?: string | null; badgeColor?: string; badgeBg?: string }>).map(({ id, icon, label, badge, badgeColor, badgeBg }) => (
            <button key={id} onClick={() => setPage(id)} className={`nav-item ${page === id ? 'active' : ''}`}>
              <span className="nav-icon">{icon}</span>
              <span>{label}</span>
              {badge && (
                <span style={{ marginLeft: 'auto', fontSize: 10, color: badgeColor, background: badgeBg, borderRadius: 10, padding: '1px 6px' }}>
                  {badge}
                </span>
              )}
            </button>
          ))}
        </nav>

        <div className="sidebar-footer">
          <div className={`server-indicator ${connected ? 'connected' : 'disconnected'}`}>
            <span className="indicator-dot" />
            <span>{connected ? (version ? `v${version}` : 'Online') : 'Server offline'}</span>
          </div>
          <button
            onClick={() => { void logout(); }}
            style={{ marginTop: 8, fontSize: 11, color: '#4b5563', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            Sign out ({user?.email})
          </button>
        </div>
      </aside>

      {/* Mobile header */}
      <div className="mobile-header">
        <span className="mobile-header-title">NEXUS</span>
        <div className="mobile-header-status">
          <span style={{ width: 7, height: 7, borderRadius: '50%', background: connected ? '#22c55e' : '#ef4444', display: 'inline-block' }} />
          <span>{connected ? 'Online' : 'Offline'}</span>
        </div>
      </div>

      <main className="content">
        {page === 'home' && (
          <Dashboard
            serverStatus={serverStatus}
            engineCount={engineCount}
            onlineEngineCount={onlineEngineCount}
            activeJobCount={activeJobCount}
          />
        )}
        {page === 'engines' && <Engines />}
        {page === 'jobs' && <Jobs />}
        {page === 'channels' && <Channels />}
        {page === 'network' && <HomeInspector />}
        {page === 'settings' && <Placeholder title="Settings" />}
      </main>

      {/* Mobile bottom navigation */}
      <nav className="mobile-nav">
        {NAV_ITEMS.map(({ id, icon, label }) => (
          <button key={id} onClick={() => setPage(id)} className={`mobile-nav-item ${page === id ? 'active' : ''}`}>
            <span className="mobile-nav-icon">{icon}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>
    </div>
  );
}

function Placeholder({ title }: { title: string }) {
  return (
    <div style={{ padding: '32px 40px' }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: '#f9fafb', marginBottom: 8 }}>{title}</h1>
      <p style={{ color: '#4b5563', fontSize: 13 }}>Coming in a future phase.</p>
    </div>
  );
}
