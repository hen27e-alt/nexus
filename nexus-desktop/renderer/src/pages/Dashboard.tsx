import React, { useEffect, useState } from 'react';
import type { ServerStatus } from '@nexus/shared';
import { StatusBadge } from '../components/StatusBadge';
import { serverApi } from '../hooks/useServerApi';

interface Props {
  serverStatus: ServerStatus;
  engineCount: number;
  onlineEngineCount: number;
  activeJobCount: number;
}

export function Dashboard({ serverStatus, engineCount, onlineEngineCount, activeJobCount }: Props) {
  const [onlineWorkers, setOnlineWorkers] = useState(0);
  const [totalWorkers, setTotalWorkers] = useState(0);

  useEffect(() => {
    if (!serverStatus.connected) { setOnlineWorkers(0); setTotalWorkers(0); return; }
    serverApi.nodes.list().then((nodes) => {
      setTotalWorkers(nodes.length);
      setOnlineWorkers(nodes.filter((n) => n.status === 'online').length);
    }).catch(() => {});
  }, [serverStatus.connected]);

  useEffect(() => {
    const IS_ELECTRON = typeof window !== "undefined" && "nexusAPI" in window;
    if (!IS_ELECTRON) return;
    const unsub = (window as any).nexusAPI.events.onNodeResources(() => {
      serverApi.nodes.list().then((nodes) => {
        setTotalWorkers(nodes.length);
        setOnlineWorkers(nodes.filter((n) => n.status === 'online').length);
      }).catch(() => {});
    });
    return unsub;
  }, []);

  return (
    <div style={styles.wrapper}>
      <h1 style={styles.title}>NEXUS Platform</h1>
      <p style={styles.subtitle}>
        {serverStatus.connected
          ? `Server running · uptime ${formatUptime(serverStatus.uptime_sec ?? 0)}`
          : 'Connecting to NEXUS Server…'}
      </p>

      <div style={styles.statGrid}>
        <StatCard
          label="Server"
          value={serverStatus.connected ? 'Online' : 'Offline'}
          status={serverStatus.connected ? 'online' : 'offline'}
        />
        <StatCard
          label="Engines"
          value={`${onlineEngineCount} / ${engineCount}`}
          status={onlineEngineCount > 0 ? 'online' : engineCount > 0 ? 'offline' : 'unconfigured'}
        />
        <StatCard
          label="Active Jobs"
          value={String(activeJobCount)}
          status={activeJobCount > 0 ? 'active' : 'unconfigured'}
        />
        <StatCard
          label="Workers"
          value={totalWorkers > 0 ? `${onlineWorkers} / ${totalWorkers}` : '—'}
          status={onlineWorkers > 0 ? 'online' : totalWorkers > 0 ? 'offline' : 'unconfigured'}
        />
      </div>
    </div>
  );
}

function StatCard({ label, value, status }: { label: string; value: string; status: string }) {
  return (
    <div style={styles.card}>
      <div style={styles.cardValue}>{value}</div>
      <div style={styles.cardLabel}>{label}</div>
      <div style={{ marginTop: 6 }}>
        <StatusBadge status={status} />
      </div>
    </div>
  );
}

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  return `${Math.floor(sec / 3600)}h ${Math.floor((sec % 3600) / 60)}m`;
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { padding: '32px 40px' },
  title: { fontSize: 22, fontWeight: 700, color: '#f9fafb', marginBottom: 6 },
  subtitle: { fontSize: 13, color: '#6b7280', marginBottom: 32 },
  statGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 16 },
  card: {
    background: '#111827',
    border: '1px solid #1f2937',
    borderRadius: 10,
    padding: '20px 24px',
  },
  cardValue: { fontSize: 26, fontWeight: 700, color: '#f9fafb', marginBottom: 4 },
  cardLabel: { fontSize: 12, color: '#6b7280', textTransform: 'uppercase', letterSpacing: '0.08em' },
};
