import React, { useEffect, useState } from 'react';
import { serverApi, type EngineInfo } from '../hooks/useServerApi';
import { StatusBadge } from '../components/StatusBadge';

export function Engines() {
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    loadEngines();
  }, []);

  // Refresh on engine.health events from WebSocket
  useEffect(() => {
    const IS_ELECTRON = typeof window !== "undefined" && "nexusAPI" in window;
    if (!IS_ELECTRON) return;
    const unsub = (window as any).nexusAPI.events.onEngineHealth(() => {
      loadEngines();
    });
    return unsub;
  }, []);

  async function loadEngines() {
    try {
      const data = await serverApi.engines.list();
      setEngines(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load engines');
    } finally {
      setLoading(false);
    }
  }

  if (loading) return <div style={styles.placeholder}>Loading engines…</div>;
  if (error) return <div style={{ ...styles.placeholder, color: '#fca5a5' }}>{error}</div>;

  return (
    <div style={styles.wrapper}>
      <h1 style={styles.title}>Engines</h1>
      <p style={styles.subtitle}>{engines.length} engine{engines.length !== 1 ? 's' : ''} registered</p>

      <div style={styles.list}>
        {engines.map((engine) => (
          <EngineRow key={engine.id} engine={engine} />
        ))}
      </div>
    </div>
  );
}

function EngineRow({ engine }: { engine: EngineInfo }) {
  const latency = engine.healthLatencyMs != null ? `${engine.healthLatencyMs}ms` : '—';
  const lastCheck = engine.lastHealthCheck
    ? new Date(engine.lastHealthCheck).toLocaleTimeString()
    : 'Never';

  return (
    <div style={styles.row}>
      <div style={styles.rowMain}>
        <div style={styles.engineName}>{engine.name}</div>
        <div style={styles.engineDesc}>{engine.description}</div>
        <div style={styles.capList}>
          {engine.capabilities.filter((c) => c.supported).map((c) => (
            <span key={c.id} style={styles.cap}>{c.displayName}</span>
          ))}
        </div>
      </div>

      <div style={styles.rowMeta}>
        <StatusBadge status={engine.operationalStatus} />
        <div style={styles.metaRow}>
          <span style={styles.metaLabel}>Latency</span>
          <span style={styles.metaValue}>{latency}</span>
        </div>
        <div style={styles.metaRow}>
          <span style={styles.metaLabel}>Last check</span>
          <span style={styles.metaValue}>{lastCheck}</span>
        </div>
        <div style={styles.metaRow}>
          <span style={styles.metaLabel}>Version</span>
          <span style={styles.metaValue}>{engine.version || '—'}</span>
        </div>
      </div>
    </div>
  );
}

const styles: Record<string, React.CSSProperties> = {
  wrapper: { padding: '32px 40px' },
  title: { fontSize: 22, fontWeight: 700, color: '#f9fafb', marginBottom: 6 },
  subtitle: { fontSize: 13, color: '#6b7280', marginBottom: 28 },
  list: { display: 'flex', flexDirection: 'column', gap: 12 },
  placeholder: { padding: '32px 40px', color: '#6b7280', fontSize: 14 },
  row: {
    background: '#111827',
    border: '1px solid #1f2937',
    borderRadius: 10,
    padding: '20px 24px',
    display: 'flex',
    justifyContent: 'space-between',
    alignItems: 'flex-start',
    gap: 20,
  },
  rowMain: { flex: 1, minWidth: 0 },
  rowMeta: { display: 'flex', flexDirection: 'column', gap: 8, alignItems: 'flex-end', flexShrink: 0 },
  engineName: { fontSize: 15, fontWeight: 600, color: '#f9fafb', marginBottom: 4 },
  engineDesc: { fontSize: 12, color: '#6b7280', marginBottom: 10 },
  capList: { display: 'flex', flexWrap: 'wrap', gap: 6 },
  cap: {
    background: '#1f2937',
    color: '#9ca3af',
    fontSize: 11,
    padding: '2px 8px',
    borderRadius: 4,
    border: '1px solid #374151',
  },
  metaRow: { display: 'flex', gap: 8, alignItems: 'center' },
  metaLabel: { fontSize: 11, color: '#4b5563' },
  metaValue: { fontSize: 11, color: '#9ca3af' },
};
