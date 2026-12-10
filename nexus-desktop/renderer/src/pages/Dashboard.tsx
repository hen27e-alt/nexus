import React, { useEffect, useState } from 'react';
import type { ServerStatus } from '@nexus/shared';
import { StatusBadge } from '../components/StatusBadge';
import { serverApi } from '../hooks/useServerApi';
import { usePreferences } from '../preferences/Preferences';

interface Props {
  serverStatus: ServerStatus;
  engineCount: number;
  onlineEngineCount: number;
  activeJobCount: number;
}

export function Dashboard({ serverStatus, engineCount, onlineEngineCount, activeJobCount }: Props) {
  const { preferences } = usePreferences();
  const he = preferences.language === 'he';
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
    const unsub = window.nexusAPI.events.onNodeResources(() => {
      serverApi.nodes.list().then((nodes) => {
        setTotalWorkers(nodes.length);
        setOnlineWorkers(nodes.filter((n) => n.status === 'online').length);
      }).catch(() => {});
    });
    return unsub;
  }, []);

  const direction: React.CSSProperties = { direction: he ? 'rtl' : 'ltr', textAlign: he ? 'right' : 'left' };
  const serverLabel = serverStatus.connected ? (he ? 'מחובר ופועל' : 'Online') : (he ? 'לא מחובר' : 'Offline');

  return (
    <div style={{ ...styles.wrapper, ...direction }}>
      <div style={styles.hero}>
        <div>
          <div style={styles.eyebrow}>{he ? 'מרכז השליטה שלך' : 'YOUR CONTROL CENTER'}</div>
          <h1 style={styles.title}>{he ? 'ברוך הבא ל־NEXUS' : 'Welcome to NEXUS'}</h1>
          <p style={styles.subtitle}>
            {serverStatus.connected
              ? (he ? `השרת פעיל · זמן פעילות ${formatUptime(serverStatus.uptime_sec ?? 0)}` : `Server running · uptime ${formatUptime(serverStatus.uptime_sec ?? 0)}`)
              : (he ? 'ממתין לחיבור לשרת NEXUS' : 'Waiting for NEXUS Server connection')}
          </p>
        </div>
        <div style={styles.heroStatus}>
          <span style={{ ...styles.statusDot, background: serverStatus.connected ? '#34d399' : '#f59e0b' }} />
          <span>{he ? `שרת ${serverLabel}` : `Server ${serverLabel}`}</span>
        </div>
      </div>

      <div style={styles.sectionHeading}>
        <h2 style={styles.sectionTitle}>{he ? 'תמונת מצב' : 'LIVE OVERVIEW'}</h2>
        <span style={styles.sectionHint}>{he ? 'נתונים מהמערכת המחוברת' : 'Live data from your connected system'}</span>
      </div>

      <div style={styles.statGrid}>
        <StatCard label={he ? 'שרת מרכזי' : 'SERVER'} value={serverLabel} status={serverStatus.connected ? 'online' : 'offline'} />
        <StatCard label={he ? 'מנועים פעילים' : 'ACTIVE ENGINES'} value={`${onlineEngineCount} / ${engineCount}`} status={onlineEngineCount > 0 ? 'online' : engineCount > 0 ? 'offline' : 'unconfigured'} />
        <StatCard label={he ? 'משימות פעילות' : 'ACTIVE JOBS'} value={String(activeJobCount)} status={activeJobCount > 0 ? 'active' : 'unconfigured'} />
        <StatCard label={he ? 'מחשבי ביצוע' : 'COMPUTE NODES'} value={totalWorkers > 0 ? `${onlineWorkers} / ${totalWorkers}` : '—'} status={onlineWorkers > 0 ? 'online' : totalWorkers > 0 ? 'offline' : 'unconfigured'} />
      </div>

      <div style={styles.note}>
        <div style={styles.noteIcon}>✦</div>
        <div>
          <strong>{he ? 'NEXUS — סביבת העבודה שלך' : 'NEXUS — YOUR OPERATING ENVIRONMENT'}</strong>
          <p>{he
            ? 'מכאן מנהלים את המנועים, המשימות, ערוצי התוכן והרשת הביתית. המדדים למעלה מתעדכנים מתוך השרת ומצב הרכיבים המחוברים.'
            : 'Manage engines, jobs, content channels and your home network from one place. The metrics above reflect the connected server and registered components.'}</p>
        </div>
      </div>
    </div>
  );
}

function StatCard({ label, value, status }: { label: string; value: string; status: string }) {
  return (
    <div style={styles.card}>
      <div style={styles.cardValue}>{value}</div>
      <div style={styles.cardLabel}>{label}</div>
      <div style={{ marginTop: 10 }}><StatusBadge status={status} /></div>
    </div>
  );
}

function formatUptime(sec: number): string {
  if (sec < 60) return `${sec}s`;
  if (sec < 3600) return `${Math.floor(sec / 60)}m`;
  const hours = Math.floor(sec / 3600);
  const minutes = Math.floor((sec % 3600) / 60);
  return `${hours}h ${minutes}m`;
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { padding: '36px 40px', color: '#f9fafb' },
  hero: { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 24, marginBottom: 42, padding: '28px 30px', borderRadius: 16, border: '1px solid #263445', background: 'linear-gradient(120deg, #111c2b 0%, #10151f 65%, #101827 100%)' },
  eyebrow: { color: '#67d9e8', fontSize: 10, fontWeight: 800, letterSpacing: '0.16em', marginBottom: 12 },
  title: { fontSize: 30, fontWeight: 750, letterSpacing: '-0.04em', margin: '0 0 8px', color: '#f9fafb' },
  subtitle: { fontSize: 13, color: '#9ca3af', margin: 0 },
  heroStatus: { display: 'flex', alignItems: 'center', gap: 10, padding: '10px 14px', borderRadius: 999, border: '1px solid #334155', background: '#0b1220', color: '#d1d5db', fontSize: 12, whiteSpace: 'nowrap' },
  statusDot: { width: 8, height: 8, borderRadius: 99, display: 'inline-block', boxShadow: '0 0 12px currentColor' },
  sectionHeading: { display: 'flex', alignItems: 'baseline', justifyContent: 'space-between', gap: 16, marginBottom: 16 },
  sectionTitle: { fontSize: 12, fontWeight: 800, letterSpacing: '0.12em', color: '#d1d5db', margin: 0 },
  sectionHint: { fontSize: 11, color: '#6b7280' },
  statGrid: { display: 'grid', gridTemplateColumns: 'repeat(4, minmax(0, 1fr))', gap: 16 },
  card: { background: 'linear-gradient(160deg, #151e2b, #101722)', border: '1px solid #273447', borderRadius: 14, padding: '22px 22px', minHeight: 118, boxShadow: '0 10px 30px rgba(0,0,0,.12)' },
  cardValue: { fontSize: 25, fontWeight: 750, color: '#f9fafb', marginBottom: 9, letterSpacing: '-0.03em' },
  cardLabel: { fontSize: 10, color: '#94a3b8', fontWeight: 750, letterSpacing: '0.1em' },
  note: { display: 'flex', alignItems: 'flex-start', gap: 14, marginTop: 26, padding: '20px 22px', borderRadius: 14, border: '1px solid #243244', background: '#0e1622', color: '#d1d5db' },
  noteIcon: { color: '#67d9e8', fontSize: 20, lineHeight: 1 },
};
