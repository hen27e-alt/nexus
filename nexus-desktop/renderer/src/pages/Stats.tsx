import React, { useEffect, useState } from 'react';
import { serverApi } from '../hooks/useServerApi';
import { usePreferences } from '../preferences/Preferences';

interface StatsData {
  totals: { total: number; completed: number; failed: number; running: number };
  avgDurationMs: number | null;
  engines: Array<{ id: string; name: string; status: string }>;
  daily: Array<{ date: string; completed: number; failed: number }>;
  recent: Array<{ id: string; jobType: string; status: string; engineId: string; submittedAt: string }>;
}

export function Stats() {
  const { preferences } = usePreferences();
  const he = preferences.language === 'he';
  const [data, setData] = useState<StatsData | null>(null);
  const [loading, setLoading] = useState(true);
  const [backupMsg, setBackupMsg] = useState<string | null>(null);

  useEffect(() => {
    serverApi.stats.overview().then((d) => { setData(d); setLoading(false); }).catch(() => setLoading(false));
  }, []);

  const triggerBackup = async () => {
    try {
      await serverApi.stats.triggerBackup();
      setBackupMsg(he ? 'גיבוי הופעל בהצלחה' : 'Backup triggered');
      setTimeout(() => setBackupMsg(null), 3000);
    } catch { setBackupMsg(he ? 'שגיאה בגיבוי' : 'Backup error'); }
  };

  if (loading) return <div style={s.loading}>{he ? 'טוען נתונים…' : 'Loading…'}</div>;
  if (!data) return <div style={s.loading}>{he ? 'לא ניתן לטעון נתונים' : 'Could not load stats'}</div>;

  const maxDaily = Math.max(...data.daily.map((d) => d.completed + d.failed), 1);

  const statusColor = (s: string) => s === 'online' ? '#22c55e' : s === 'degraded' ? '#f59e0b' : '#6b7280';

  return (
    <div style={s.wrapper}>
      <header style={s.header}>
        <div>
          <div style={s.eyebrow}>NEXUS / ANALYTICS</div>
          <h1 style={s.title}>{he ? 'היסטוריה וסטטיסטיקות' : 'History & Statistics'}</h1>
        </div>
        <button style={s.backupBtn} onClick={triggerBackup}>
          {he ? '💾 גיבוי ידני' : '💾 Manual backup'}
        </button>
      </header>

      {backupMsg && <div style={s.toast}>{backupMsg}</div>}

      {/* Totals */}
      <div style={s.grid4}>
        {[
          { label: he ? 'סה״כ משימות' : 'Total jobs', value: data.totals.total, color: '#06b6d4' },
          { label: he ? 'הושלמו' : 'Completed', value: data.totals.completed, color: '#22c55e' },
          { label: he ? 'נכשלו' : 'Failed', value: data.totals.failed, color: '#ef4444' },
          { label: he ? 'זמן ממוצע' : 'Avg duration', value: data.avgDurationMs != null ? `${(data.avgDurationMs / 1000).toFixed(1)}s` : '—', color: '#f59e0b' },
        ].map((item) => (
          <div key={item.label} style={{ ...s.statCard, borderTopColor: item.color }}>
            <div style={{ fontSize: 28, fontWeight: 700, color: '#f9fafb', marginBottom: 4 }}>{item.value}</div>
            <div style={{ fontSize: 11, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.07em' }}>{item.label}</div>
          </div>
        ))}
      </div>

      {/* Chart + Engines side by side */}
      <div style={s.row2}>
        {/* Bar chart */}
        <div style={s.chartCard}>
          <div style={s.cardTitle}>{he ? 'פעילות 7 ימים אחרונים' : 'Activity — last 7 days'}</div>
          <div style={s.chartArea}>
            {data.daily.map((d) => {
              const total = d.completed + d.failed;
              const heightPct = total === 0 ? 2 : Math.max(4, Math.round((total / maxDaily) * 100));
              return (
                <div key={d.date} style={s.barCol}>
                  <div style={s.barWrap}>
                    {d.failed > 0 && <div style={{ ...s.bar, height: `${Math.round((d.failed / maxDaily) * 100)}%`, background: '#ef4444' }} />}
                    {d.completed > 0 && <div style={{ ...s.bar, height: `${Math.round((d.completed / maxDaily) * 100)}%`, background: '#22c55e' }} />}
                    {total === 0 && <div style={{ ...s.bar, height: '3px', background: '#1f2937' }} />}
                  </div>
                  <div style={s.barLabel}>{d.date.slice(5)}</div>
                </div>
              );
            })}
          </div>
          <div style={s.legend}>
            <span style={s.legendDot('#22c55e')} /><span style={s.legendText}>{he ? 'הושלמו' : 'Completed'}</span>
            <span style={{ ...s.legendDot('#ef4444'), marginInlineStart: 12 }} /><span style={s.legendText}>{he ? 'נכשלו' : 'Failed'}</span>
          </div>
        </div>

        {/* Engine status */}
        <div style={s.chartCard}>
          <div style={s.cardTitle}>{he ? 'סטטוס מנועים' : 'Engine status'}</div>
          <div style={{ display: 'flex', flexDirection: 'column', gap: 10, marginTop: 8 }}>
            {data.engines.map((e) => (
              <div key={e.id} style={s.engineRow}>
                <div style={{ ...s.engineDot, background: statusColor(e.status) }} />
                <span style={{ fontSize: 13, color: '#d1d5db', flex: 1 }}>{e.name}</span>
                <span style={{ fontSize: 11, color: statusColor(e.status) }}>{e.status}</span>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent jobs */}
      <div style={s.tableCard}>
        <div style={s.cardTitle}>{he ? 'משימות אחרונות' : 'Recent jobs'}</div>
        <table style={s.table}>
          <thead>
            <tr>
              {[he ? 'סוג' : 'Type', he ? 'מנוע' : 'Engine', he ? 'סטטוס' : 'Status', he ? 'נשלח' : 'Submitted'].map((h) => (
                <th key={h} style={s.th}>{h}</th>
              ))}
            </tr>
          </thead>
          <tbody>
            {data.recent.map((job) => (
              <tr key={job.id} style={s.tr}>
                <td style={s.td}>{job.jobType}</td>
                <td style={s.td}>{job.engineId}</td>
                <td style={s.td}>
                  <span style={{ color: job.status === 'completed' ? '#22c55e' : job.status === 'failed' ? '#ef4444' : '#f59e0b', fontSize: 12 }}>
                    {job.status}
                  </span>
                </td>
                <td style={{ ...s.td, color: '#6b7280' }}>{new Date(job.submittedAt).toLocaleString('he-IL', { dateStyle: 'short', timeStyle: 'short' })}</td>
              </tr>
            ))}
            {data.recent.length === 0 && (
              <tr><td colSpan={4} style={{ ...s.td, textAlign: 'center', color: '#4b5563' }}>{he ? 'אין משימות עדיין' : 'No jobs yet'}</td></tr>
            )}
          </tbody>
        </table>
      </div>
    </div>
  );
}

const s: Record<string, any> = {
  wrapper: { padding: '32px 40px', maxWidth: 1000 },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 },
  eyebrow: { fontSize: 11, fontWeight: 600, letterSpacing: '0.12em', color: '#4b5563', textTransform: 'uppercase', marginBottom: 4 },
  title: { fontSize: 24, fontWeight: 700, color: '#f9fafb' },
  backupBtn: { padding: '9px 16px', borderRadius: 8, border: '1px solid #1f2937', background: '#0d1117', color: '#9ca3af', fontSize: 12, cursor: 'pointer' },
  toast: { marginBottom: 16, padding: '10px 16px', background: '#052e16', border: '1px solid #166534', borderRadius: 8, color: '#86efac', fontSize: 12 },
  grid4: { display: 'grid', gridTemplateColumns: 'repeat(4,1fr)', gap: 14, marginBottom: 20 },
  statCard: { background: '#0d1117', border: '1px solid #1f2937', borderTop: '2px solid', borderRadius: 10, padding: '18px 20px' },
  row2: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 14, marginBottom: 20 },
  chartCard: { background: '#0d1117', border: '1px solid #1f2937', borderRadius: 10, padding: '20px 20px' },
  cardTitle: { fontSize: 11, fontWeight: 700, letterSpacing: '0.1em', color: '#4b5563', textTransform: 'uppercase', marginBottom: 16 },
  chartArea: { display: 'flex', gap: 8, alignItems: 'flex-end', height: 100, marginBottom: 10 },
  barCol: { flex: 1, display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 4 },
  barWrap: { flex: 1, width: '100%', display: 'flex', flexDirection: 'column', justifyContent: 'flex-end', gap: 2 },
  bar: { width: '100%', borderRadius: 3, minHeight: 3 },
  barLabel: { fontSize: 9, color: '#4b5563', whiteSpace: 'nowrap' },
  legend: { display: 'flex', alignItems: 'center', gap: 4, marginTop: 4 },
  legendDot: (c: string) => ({ width: 8, height: 8, borderRadius: '50%', background: c, display: 'inline-block', flexShrink: 0 }),
  legendText: { fontSize: 11, color: '#6b7280' },
  engineRow: { display: 'flex', alignItems: 'center', gap: 10, padding: '8px 10px', background: '#060a10', borderRadius: 7 },
  engineDot: { width: 8, height: 8, borderRadius: '50%', flexShrink: 0 },
  tableCard: { background: '#0d1117', border: '1px solid #1f2937', borderRadius: 10, padding: 20 },
  table: { width: '100%', borderCollapse: 'collapse' as const, marginTop: 8 },
  th: { textAlign: 'start' as const, fontSize: 10, fontWeight: 700, letterSpacing: '0.08em', color: '#4b5563', textTransform: 'uppercase', paddingBottom: 10, borderBottom: '1px solid #1f2937' },
  tr: { borderBottom: '1px solid #111827' },
  td: { padding: '10px 4px', fontSize: 12, color: '#d1d5db' },
  loading: { padding: 40, color: '#6b7280', fontSize: 14 },
};
