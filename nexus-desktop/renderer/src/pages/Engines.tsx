import React, { useEffect, useRef, useState } from 'react';
import { serverApi, type EngineInfo } from '../hooks/useServerApi';
import { StatusBadge } from '../components/StatusBadge';

const hasIPC = typeof window !== 'undefined' && 'nexusAPI' in window;

const STATUS_COLOR: Record<string, string> = {
  online: '#22c55e',
  degraded: '#f59e0b',
  offline: '#ef4444',
  unconfigured: '#374151',
  planned: '#374151',
};

const ENGINE_ICONS: Record<string, string> = {
  leonidas: '◈',
  zoula: '◉',
  'home-inspector': '⌘',
  'nexus-node': '◎',
  alpha: '◇',
};

export function Engines() {
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [lastUpdated, setLastUpdated] = useState<Date | null>(null);
  const intervalRef = useRef<ReturnType<typeof setInterval> | null>(null);

  useEffect(() => {
    loadEngines();

    if (hasIPC) {
      const unsub = window.nexusAPI.events.onEngineHealth(() => loadEngines());
      return unsub;
    } else {
      // Browser mode: poll every 20 seconds
      intervalRef.current = setInterval(loadEngines, 20_000);
      return () => { if (intervalRef.current) clearInterval(intervalRef.current); };
    }
  }, []);

  async function loadEngines() {
    try {
      const data = await serverApi.engines.list();
      setEngines(data);
      setLastUpdated(new Date());
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load engines');
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div style={s.placeholder}>טוען מנועים…</div>;
  if (error) return <div style={{ ...s.placeholder, color: '#fca5a5' }}>{error}</div>;

  const online = engines.filter((e) => e.operationalStatus === 'online').length;
  const degraded = engines.filter((e) => e.operationalStatus === 'degraded').length;
  const offline = engines.filter((e) => e.operationalStatus === 'offline').length;

  return (
    <div style={s.wrapper}>
      <div style={s.header}>
        <div>
          <div style={s.eyebrow}>NEXUS / ENGINES</div>
          <h1 style={s.title}>מנועים</h1>
          <p style={s.subtitle}>
            {online > 0 && <span style={{ color: '#22c55e' }}>{online} מחובר</span>}
            {degraded > 0 && <span style={{ color: '#f59e0b' }}> · {degraded} מוגבל</span>}
            {offline > 0 && <span style={{ color: '#ef4444' }}> · {offline} מנותק</span>}
            {online === 0 && degraded === 0 && offline === 0 && (
              <span style={{ color: '#6b7280' }}>{engines.length} רשומים</span>
            )}
          </p>
        </div>
        <div style={s.headerRight}>
          {lastUpdated && (
            <span style={s.updated}>
              עודכן {lastUpdated.toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })}
            </span>
          )}
          <button style={s.refreshBtn} onClick={loadEngines}>↻ רענן</button>
        </div>
      </div>

      <div style={s.list}>
        {engines.map((engine) => (
          <EngineCard key={engine.id} engine={engine} />
        ))}
      </div>
    </div>
  );
}

function EngineCard({ engine }: { engine: EngineInfo }) {
  const latency = engine.healthLatencyMs != null ? `${engine.healthLatencyMs}ms` : '—';
  const lastCheck = engine.lastHealthCheck
    ? new Date(engine.lastHealthCheck).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit', second: '2-digit' })
    : 'אף פעם';

  const accentColor = STATUS_COLOR[engine.operationalStatus] ?? '#374151';
  const icon = ENGINE_ICONS[engine.id] ?? '◫';
  const caps = engine.capabilities.filter((c) => c.supported);

  return (
    <div style={{ ...s.card, borderLeftColor: accentColor }}>
      <div style={s.cardLeft}>
        <div style={{ ...s.iconBox, color: accentColor, borderColor: `${accentColor}30`, background: `${accentColor}0d` }}>
          {icon}
        </div>
      </div>
      <div style={s.cardMain}>
        <div style={s.cardTop}>
          <div style={s.engineName}>{engine.name}</div>
          <div style={s.engineVersion}>v{engine.version || '0.0.0'}</div>
        </div>
        <div style={s.engineDesc}>{engine.description}</div>
        {caps.length > 0 && (
          <div style={s.capList}>
            {caps.map((c) => (
              <span key={c.id} style={s.cap}>{c.displayName}</span>
            ))}
          </div>
        )}
      </div>
      <div style={s.cardRight}>
        <StatusBadge status={engine.operationalStatus} />
        <div style={s.metaBlock}>
          <div style={s.metaItem}>
            <span style={s.metaLabel}>השהיה</span>
            <span style={{ ...s.metaValue, color: engine.healthLatencyMs != null && engine.healthLatencyMs > 2000 ? '#f59e0b' : '#9ca3af' }}>{latency}</span>
          </div>
          <div style={s.metaItem}>
            <span style={s.metaLabel}>בדיקה אחרונה</span>
            <span style={s.metaValue}>{lastCheck}</span>
          </div>
        </div>
      </div>
    </div>
  );
}

const s: Record<string, React.CSSProperties> = {
  wrapper: { padding: '32px 40px', maxWidth: 1000 },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 },
  headerRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 8 },
  eyebrow: { fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: '#4b5563', textTransform: 'uppercase', marginBottom: 4 },
  title: { fontSize: 22, fontWeight: 700, color: '#f9fafb', marginBottom: 4 },
  subtitle: { fontSize: 13, color: '#6b7280' },
  updated: { fontSize: 11, color: '#374151' },
  refreshBtn: {
    background: 'transparent', border: '1px solid #1f2937', color: '#6b7280',
    padding: '6px 12px', borderRadius: 6, cursor: 'pointer', fontSize: 12,
  },
  list: { display: 'flex', flexDirection: 'column', gap: 10 },
  placeholder: { padding: '32px 40px', color: '#6b7280', fontSize: 14 },
  card: {
    background: '#0d1117',
    border: '1px solid #1f2937',
    borderLeft: '3px solid #374151',
    borderRadius: 10,
    padding: '18px 20px',
    display: 'flex',
    gap: 16,
    alignItems: 'flex-start',
    transition: 'border-color 0.2s',
  },
  cardLeft: { flexShrink: 0 },
  iconBox: {
    width: 40, height: 40, borderRadius: 8,
    display: 'flex', alignItems: 'center', justifyContent: 'center',
    fontSize: 18, border: '1px solid',
  },
  cardMain: { flex: 1, minWidth: 0 },
  cardTop: { display: 'flex', alignItems: 'baseline', gap: 10, marginBottom: 4 },
  cardRight: { display: 'flex', flexDirection: 'column', gap: 10, alignItems: 'flex-end', flexShrink: 0 },
  engineName: { fontSize: 15, fontWeight: 600, color: '#f9fafb' },
  engineVersion: { fontSize: 11, color: '#374151', background: '#1f2937', padding: '1px 6px', borderRadius: 4 },
  engineDesc: { fontSize: 12, color: '#6b7280', lineHeight: 1.5, marginBottom: 10 },
  capList: { display: 'flex', flexWrap: 'wrap', gap: 5 },
  cap: {
    background: '#111827', color: '#6b7280', fontSize: 11,
    padding: '2px 7px', borderRadius: 4, border: '1px solid #1f2937',
  },
  metaBlock: { display: 'flex', flexDirection: 'column', gap: 4 },
  metaItem: { display: 'flex', gap: 8, alignItems: 'center', justifyContent: 'flex-end' },
  metaLabel: { fontSize: 11, color: '#374151' },
  metaValue: { fontSize: 11, color: '#9ca3af' },
};
