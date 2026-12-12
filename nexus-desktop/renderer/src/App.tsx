import React, { useEffect, useState } from 'react';
import type { ServerStatus, NexusEvent } from '@nexus/shared';
import { AuthProvider, useAuth } from './hooks/useAuth';
import { Login } from './pages/Login';
import { Dashboard } from './pages/Dashboard';
import { Engines } from './pages/Engines';
import { Jobs } from './pages/Jobs';
import { Channels } from './pages/Channels';
import { HomeInspector } from './pages/HomeInspector';
import { Settings, EngineIntegrations } from './pages/Settings';
import { Stats } from './pages/Stats';
import { LeonidasJobs } from './pages/LeonidasJobs';
import { VideoStudio } from './pages/VideoStudio';
import { FilmStudio } from './pages/FilmStudio';
import { serverApi } from './hooks/useServerApi';
import { notifyLocal } from './hooks/usePushNotifications';
import { PreferencesProvider, usePreferences, copy, type LandingPage } from './preferences/Preferences';

type Page = LandingPage | 'settings' | 'stats' | 'leonidas' | 'integrations' | 'video' | 'film';

export default function App() {
  return (
    <PreferencesProvider>
      <AuthProvider>
        <AppShell />
      </AuthProvider>
    </PreferencesProvider>
  );
}

function AppShell() {
  const { user, loading } = useAuth();
  const { preferences } = usePreferences();

  if (loading) {
    return <div className="boot-screen"><div className="brand-mark">N</div><div className="boot-wordmark">NEXUS</div><span>{preferences.language === 'he' ? 'מאתחל סביבת עבודה' : 'Preparing workspace'}</span></div>;
  }

  if (!user) return <Login />;
  return <MainLayout />;
}

