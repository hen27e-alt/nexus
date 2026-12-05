import React, { useEffect, useState } from 'react';
import type { ServerStatus } from '@nexus/shared';

export default function App() {
  const [serverStatus, setServerStatus] = useState<ServerStatus>({
    connected: false,
    version: null,
    uptime_sec: null,
  });

  useEffect(() => {
    // Get initial status
    window.nexusAPI.server.getStatus().then(setServerStatus);

    // Listen for status updates from main process
    const unsub = window.nexusAPI.events.onServerStatus(setServerStatus);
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
          <a href="#" className="nav-item active">
            <span className="nav-icon">◉</span>
            <span>Home</span>
          </a>
          <a href="#" className="nav-item">
            <span className="nav-icon">⚙</span>
            <span>Engines</span>
          </a>
          <a href="#" className="nav-item">
            <span className="nav-icon">▶</span>
            <span>Jobs</span>
          </a>
          <a href="#" className="nav-item">
            <span className="nav-icon">⚑</span>
            <span>Settings</span>
          </a>
        </nav>

        <div className="sidebar-footer">
          <div className={`server-indicator ${serverStatus.connected ? 'connected' : 'disconnected'}`}>
            <span className="indicator-dot" />
            <span>{serverStatus.connected ? `Server v${serverStatus.version}` : 'Server offline'}</span>
          </div>
        </div>
      </aside>

      <main className="content">
        <div className="dashboard">
          <h1 className="dashboard-title">NEXUS Platform</h1>
          <p className="dashboard-subtitle">
            {serverStatus.connected
              ? `Server running · uptime ${formatUptime(serverStatus.uptime_sec ?? 0)}`
              : 'Connecting to NEXUS Server…'}
          </p>

          <div className="stat-grid">
            <StatCard label="Server" value={serverStatus.connected ? 'Online' : 'Offline'} ok={serverStatus.connected} />
            <StatCard label="Engines" value="—" ok={null} />
            <StatCard label="Active Jobs" value="0" ok={null} />
            <StatCard label="Workers" value="—" ok={null} />
          </div>

          <div className="placeholder-notice">
            Phase 1 — Bootstrap complete.<br />
            Authentication, engine registry, and job management coming in Phase 2–4.
          </div>
        </div>
      </main>
    </div>
  );
}

function StatCard({ label, value, ok }: { label: string; value: string; ok: boolean | null }) {
  return (
    <div className={`stat-card ${ok === true ? 'ok' : ok === false ? 'error' : ''}`}>
      <div className="stat-value">{value}</div>
      <div className="stat-label">{label}</div>
    </div>
  );
}

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}
