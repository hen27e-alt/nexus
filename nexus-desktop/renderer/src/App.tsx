import React, { useEffect, useState } from 'react';
import type { ServerStatus, NexusEvent } from '@nexus/shared';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Engines } from './pages/Engines';
import { Jobs } from './pages/Jobs';
import { Channels } from './pages/Channels';
import { HomeInspector } from './pages/HomeInspector';
import { serverApi } from './hooks/useServerApi';

type Page = 'home' | 'engines' | 'jobs' | 'channels' | 'network' | 'settings';

export default function App() {
  return (
    <AuthProvider>
      <AppShell />
    </AuthProvider>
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
  const [serverStatus, setServerStatus] = useState<ServerStatus>({ connected: false, version: null, uptime_sec: null });
  const [engineCount, setEngineCount] = useState(0);
  const [onlineEngineCount, setOnlineEngineCount] = useState(0);
  const [activeJobCount, setActiveJobCount] = useState(0);

  useEffect(() => {
    window.nexusAPI.server.getStatus().then(setServerStatus);
    const unsub = window.nexusAPI.events.onServerStatus(setServerStatus);
    return unsub;
  }, []);

  useEffect(() => {
    if (!serverStatus.connected) return;
    Promise.all([
      serverApi.engines.list(),
      serverApi.jobs.list({ status: 'running', limit: 200 }),
    ]).then(([engines, activeJobs]) => {
      setEngineCount(engines.length);
      setOnlineEngineCount(engines.filter((e) => e.operationalStatus === 'online').length);
      setActiveJobCount(activeJobs.length);
    }).catch(() => {});
  }, [serverStatus.connected]);

  useEffect(() => {
    const unsub = window.nexusAPI.events.onJobUpdate((event: NexusEvent) => {
      if (event.type === 'job.created') setActiveJobCount((n) => n + 1);
      if (event.type === 'job.completed' || event.type === 'job.failed') {
        setActiveJobCount((n) => Math.max(0, n - 1));
      }
    });
    return unsub;
  }, []);

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <span className="logo-text">NEXUS</span>
          <span className="logo-version">v0.1.0</span>
        </div>

        <nav className="sidebar-nav">
          <button onClick={() => setPage('home')} className={`nav-item ${page === 'home' ? 'active' : ''}`}>
            <span className="nav-icon">◉</span>
            <span>Home</span>
          </button>
          <button onClick={() => setPage('engines')} className={`nav-item ${page === 'engines' ? 'active' : ''}`}>
            <span className="nav-icon">⚙</span>
            <span>Engines</span>
            {onlineEngineCount > 0 && (
              <span style={{ marginLeft: 'auto', fontSize: 10, color: '#22c55e', background: '#052e16', borderRadius: 10, padding: '1px 6px' }}>
                {onlineEngineCount}
              </span>
            )}
          </button>
          <button onClick={() => setPage('jobs')} className={`nav-item ${page === 'jobs' ? 'active' : ''}`}>
            <span className="nav-icon">▶</span>
            <span>Jobs</span>
            {activeJobCount > 0 && (
              <span style={{ marginLeft: 'auto', fontSize: 10, color: '#06b6d4', background: '#0c2a3a', borderRadius: 10, padding: '1px 6px' }}>
                {activeJobCount}
              </span>
            )}
          </button>
          <button onClick={() => setPage('channels')} className={`nav-item ${page === 'channels' ? 'active' : ''}`}>
            <span className="nav-icon">⬡</span>
            <span>Channels</span>
          </button>
          <button onClick={() => setPage('network')} className={`nav-item ${page === 'network' ? 'active' : ''}`}>
            <span className="nav-icon">⌂</span>
            <span>Network</span>
          </button>
          <button onClick={() => setPage('settings')} className={`nav-item ${page === 'settings' ? 'active' : ''}`}>
            <span className="nav-icon">⚑</span>
            <span>Settings</span>
          </button>
        </nav>

        <div className="sidebar-footer">
          <div className={`server-indicator ${serverStatus.connected ? 'connected' : 'disconnected'}`}>
            <span className="indicator-dot" />
            <span>{serverStatus.connected ? `v${serverStatus.version}` : 'Server offline'}</span>
          </div>
          <button
            onClick={logout}
            style={{ marginTop: 8, fontSize: 11, color: '#4b5563', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
          >
            Sign out ({user?.email})
          </button>
        </div>
      </aside>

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