function MainLayout() {
  const { user, logout } = useAuth();
  const { preferences } = usePreferences();
  const t = copy[preferences.language];
  const [page, setPage] = useState<Page>(preferences.landingPage);
  const [serverStatus, setServerStatus] = useState<ServerStatus>({ connected: false, version: null, uptime_sec: null });
  const [engineCount, setEngineCount] = useState(0);
  const [onlineEngineCount, setOnlineEngineCount] = useState(0);
  const [activeJobCount, setActiveJobCount] = useState(0);

  const hasIPC = typeof window !== 'undefined' && 'nexusAPI' in window;

  useEffect(() => {
    const checkServer = () =>
      fetch('/api/v1/health', { credentials: 'include' })
        .then((r) => r.json())
        .then((d: any) => setServerStatus({ connected: true, version: d.version ?? null, uptime_sec: d.uptime_sec ?? null }))
        .catch(() => setServerStatus({ connected: false, version: null, uptime_sec: null }));

    if (hasIPC) {
      (window as any).nexusAPI.server.getStatus().then(setServerStatus).catch(() => {});
      const unsub = (window as any).nexusAPI.events.onServerStatus(setServerStatus);
      return unsub;
    } else {
      checkServer();
      const id = setInterval(checkServer, 15_000);
      return () => clearInterval(id);
    }
  }, [hasIPC]);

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
    if (!hasIPC) return;
    const unsub = (window as any).nexusAPI.events.onJobUpdate((event: NexusEvent) => {
      if (event.type === 'job.created') setActiveJobCount((n) => n + 1);
      if (event.type === 'job.completed') {
        setActiveJobCount((n) => Math.max(0, n - 1));
        notifyLocal('NEXUS', `משימה הושלמה ✓`);
      }
      if (event.type === 'job.failed') {
        setActiveJobCount((n) => Math.max(0, n - 1));
        notifyLocal('NEXUS — שגיאה', `משימה נכשלה`);
      }
    });
    return unsub;
  }, [hasIPC]);

  const he = preferences.language === 'he';
  const nav: Array<{ id: Page; label: string; icon: string; count?: number }> = [
    { id: 'home' as const, label: t.home, icon: '◫' },
    { id: 'engines' as const, label: t.engines, icon: '◇', count: onlineEngineCount },
    { id: 'jobs' as const, label: t.jobs, icon: '⌁', count: activeJobCount },
    { id: 'leonidas' as const, label: he ? 'LEONIDAS' : 'LEONIDAS', icon: '↓' },
    { id: 'channels' as const, label: t.channels, icon: '▤' },
    { id: 'network' as const, label: t.network, icon: '⌘' },
    { id: 'stats' as const, label: he ? 'סטטיסטיקות' : 'Stats', icon: '◈' },
    { id: 'video' as const, label: he ? 'אולפן וידאו' : 'Video Studio', icon: '🎬' },
    { id: 'film' as const, label: he ? 'סטודיו סרטים' : 'Film Studio', icon: '🎥' },
  ];

  return (
    <div className="app">
      <aside className="sidebar">
        <div className="sidebar-logo">
          <div className="brand-lockup"><div className="brand-mark">N</div><div><span className="logo-text">NEXUS</span><span className="brand-caption">OPERATING ENVIRONMENT</span></div></div>
          <span className="logo-version">v0.1.0</span>
        </div>

        <div className="nav-caption">{preferences.language === 'he' ? 'סביבת עבודה' : 'WORKSPACE'}</div>
        <nav className="sidebar-nav">
          {nav.map((item) => (
            <button key={item.id} onClick={() => setPage(item.id)} className={`nav-item ${page === item.id ? 'active' : ''}`}>
              <span className="nav-icon" aria-hidden="true">{item.icon}</span>
              <span>{item.label}</span>
              {!!item.count && <span className="nav-count">{item.count}</span>}
            </button>
          ))}
        </nav>

        <div className="sidebar-bottom">
          <button onClick={() => setPage('integrations')} className={`nav-item ${page === 'integrations' ? 'active' : ''}`}>
            <span className="nav-icon" aria-hidden="true">⚿</span><span>{he ? 'חיבורים' : 'Integrations'}</span>
          </button>
          <button onClick={() => setPage('settings')} className={`nav-item ${page === 'settings' ? 'active' : ''}`}>
            <span className="nav-icon" aria-hidden="true">⚙</span><span>{t.settings}</span>
          </button>
          <div className={`server-indicator ${serverStatus.connected ? 'connected' : 'disconnected'}`}>
            <span className="indicator-dot" /><span>{serverStatus.connected ? `SERVER · v${serverStatus.version}` : t.serverOffline}</span>
          </div>
          <div className="account-strip">
            <div className="account-avatar">{(user?.displayName || user?.email || 'N').slice(0, 1).toUpperCase()}</div>
            <div className="account-copy"><strong>{user?.displayName || user?.email}</strong><span>{user?.role || 'user'}</span></div>
            <button className="signout-button" onClick={logout} title={t.signOut} aria-label={t.signOut}>↗</button>
          </div>
        </div>
      </aside>

      <main className="content">
        {page === 'home' && <Dashboard serverStatus={serverStatus} engineCount={engineCount} onlineEngineCount={onlineEngineCount} activeJobCount={activeJobCount} />}
        {page === 'engines' && <Engines />}
        {page === 'jobs' && <Jobs />}
        {page === 'channels' && <Channels />}
        {page === 'network' && <HomeInspector />}
        {page === 'stats' && <Stats />}
        {page === 'leonidas' && <LeonidasJobs />}
        {page === 'video' && <VideoStudio />}
        {page === 'film' && <FilmStudio />}
        {page === 'integrations' && <EngineIntegrations />}
        {page === 'settings' && <Settings />}
      </main>

      {/* Mobile bottom navigation */}
      <nav className="mobile-nav">
        <div className="mobile-nav-items">
          {nav.map((item) => (
            <button
              key={item.id}
              className={`mobile-nav-btn ${page === item.id ? 'active' : ''}`}
              onClick={() => setPage(item.id)}
            >
              <span className="mobile-nav-btn-icon">{item.icon}</span>
              <span>{item.label}</span>
              {!!item.count && <span className="mobile-nav-badge">{item.count}</span>}
            </button>
          ))}
          <button
            className={`mobile-nav-btn ${page === 'settings' ? 'active' : ''}`}
            onClick={() => setPage('settings')}
          >
            <span className="mobile-nav-btn-icon">⚙</span>
            <span>{t.settings}</span>
          </button>
        </div>
      </nav>
    </div>
  );
}
