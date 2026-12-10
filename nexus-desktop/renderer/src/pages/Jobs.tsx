import React, { useEffect, useState, useCallback } from 'react';
import { serverApi, type JobInfo, type EngineInfo } from '../hooks/useServerApi';
import { StatusBadge } from '../components/StatusBadge';
import type { NexusEvent } from '@nexus/shared';

const JOB_STATUS_COLOR: Record<string, string> = {
  pending: '#f59e0b',
  running: '#06b6d4',
  completed: '#22c55e',
  failed: '#ef4444',
  cancelled: '#6b7280',
};

export function Jobs() {
  const [jobs, setJobs] = useState<JobInfo[]>([]);
  const [engines, setEngines] = useState<EngineInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSubmit, setShowSubmit] = useState(false);

  const reload = useCallback(async () => {
    try {
      const [jobList, engineList] = await Promise.all([
        serverApi.jobs.list({ limit: 100 }),
        serverApi.engines.list(),
      ]);
      setJobs(jobList);
      setEngines(engineList);
    } catch {
      // silent
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  // Live updates via WebSocket
  useEffect(() => {
    const IS_ELECTRON = typeof window !== "undefined" && "nexusAPI" in window;
    if (!IS_ELECTRON) return;
    const unsub = (window as any).nexusAPI.events.onJobUpdate((event: NexusEvent) => {
      if (event.type === 'job.created') {
        reload();
      } else if (
        event.type === 'job.started' ||
        event.type === 'job.progress' ||
        event.type === 'job.completed' ||
        event.type === 'job.failed'
      ) {
        const payload = event.payload as { jobId: string; progress?: number };
        setJobs((prev) =>
          prev.map((j) => {
            if (j.id !== payload.jobId) return j;
            if (event.type === 'job.started') return { ...j, status: 'running' as const };
            if (event.type === 'job.progress') return { ...j, progress: payload.progress ?? j.progress };
            if (event.type === 'job.completed') return { ...j, status: 'completed' as const, progress: 100 };
            if (event.type === 'job.failed') return { ...j, status: 'failed' as const };
            return j;
          })
        );
      }
    });
    return unsub;
  }, [reload]);

  const activeEngines = engines.filter((e) => e.operationalStatus === 'online');
  const activeJobs = jobs.filter((j) => j.status === 'pending' || j.status === 'running');
  const doneJobs = jobs.filter((j) => j.status === 'completed' || j.status === 'failed' || j.status === 'cancelled');

  if (loading) return <div style={s.placeholder}>Loading jobs…</div>;

  return (
    <div style={s.wrapper}>
      <div style={s.header}>
        <div>
          <h1 style={s.title}>Jobs</h1>
          <p style={s.subtitle}>
            {activeJobs.length} active · {doneJobs.length} completed
          </p>
        </div>
        <button
          style={{ ...s.btn, opacity: activeEngines.length === 0 ? 0.4 : 1 }}
          disabled={activeEngines.length === 0}
          onClick={() => setShowSubmit(true)}
        >
          + Submit Job
        </button>
      </div>

      {showSubmit && (
        <SubmitJobPanel
          engines={activeEngines}
          onClose={() => setShowSubmit(false)}
          onSubmitted={() => { setShowSubmit(false); reload(); }}
        />
      )}

      {activeJobs.length > 0 && (
        <>
          <SectionLabel>Active</SectionLabel>
          {activeJobs.map((j) => <JobRow key={j.id} job={j} engines={engines} onCancel={reload} />)}
        </>
      )}

      {doneJobs.length > 0 && (
        <>
          <SectionLabel>History</SectionLabel>
          {doneJobs.map((j) => <JobRow key={j.id} job={j} engines={engines} onCancel={reload} />)}
        </>
      )}

      {jobs.length === 0 && (
        <div style={s.empty}>
          No jobs yet.{activeEngines.length > 0 ? ' Click "Submit Job" to test an engine.' : ' No engines are online.'}
        </div>
      )}
    </div>
  );
}

function JobRow({ job, engines, onCancel }: { job: JobInfo; engines: EngineInfo[]; onCancel: () => void }) {
  const engine = engines.find((e) => e.id === job.engineId);
  const isActive = job.status === 'pending' || job.status === 'running';
  const color = JOB_STATUS_COLOR[job.status] ?? '#6b7280';

  async function handleCancel() {
    try {
      await serverApi.jobs.cancel(job.id);
      onCancel();
    } catch { /* ignore */ }
  }

  return (
    <div style={s.row}>
      <div style={{ ...s.statusDot, background: color }} />
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={s.rowTop}>
          <span style={s.jobType}>{job.jobType}</span>
          <span style={s.engine}>{engine?.name ?? job.engineId}</span>
          <span style={s.ts}>{relativeTime(job.submittedAt)}</span>
        </div>
        {job.status === 'running' && job.progress != null && (
          <div style={s.progressBar}>
            <div style={{ ...s.progressFill, width: `${job.progress}%` }} />
          </div>
        )}
        {job.progressMessage && <div style={s.progressMsg}>{job.progressMessage}</div>}
        {job.errorMessage && <div style={s.errorMsg}>{job.errorCode}: {job.errorMessage}</div>}
        {job.resultRef && <div style={s.resultRef}>Result: {job.resultRef}</div>}
      </div>
      <div style={s.rowRight}>
        <span style={{ ...s.statusTag, color, borderColor: `${color}44` }}>{job.status}</span>
        {isActive && (
          <button style={s.cancelBtn} onClick={handleCancel}>Cancel</button>
        )}
      </div>
    </div>
  );
}

function SubmitJobPanel({ engines, onClose, onSubmitted }: {
  engines: EngineInfo[];
  onClose: () => void;
  onSubmitted: () => void;
}) {
  const [engineId, setEngineId] = useState(engines[0]?.id ?? '');
  const [jobType, setJobType] = useState('');
  const [payloadText, setPayloadText] = useState('{}');
  const [submitting, setSubmitting] = useState(false);
  const [error, setError] = useState('');

  async function handleSubmit(e: React.FormEvent) {
    e.preventDefault();
    setError('');

    let payload: Record<string, unknown>;
    try {
      payload = JSON.parse(payloadText) as Record<string, unknown>;
    } catch {
      setError('Payload must be valid JSON');
      return;
    }

    setSubmitting(true);
    try {
      await serverApi.jobs.submit({ engineId, jobType, payload });
      onSubmitted();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Submit failed');
    } finally {
      setSubmitting(false);
    }
  }

  return (
    <div style={s.panel}>
      <div style={s.panelHeader}>
        <span style={s.panelTitle}>Submit Job</span>
        <button style={s.closeBtn} onClick={onClose}>✕</button>
      </div>
      <form onSubmit={handleSubmit} style={s.form}>
        <label style={s.label}>Engine</label>
        <select style={s.select} value={engineId} onChange={(e) => setEngineId(e.target.value)} required>
          {engines.map((e) => (
            <option key={e.id} value={e.id}>{e.name}</option>
          ))}
        </select>

        <label style={s.label}>Job Type</label>
        <input style={s.input} value={jobType} onChange={(e) => setJobType(e.target.value)}
          placeholder="e.g. chat, content_generation, data_sync" required />

        <label style={s.label}>Payload (JSON)</label>
        <textarea style={s.textarea} value={payloadText}
          onChange={(e) => setPayloadText(e.target.value)} rows={5} />

        {error && <div style={s.errorMsg}>{error}</div>}

        <button type="submit" disabled={submitting} style={s.btn}>
          {submitting ? 'Submitting…' : 'Submit'}
        </button>
      </form>
    </div>
  );
}

function SectionLabel({ children }: { children: React.ReactNode }) {
  return <div style={s.sectionLabel}>{children}</div>;
}

function relativeTime(iso: string): string {
  const diff = Date.now() - new Date(iso).getTime();
  if (diff < 60_000) return `${Math.floor(diff / 1000)}s ago`;
  if (diff < 3_600_000) return `${Math.floor(diff / 60_000)}m ago`;
  return `${Math.floor(diff / 3_600_000)}h ago`;
}

const s: Record<string, React.CSSProperties> = {
  wrapper: { padding: '32px 40px' },
  header: { display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', marginBottom: 28 },
  title: { fontSize: 22, fontWeight: 700, color: '#f9fafb', marginBottom: 4 },
  subtitle: { fontSize: 13, color: '#6b7280' },
  placeholder: { padding: '32px 40px', color: '#6b7280', fontSize: 14 },
  empty: { color: '#4b5563', fontSize: 13, marginTop: 24, textAlign: 'center', padding: '40px 0' },
  sectionLabel: { fontSize: 11, fontWeight: 600, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.08em', marginBottom: 8, marginTop: 20 },
  row: {
    background: '#111827', border: '1px solid #1f2937', borderRadius: 8,
    padding: '14px 16px', display: 'flex', alignItems: 'flex-start', gap: 12, marginBottom: 8,
  },
  statusDot: { width: 8, height: 8, borderRadius: '50%', marginTop: 5, flexShrink: 0 },
  rowTop: { display: 'flex', alignItems: 'center', gap: 10, marginBottom: 4 },
  jobType: { fontSize: 13, fontWeight: 600, color: '#f9fafb' },
  engine: { fontSize: 11, color: '#6b7280', background: '#1f2937', padding: '1px 7px', borderRadius: 4 },
  ts: { fontSize: 11, color: '#374151', marginLeft: 'auto' },
  rowRight: { display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 6, flexShrink: 0 },
  statusTag: { fontSize: 11, border: '1px solid', borderRadius: 4, padding: '1px 7px' },
  cancelBtn: { fontSize: 11, background: 'none', border: '1px solid #374151', borderRadius: 4, color: '#6b7280', cursor: 'pointer', padding: '2px 8px' },
  progressBar: { height: 3, background: '#1f2937', borderRadius: 2, marginBottom: 4 },
  progressFill: { height: '100%', background: '#06b6d4', borderRadius: 2, transition: 'width 0.3s ease' },
  progressMsg: { fontSize: 11, color: '#6b7280' },
  errorMsg: { fontSize: 11, color: '#fca5a5', marginTop: 4 },
  resultRef: { fontSize: 11, color: '#86efac', marginTop: 2 },
  panel: {
    background: '#111827', border: '1px solid #1f2937', borderRadius: 10,
    padding: '20px 24px', marginBottom: 24,
  },
  panelHeader: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 16 },
  panelTitle: { fontSize: 14, fontWeight: 600, color: '#f9fafb' },
  closeBtn: { background: 'none', border: 'none', color: '#6b7280', cursor: 'pointer', fontSize: 14, padding: 0 },
  form: { display: 'flex', flexDirection: 'column', gap: 8 },
  label: { fontSize: 11, color: '#9ca3af' },
  select: { background: '#0a0f1e', border: '1px solid #374151', borderRadius: 6, padding: '8px 10px', color: '#f3f4f6', fontSize: 13 },
  input: { background: '#0a0f1e', border: '1px solid #374151', borderRadius: 6, padding: '8px 10px', color: '#f3f4f6', fontSize: 13 },
  textarea: { background: '#0a0f1e', border: '1px solid #374151', borderRadius: 6, padding: '8px 10px', color: '#f3f4f6', fontSize: 12, fontFamily: 'monospace', resize: 'vertical' },
  btn: { background: '#06b6d4', color: '#fff', border: 'none', borderRadius: 6, padding: '9px 18px', fontSize: 13, fontWeight: 600, cursor: 'pointer', alignSelf: 'flex-start' },
};
