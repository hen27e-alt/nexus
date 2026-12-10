import React, { useState, useCallback, useEffect } from 'react';
import { serverApi } from '../hooks/useServerApi';

interface Device {
  ip: string;
  mac: string | null;
  hostname: string | null;
  vendor: string | null;
  deviceType: string;
  isInfrastructure: boolean;
  deviceLabel: string | null;
  room: string | null;
  confidence: string;
  openPorts: number[];
  discoveredVia: string[];
  responseTimeMs: number | null;
}

interface Overview {
  gateway: string | null;
  rooms: Record<string, string>;
  interfaces: Array<{ name: string; address: string; subnet: string }>;
}

const TYPE_ICONS: Record<string, string> = {
  gateway: '⬡', router: '⬡', 'mesh-node': '◈',
  tv: '⬜', streamer: '⬜', phone: '▭', tablet: '▭',
  computer: '▣', nas: '▪', printer: '▫', camera: '◉',
  iot: '◎', unknown: '○',
};

const TYPE_COLORS: Record<string, string> = {
  gateway: '#38bdf8', router: '#38bdf8', 'mesh-node': '#818cf8',
  tv: '#a78bfa', streamer: '#a78bfa', phone: '#34d399', tablet: '#34d399',
  computer: '#fbbf24', nas: '#f97316', printer: '#6b7280', camera: '#f43f5e',
  iot: '#22d3ee', unknown: '#4b5563',
};

const ROOM_OPTIONS = ['Living Room', 'Bedroom', 'Office', 'Kitchen', 'Kids Room', 'Bathroom', 'Hallway', 'Other'];

function DeviceCard({ device, onAssignRoom }: { device: Device; onAssignRoom: (ip: string, room: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [roomVal, setRoomVal] = useState(device.room ?? '');
  const icon = TYPE_ICONS[device.deviceType] ?? '○';
  const color = TYPE_COLORS[device.deviceType] ?? '#4b5563';
  const label = device.deviceLabel ?? device.hostname ?? device.vendor ?? device.deviceType;

  const save = () => { onAssignRoom(device.ip, roomVal); setEditing(false); };

  return (
    <div style={{
      background: device.isInfrastructure ? 'rgba(56,189,248,0.04)' : 'var(--surface)',
      border: `1px solid ${device.isInfrastructure ? 'rgba(56,189,248,0.2)' : 'var(--border)'}`,
      borderRadius: 'var(--radius)',
      padding: '12px 16px',
      display: 'flex',
      alignItems: 'center',
      gap: 14,
      transition: 'background 0.1s',
    }}
    onMouseEnter={(e) => { (e.currentTarget as HTMLElement).style.background = device.isInfrastructure ? 'rgba(56,189,248,0.07)' : 'var(--surface-hover)'; }}
    onMouseLeave={(e) => { (e.currentTarget as HTMLElement).style.background = device.isInfrastructure ? 'rgba(56,189,248,0.04)' : 'var(--surface)'; }}
    >
      {/* Type icon */}
      <div style={{
        width: 36, height: 36, borderRadius: 8,
        background: `${color}14`,
        border: `1px solid ${color}30`,
        display: 'flex', alignItems: 'center', justifyContent: 'center',
        fontSize: 16, color, flexShrink: 0,
      }}>
        {icon}
      </div>

      {/* IP + label */}
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: 8, marginBottom: 2 }}>
          <span style={{ color: 'var(--text)', fontWeight: 600, fontSize: 13 }}>{label}</span>
          {device.isInfrastructure && (
            <span style={{ fontSize: 10, background: 'rgba(56,189,248,0.1)', color: 'var(--accent)', padding: '1px 6px', borderRadius: 10, fontWeight: 600 }}>INFRA</span>
          )}
        </div>
        <div style={{ display: 'flex', gap: 10, flexWrap: 'wrap' }}>
          <span style={{ fontFamily: 'monospace', fontSize: 12, color: 'var(--accent)' }}>{device.ip}</span>
          {device.mac && <span style={{ fontFamily: 'monospace', fontSize: 11, color: 'var(--text-muted)' }}>{device.mac}</span>}
          {device.vendor && <span style={{ fontSize: 11, color: 'var(--text-dim)' }}>{device.vendor}</span>}
        </div>
      </div>

      {/* Stats */}
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 4, flexShrink: 0 }}>
        {device.responseTimeMs !== null && (
          <span style={{ fontSize: 11, color: device.responseTimeMs < 10 ? 'var(--ok)' : device.responseTimeMs < 50 ? 'var(--warn)' : 'var(--error)', fontFamily: 'monospace' }}>
            {device.responseTimeMs.toFixed(0)} ms
          </span>
        )}
        {device.discoveredVia.length > 0 && (
          <span style={{ fontSize: 10, color: 'var(--text-dim)' }}>{device.discoveredVia.join(' · ')}</span>
        )}
      </div>

      {/* Room */}
      <div style={{ minWidth: 130, flexShrink: 0 }}>
        {editing ? (
          <div style={{ display: 'flex', gap: 4 }}>
            <select
              value={roomVal}
              onChange={(e) => setRoomVal(e.target.value)}
              className="input"
              style={{ flex: 1, padding: '3px 6px', fontSize: 11 }}
            >
              <option value=''>— clear —</option>
              {ROOM_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button onClick={save} className="btn btn-primary" style={{ padding: '3px 8px', fontSize: 11 }}>✓</button>
            <button onClick={() => setEditing(false)} className="btn btn-ghost" style={{ padding: '3px 7px', fontSize: 11 }}>✕</button>
          </div>
        ) : (
          <button
            onClick={() => setEditing(true)}
            className="btn btn-ghost"
            style={{ fontSize: 11, padding: '3px 10px', width: '100%', justifyContent: 'center' }}
          >
            {device.room ? `📍 ${device.room}` : '+ Assign Room'}
          </button>
        )}
      </div>
    </div>
  );
}

