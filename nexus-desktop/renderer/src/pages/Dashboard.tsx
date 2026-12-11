import React, { useEffect, useState } from 'react';
import type { ServerStatus } from '@nexus/shared';
import { StatusBadge } from '../components/StatusBadge';
import { serverApi } from '../hooks/useServerApi';

const hasIPC = typeof window !== 'undefined' && 'nexusAPI' in window;

interface Props {
  serverStatus: ServerStatus;
  engineCount: number;
  onlineEngineCount: number;
  activeJobCount: number;
}

export function Dashboard({ serverStatus, engineCount, onlineEngineCount, activeJobCount }: Props) {
  const [onlineWorkers, setOnlineWorkers] = useState(0);
  const [totalWorkers, setTotalWorkers] = useState(0);
  const [recentJobs, setRecentJobs] = useState<{ status: string }[]>([]);

  useEffect(() => {
    if (!serverStatus.connected) { setOnlineWorkers(0); setTotalWorkers(0); return; }
    serverApi.nodes.list().then((nodes) => {
      setTotalWorkers(nodes.length);
      setOnlineWorkers(nodes.filter((n) => n.status === 'online').length);
    }).catch(() => {});
    serverApi.jobs.list({ limit: 20 }).then((jobs) => setRecentJobs(jobs)).catch(() => {});
  }, [serverStatus.connected]);

  useEffect(() => {
    if (!hasIPC) return;
    const unsub = window.nexusAPI.events.onNodeResources(() => {
      serverApi.nodes.list().then((nodes) => {
        setTotalWorkers(nodes.length);
        setOnlineWorkers(nodes.filter((n) => n.status === 'online').length);
      }).catch(() => {});
    });
    return unsub;
  }, []);

  const completedJobs = recentJobs.filter((j) => j.status === 'completed').length;
  const failedJobs = recentJobs.filter((j) => j.status === 'failed').length;

  return (
    <div style={s.wrapper}>
      <div style={s.hero}>
        <div style={s.heroLeft}>
          <div style={s.eyebrow}>NEXUS / DASHBOARD</div>
          <h1 style={s.title}>סביבת עבודה</h1>
          <p style={s.subtitle}>
            {serverStatus.connected
              ? `שרת פעיל · ${formatUptime(serverStatus.uptime_sec ?? 0)}`
              : 'מתחבר לשרת NEXUS…'}
          </p>
        </div>
        <div style={s.heroRight}>
          <div style={{ ...s.serverPill, background: serverStatus.connected ? '#052e16' : '#1f1315', borderColor: serverStatus.connected ? '#166534' : '#3f1414' }}>
            <span style={{ width: 8, height: 8, borderRadius: '50%', background: serverStatus.connected ? '#22c55e' : '#ef4444', boxShadow: serverStatus.connected ? '0 0 8px #22c55e88' : undefined }} />
            <span style={{ fontSize: 12, color: serverStatus.connected ? '#86efac' : '#fca5a5' }}>
              {serverStatus.connected ? `v${serverStatus.version ?? '—'}` : 'לא מחובר'}
            </span>
          </div>
        </div>
      </div>

      <div style={s.grid}>
        <StatCard
          label="מנועי AI"
          value={`${onlineEngineCount} / ${engineCount}`}
          sub={`${onlineEngineCount} פעילים`}
          status={onlineEngineCount > 0 ? 'online' : engineCount > 0 ? 'offline' : 'unconfigured'}
          accent="#06b6d4"
        />
        <StatCard
          label="משימות פעילות"
          value={String(activeJobCount)}
          sub={activeJobCount > 0 ? 'רצות כעת' : 'אין משימות'}
          status={activeJobCount > 0 ? 'active' : 'unconfigured'}
          accent="#8b5cf6"
        />
        <StatCard
          label="עובדים"
          value={totalWorkers > 0 ? `${onlineWorkers} / ${totalWorkers}` : '—'}
          sub={onlineWorkers > 0 ? `${onlineWorkers} מחוברים` : 'אין עובדים'}
          status={onlineWorkers > 0 ? 'online' : totalWorkers > 0 ? 'offline' : 'unconfigured'}
          accent="#f59e0b"
        />
        <StatCard
          label="מטלות אחרונות"
          value={String(recentJobs.length)}
          sub={completedJobs > 0 ? `${completedJobs} הושלמו${failedJobs > 0 ? ` · ${failedJobs} נכשלו` : ''}` : 'ריק'}
          status={failedJobs > 0 ? 'degraded' : recentJobs.length > 0 ? 'online' : 'unconfigured'}
          accent="#22c55e"
        />
      </div>

      {!serverStatus.connected && (
        <div style={s.offlineBanner}>
          <span style={{ fontSize: 16 }}>⚠</span>
          <span>השרת לא מגיב. ודא ש-NEXUS Server רץ על פורט 7700.</span>
        </div>
      )}
    </div>
  );
}

function StatCard({ label, value, sub, status, accent }: {
  label: string; value: string; sub: string; status: string; accent: string;
}) {
  return (
    <div style={{ ...s.card, borderTopColor: accent }}>
      <div style={s.cardTop}>
        <span style={{ fontSize: 11, fontWeight: 600, letterSpacing: '0.08em', color: '#4b5563', textTransform: 'uppercase' }}>{label}</span>
        <StatusBadge status={status} />
      </div>
      <div style={s.cardValue}>{value}</div>
      <div style={s.cardSub}>{sub}</div>
    </div>
  );
}

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec} שניות`;
  if (sec < 3600) return `${Math.floor(sec / 60)} דקות`;
  return `${Math.floor(sec / 3600)}ש' ${Math.floor((sec % 3600) / 60)}ד'`;
}

const s: Record<string, React.CSSProperties> = {
  wrapper: { padding: '32px 40px', maxWidth: 1000 },
  hero: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 32 },
  heroLeft: {},
  heroRight: { paddingTop: 4 },
  eyebrow: { fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: '#4b5563', textTransform: 'uppercase', marginBottom: 4 },
  title: { fontSize: 26, fontWeight: 700, color: '#f9fafb', marginBottom: 6 },
  subtitle: { fontSize: 13, color: '#6b7280' },
  serverPill: {
    display: 'inline-flex', alignItems: 'center', gap: 8,
    padding: '6px 14px', borderRadius: 100, border: '1px solid',
  },
  grid: { display: 'grid', gridTemplateColumns: 'repeat(4, 1fr)', gap: 14 },
  card: {
    background: '#0d1117', border: '1px solid #1f2937',
    borderTop: '2px solid #374151', borderRadius: 10, padding: '20px 20px',
  },
  cardTop: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 },
  cardValue: { fontSize: 32, fontWeight: 700, color: '#f9fafb', marginBottom: 4, letterSpacing: '-0.02em' },
  cardSub: { fontSize: 12, color: '#4b5563' },
  offlineBanner: {
    marginTop: 24, background: '#1a0a0a', border: '1px solid #3f1414',
    borderRadius: 8, padding: '14px 18px', display: 'flex', gap: 10,
    color: '#fca5a5', fontSize: 13, alignItems: 'center',
  },
};
