import React, { useEffect, useState } from 'react';
import { serverApi, type EngineInfo } from '../hooks/useServerApi';
import { StatusBadge } from '../components/StatusBadge';
import { usePreferences } from '../preferences/Preferences';

export function Engines() {
  const { preferences } = usePreferences();
  const he = preferences.language === 'he';
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => { void loadEngines(); }, []);
  useEffect(() => {
    const unsub = window.nexusAPI.events.onEngineHealth(() => { void loadEngines(); });
    return unsub;
  }, []);

  async function loadEngines() {
    try {
      const data = await serverApi.engines.list();
      setEngines(data);
      setError(null);
    } catch (err) {
      setError(err instanceof Error ? err.message : (he ? 'לא ניתן לטעון את המנועים' : 'Failed to load engines'));
    } finally {
      setLoading(false);
    }
  }

  const online = engines.filter((engine) => engine.operationalStatus === 'online').length;
  const degraded = engines.filter((engine) => engine.operationalStatus === 'degraded').length;

  if (loading) return <div className="engines-loading"><span className="nexus-loader" />{he ? 'טוען את סביבת המנועים…' : 'Loading engine environment…'}</div>;
  if (error) return <div className="engines-error" role="alert">{error}<button className="engine-retry" onClick={() => { setLoading(true); void loadEngines(); }}>{he ? 'נסה שוב' : 'Retry'}</button></div>;

  return (
    <section className="engines-page" dir={he ? 'rtl' : 'ltr'}>
      <header className="engines-heading">
        <div>
          <div className="engines-eyebrow">{he ? 'תשתית חכמה · סביבת NEXUS' : 'INTELLIGENT INFRASTRUCTURE · NEXUS'}</div>
          <h1>{he ? 'מרכז המנועים' : 'Engine Command'}</h1>
          <p>{he ? 'כל מנועי המערכת, מצבם ויכולותיהם — במקום אחד.' : 'Every system engine, its health and capabilities in one place.'}</p>
        </div>
        <div className="engine-health-summary">
          <span className="health-orb" />
          <div><strong>{online} / {engines.length}</strong><small>{he ? 'מנועים זמינים' : 'ENGINES ONLINE'}</small></div>
        </div>
      </header>

      <div className="engine-metrics">
        <div className="engine-metric"><span>{he ? 'רשומים במערכת' : 'REGISTERED'}</span><strong>{engines.length.toString().padStart(2, '0')}</strong></div>
        <div className="engine-metric"><span>{he ? 'פעילים' : 'OPERATIONAL'}</span><strong className="metric-good">{online.toString().padStart(2, '0')}</strong></div>
        <div className="engine-metric"><span>{he ? 'דורשים תשומת לב' : 'NEEDS ATTENTION'}</span><strong className={degraded > 0 ? 'metric-warn' : ''}>{degraded.toString().padStart(2, '0')}</strong></div>
      </div>

      {engines.length === 0 ? (
        <div className="engines-empty"><div className="empty-orbit">N</div><h2>{he ? 'עדיין אין מנועים רשומים' : 'No engines registered yet'}</h2><p>{he ? 'כאשר מנוע יתחבר לשרת NEXUS, הוא יופיע כאן עם מצב החיבור והיכולות שלו.' : 'When an engine registers with NEXUS Server, it will appear here with its connection status and capabilities.'}</p></div>
      ) : (
        <div className="engine-grid">
          {engines.map((engine, index) => <EngineCard key={engine.id} engine={engine} index={index} he={he} />)}
        </div>
      )}
      <footer className="engines-footnote"><span className="live-pulse" />{he ? 'המצב מתעדכן אוטומטית מהשרת' : 'Health status updates automatically from the server'}</footer>
    </section>
  );
}

function EngineCard({ engine, index, he }: { engine: EngineInfo; index: number; he: boolean }) {
  const status = String(engine.operationalStatus).toLowerCase();
  const isOnline = status === 'online';
  const isDegraded = status === 'degraded';
  const latency = engine.healthLatencyMs != null ? `${engine.healthLatencyMs}ms` : '—';
  const lastCheck = engine.lastHealthCheck ? new Date(engine.lastHealthCheck).toLocaleTimeString(he ? 'he-IL' : 'en-US', { hour: '2-digit', minute: '2-digit' }) : (he ? 'טרם נבדק' : 'Never checked');
  const supported = engine.capabilities.filter((capability) => capability.supported);

  return (
    <article className={`engine-card ${isOnline ? 'is-online' : isDegraded ? 'is-degraded' : 'is-offline'}`} style={{ animationDelay: `${index * 70}ms` }}>
      <div className="engine-card-glow" />
      <div className="engine-card-top">
        <div className="engine-symbol" aria-hidden="true"><span>{engine.name.slice(0, 1).toUpperCase()}</span><i /></div>
        <div className={`engine-status ${isOnline ? 'status-online' : isDegraded ? 'status-degraded' : 'status-offline'}`}><i />{he ? (isOnline ? 'פעיל' : isDegraded ? 'פעילות חלקית' : 'לא מחובר') : (isOnline ? 'ONLINE' : isDegraded ? 'DEGRADED' : 'OFFLINE')}</div>
      </div>
      <div className="engine-card-title">
        <h2>{engine.name}</h2>
        <p>{engine.description}</p>
      </div>
      <div className="engine-capabilities">
        {supported.length ? supported.map((capability) => <span key={capability.id}>{capability.displayName}</span>) : <span className="capability-empty">{he ? 'יכולות טרם דווחו' : 'No capabilities reported'}</span>}
      </div>
      <div className="engine-card-divider" />
      <div className="engine-card-meta">
        <div><span>{he ? 'זמן תגובה' : 'LATENCY'}</span><strong>{latency}</strong></div>
        <div><span>{he ? 'בדיקה אחרונה' : 'LAST CHECK'}</span><strong>{lastCheck}</strong></div>
        <div><span>{he ? 'גרסה' : 'VERSION'}</span><strong>{engine.version || '—'}</strong></div>
      </div>
    </article>
  );
}