export function HomeInspector() {
  const [scanning, setScanning] = useState(false);
  const [devices, setDevices] = useState<Device[] | null>(null);
  const [overview, setOverview] = useState<Overview | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [offline, setOffline] = useState(false);
  const [lastScan, setLastScan] = useState<string | null>(null);
  const [roomFilter, setRoomFilter] = useState<string>('all');

  const submitAndPoll = useCallback(async (jobType: string, payload: Record<string, unknown> = {}) => {
    const result = await serverApi.jobs.submit({ engineId: 'home-inspector', jobType, payload });
    const jobId = result.jobId;
    const deadline = Date.now() + 120_000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      const status = await serverApi.jobs.get(jobId);
      if (status.status === 'completed') return status.resultRef ? JSON.parse(status.resultRef as string) : {};
      if (status.status === 'failed' || status.status === 'cancelled') {
        throw new Error(status.errorMessage ?? `Job ${status.status}`);
      }
    }
    throw new Error('Scan timed out after 2 minutes');
  }, []);

  // Check if home-inspector engine is online
  const checkOnline = useCallback(async () => {
    try {
      const engine = await serverApi.engines.get('home-inspector');
      if (engine.operationalStatus !== 'online') {
        setOffline(true);
        return false;
      }
      setOffline(false);
      return true;
    } catch {
      setOffline(true);
      return false;
    }
  }, []);

  const runScan = useCallback(async () => {
    setScanning(true);
    setError(null);
    try {
      const isOnline = await checkOnline();
      if (!isOnline) { setScanning(false); return; }

      const data = await submitAndPoll('network.discover') as { devices?: Device[] };
      setDevices(data.devices ?? []);
      setLastScan(new Date().toLocaleTimeString());

      const ov = await submitAndPoll('network.overview') as Overview;
      setOverview(ov);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  }, [submitAndPoll, checkOnline]);

  const handleAssignRoom = useCallback(async (ip: string, room: string) => {
    try {
      await submitAndPoll('room.assign', { ip, room });
      setDevices((prev) => prev ? prev.map((d) => d.ip === ip ? { ...d, room: room || null } : d) : prev);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [submitAndPoll]);

  useEffect(() => {
    checkOnline().then((ok) => {
      if (!ok) return;
      submitAndPoll('network.overview')
        .then((data) => setOverview(data as Overview))
        .catch(() => {});
    });
  }, [checkOnline, submitAndPoll]);

  const rooms = Array.from(new Set(devices?.filter((d) => d.room).map((d) => d.room as string) ?? []));
  const filtered = !devices ? null
    : roomFilter === 'all' ? devices
    : roomFilter === 'unassigned' ? devices.filter((d) => !d.room)
    : devices.filter((d) => d.room === roomFilter);

  const infra = filtered?.filter((d) => d.isInfrastructure) ?? [];
  const others = filtered?.filter((d) => !d.isInfrastructure) ?? [];

  return (
    <div style={{ padding: '24px 28px', maxWidth: 980 }}>
      {/* Header */}
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 20 }}>
        <div>
          <h1 style={{ fontSize: 19, fontWeight: 700, color: 'var(--text)', marginBottom: 4, letterSpacing: '-0.01em' }}>Home Network</h1>
          <p style={{ color: 'var(--text-muted)', fontSize: 12 }}>
            {overview?.gateway ? `Gateway: ${overview.gateway}` : 'LAN device discovery and monitoring'}
            {lastScan && <span style={{ marginLeft: 12, color: 'var(--text-dim)' }}>Last scan: {lastScan}</span>}
          </p>
        </div>
        <button
          onClick={() => { void runScan(); }}
          disabled={scanning || offline}
          className="btn btn-primary"
        >
          <span className={scanning ? 'spin' : ''}>⟳</span>
          {scanning ? 'Scanning…' : 'Scan Network'}
        </button>
      </div>

      {/* Offline warning */}
      {offline && (
        <div className="alert warn" style={{ marginBottom: 20 }}>
          <span>⚠</span>
          <div>
            <div style={{ fontWeight: 600, marginBottom: 2 }}>HOME INSPECTOR is offline</div>
            <div style={{ fontSize: 11, opacity: 0.8 }}>
              Start the service in a new terminal:&nbsp;
              <code style={{ background: 'rgba(0,0,0,0.3)', padding: '1px 6px', borderRadius: 3, fontFamily: 'monospace', fontSize: 11 }}>
                cd C:\nexus\nexus-home-inspector &amp;&amp; node dist/http-server.js
              </code>
            </div>
          </div>
        </div>
      )}

      {/* Error */}
      {error && !offline && (
        <div className="alert error">
          <span>✕</span>
          <span>{error}</span>
        </div>
      )}

      {/* Network interfaces */}
      {overview?.interfaces && overview.interfaces.length > 0 && (
        <div style={{ display: 'flex', gap: 10, marginBottom: 20, flexWrap: 'wrap' }}>
          {overview.interfaces.map((iface) => (
            <div key={iface.name} className="card" style={{ padding: '10px 14px', fontSize: 12 }}>
              <div style={{ color: 'var(--text-muted)', marginBottom: 3, fontSize: 10, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>{iface.name}</div>
              <div style={{ color: 'var(--accent)', fontFamily: 'monospace' }}>{iface.address}</div>
              <div style={{ color: 'var(--text-dim)', fontSize: 11, marginTop: 1 }}>{iface.subnet}</div>
            </div>
          ))}
          {devices && (
            <div className="card" style={{ padding: '10px 14px', fontSize: 12 }}>
              <div style={{ color: 'var(--text-muted)', marginBottom: 3, fontSize: 10, fontWeight: 600, letterSpacing: '0.06em', textTransform: 'uppercase' }}>Devices</div>
              <div style={{ color: 'var(--ok)', fontSize: 20, fontWeight: 700, lineHeight: 1 }}>{devices.length}</div>
            </div>
          )}
        </div>
      )}

      {/* Empty / scanning states */}
      {!devices && !scanning && !offline && (
        <div className="empty-state">
          <div className="empty-state-icon">🏠</div>
          <div className="empty-state-title">No scan results yet</div>
          <div className="empty-state-desc">Click "Scan Network" to discover devices on your home network. The first scan may take up to 60 seconds.</div>
        </div>
      )}

      {scanning && !devices && (
        <div className="empty-state">
          <div className="empty-state-icon" style={{ opacity: 1 }}>
            <span className="spin">⟳</span>
          </div>
          <div className="empty-state-title">Scanning…</div>
          <div className="empty-state-desc">Discovering devices via ARP and ping sweep. This may take up to 60 seconds.</div>
        </div>
      )}

      {/* Results */}
      {devices && (
        <>
          {/* Room filter */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
            {(['all', 'unassigned', ...rooms]).map((r) => (
              <button
                key={r}
                onClick={() => setRoomFilter(r)}
                style={{
                  padding: '4px 12px', borderRadius: 20, border: 'none', cursor: 'pointer', fontSize: 11, fontWeight: 600,
                  background: roomFilter === r ? 'var(--accent)' : 'var(--surface2)',
                  color: roomFilter === r ? '#07090f' : 'var(--text-muted)',
                  transition: 'background 0.12s, color 0.12s',
                }}
              >
                {r === 'all' ? `All (${devices.length})` : r === 'unassigned' ? `Unassigned (${devices.filter((d) => !d.room).length})` : r}
              </button>
            ))}
          </div>

          {infra.length > 0 && (
            <section style={{ marginBottom: 20 }}>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
                Infrastructure · {infra.length}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {infra.map((d) => <DeviceCard key={d.ip} device={d} onAssignRoom={(ip, room) => { void handleAssignRoom(ip, room); }} />)}
              </div>
            </section>
          )}

          {others.length > 0 && (
            <section>
              <div style={{ fontSize: 10, fontWeight: 700, color: 'var(--text-muted)', letterSpacing: '0.08em', textTransform: 'uppercase', marginBottom: 8 }}>
                Devices · {others.length}
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: 6 }}>
                {others.map((d) => <DeviceCard key={d.ip} device={d} onAssignRoom={(ip, room) => { void handleAssignRoom(ip, room); }} />)}
              </div>
            </section>
          )}

          {filtered && filtered.length === 0 && (
            <div className="empty-state">
              <div className="empty-state-icon">📂</div>
              <div className="empty-state-title">No devices in this filter</div>
            </div>
          )}
        </>
      )}
    </div>
  );
}
