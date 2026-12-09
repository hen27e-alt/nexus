import React, { useState, useCallback } from 'react';
import { serverApi } from '../hooks/useServerApi';

interface JobResult {
  id: string;
  type: string;
  status: string;
  startedAt: string;
  resultRef?: string | null;
  errorMessage?: string | null;
}

interface Device {
  ip: string;
  mac: string | null;
  hostname: string | null;
  vendor: string | null;
  discoveredVia: string[];
  responseTimeMs: number | null;
}

interface TV {
  ip: string;
  friendlyName?: string;
  modelName?: string;
  vidaaVersion?: string;
  detectionMethod: string[];
}

export function HomeInspector() {
  const [jobs, setJobs] = useState<JobResult[]>([]);
  const [running, setRunning] = useState<string | null>(null);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [tvs, setTvs] = useState<TV[] | null>(null);
  const [report, setReport] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const submitJob = useCallback(async (jobType: string, payload: Record<string, unknown> = {}) => {
    setError(null);
    setRunning(jobType);
    try {
      const result = await serverApi.jobs.submit({
        engineId: 'home-inspector',
        jobType,
        payload,
      });
      const jobId = result.jobId;
      const startedAt = new Date().toISOString();
      setJobs((prev) => [{ id: jobId, type: jobType, status: 'running', startedAt }, ...prev]);

      // Poll until complete
      const poll = async (): Promise<void> => {
        const status = await serverApi.jobs.get(jobId);
        setJobs((prev) =>
          prev.map((j) => j.id === jobId ? { ...j, status: status.status, resultRef: status.resultRef, errorMessage: status.errorMessage } : j)
        );

        if (status.status === 'completed') {
          setRunning(null);
          if (status.resultRef) {
            const data = JSON.parse(status.resultRef) as Record<string, unknown>;
            if (jobType === 'network.discover' && data.devices) setDevices(data.devices as Device[]);
            if (jobType === 'network.hisense' && data.tvs) setTvs(data.tvs as TV[]);
            if (jobType === 'network.report' && data.text) setReport(data.text as string);
          }
        } else if (status.status === 'failed') {
          setRunning(null);
          setError(status.errorMessage ?? 'Scan failed');
        } else {
          setTimeout(() => { void poll(); }, 2000);
        }
      };
      void poll();
    } catch (err) {
      setRunning(null);
      setError(err instanceof Error ? err.message : String(err));
    }
  }, []);

  return (
    <div style={{ padding: '32px 40px', maxWidth: 900 }}>
      <h1 style={{ fontSize: 22, fontWeight: 700, color: '#f9fafb', marginBottom: 4 }}>HOME INSPECTOR</h1>
      <p style={{ color: '#6b7280', fontSize: 13, marginBottom: 28 }}>
        Local network discovery — devices, Hisense TV, diagnostics
      </p>

      {/* Action buttons */}
      <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap', marginBottom: 28 }}>
        {[
          { label: 'Network Overview', job: 'network.overview' },
          { label: 'Discover Devices', job: 'network.discover' },
          { label: 'Find Hisense TV', job: 'network.hisense' },
          { label: 'Full Report', job: 'network.report' },
        ].map(({ label, job }) => (
          <button
            key={job}
            onClick={() => void submitJob(job)}
            disabled={running !== null}
            style={{
              padding: '8px 16px', borderRadius: 6, border: 'none', cursor: running ? 'not-allowed' : 'pointer',
              background: running === job ? '#1d4ed8' : '#1e40af',
              color: '#fff', fontSize: 13, opacity: running && running !== job ? 0.5 : 1,
            }}
          >
            {running === job ? '⟳ Scanning...' : label}
          </button>
        ))}
      </div>

      {error && (
        <div style={{ background: '#450a0a', border: '1px solid #7f1d1d', borderRadius: 6, padding: '10px 14px', marginBottom: 20, color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      )}

      {/* Devices */}
      {devices && (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#d1d5db', marginBottom: 10 }}>
            Discovered Devices ({devices.length})
          </h2>
          <div style={{ display: 'grid', gap: 6 }}>
            {devices.map((d) => (
              <div key={d.ip} style={{ background: '#111827', borderRadius: 6, padding: '10px 14px', display: 'flex', alignItems: 'center', gap: 16, fontSize: 13 }}>
                <span style={{ fontFamily: 'monospace', color: '#60a5fa', minWidth: 110 }}>{d.ip}</span>
                {d.mac && <span style={{ color: '#6b7280', fontSize: 11, fontFamily: 'monospace' }}>{d.mac}</span>}
                <span style={{ color: '#d1d5db', flex: 1 }}>{d.hostname ?? d.vendor ?? '—'}</span>
                {d.responseTimeMs !== null && (
                  <span style={{ color: '#4ade80', fontSize: 11 }}>{d.responseTimeMs.toFixed(0)}ms</span>
                )}
                <span style={{ color: '#374151', fontSize: 11 }}>{d.discoveredVia.join('+')}</span>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Hisense TVs */}
      {tvs !== null && (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#d1d5db', marginBottom: 10 }}>
            Hisense TVs ({tvs.length})
          </h2>
          {tvs.length === 0 ? (
            <p style={{ color: '#6b7280', fontSize: 13 }}>No Hisense TV found on the network.</p>
          ) : (
            tvs.map((tv) => (
              <div key={tv.ip} style={{ background: '#111827', borderRadius: 6, padding: '12px 16px', fontSize: 13 }}>
                <div style={{ color: '#60a5fa', fontFamily: 'monospace', marginBottom: 4 }}>{tv.ip}</div>
                {tv.friendlyName && <div style={{ color: '#f9fafb', fontWeight: 600 }}>{tv.friendlyName}</div>}
                {tv.modelName && <div style={{ color: '#9ca3af' }}>Model: {tv.modelName}</div>}
                {tv.vidaaVersion && <div style={{ color: '#9ca3af' }}>VIDAA: {tv.vidaaVersion}</div>}
              </div>
            ))
          )}
        </section>
      )}

      {/* Full report */}
      {report && (
        <section style={{ marginBottom: 24 }}>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#d1d5db', marginBottom: 10 }}>Network Report</h2>
          <pre style={{
            background: '#0f172a', borderRadius: 6, padding: '16px',
            fontSize: 12, color: '#94a3b8', overflowX: 'auto',
            whiteSpace: 'pre-wrap', wordBreak: 'break-word',
            maxHeight: 500, overflowY: 'auto',
          }}>
            {report}
          </pre>
        </section>
      )}

      {/* Job history */}
      {jobs.length > 0 && (
        <section>
          <h2 style={{ fontSize: 15, fontWeight: 600, color: '#d1d5db', marginBottom: 10 }}>Scan History</h2>
          <div style={{ display: 'grid', gap: 4 }}>
            {jobs.map((j) => (
              <div key={j.id} style={{ background: '#111827', borderRadius: 4, padding: '8px 12px', display: 'flex', gap: 12, fontSize: 12, alignItems: 'center' }}>
                <span style={{
                  color: j.status === 'completed' ? '#4ade80' : j.status === 'failed' ? '#f87171' : '#60a5fa',
                  minWidth: 70,
                }}>
                  {j.status}
                </span>
                <span style={{ color: '#9ca3af', flex: 1 }}>{j.type}</span>
                <span style={{ color: '#4b5563' }}>{new Date(j.startedAt).toLocaleTimeString()}</span>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}
