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

const DEVICE_TYPE_ICONS: Record<string, string> = {
  gateway: '🌐',
  'mesh-node': '📡',
  tv: '📺',
  streamer: '📺',
  phone: '📱',
  computer: '💻',
  tablet: '📱',
  camera: '📷',
  nas: '🗄️',
  printer: '🖨️',
  iot: '💡',
  router: '🌐',
  unknown: '❓',
};

const ROOM_OPTIONS = ['Living Room', 'Bedroom', 'Kids Room', 'Kitchen', 'Office', 'Hallway', 'Bathroom'];

function DeviceRow({ device, onAssignRoom }: { device: Device; onAssignRoom: (ip: string, room: string) => void }) {
  const [editing, setEditing] = useState(false);
  const [roomVal, setRoomVal] = useState(device.room ?? '');
  const icon = DEVICE_TYPE_ICONS[device.deviceType] ?? '❓';
  const label = device.deviceLabel ?? device.hostname ?? device.vendor ?? device.deviceType;

  const saveRoom = () => {
    onAssignRoom(device.ip, roomVal);
    setEditing(false);
  };

  return (
    <div style={{
      background: device.isInfrastructure ? '#0f1f3d' : '#111827',
      border: device.isInfrastructure ? '1px solid #1e3a5f' : '1px solid #1f2937',
      borderRadius: 6,
      padding: '10px 14px',
      display: 'flex',
      alignItems: 'center',
      gap: 12,
      fontSize: 13,
    }}>
      <span style={{ fontSize: 18, minWidth: 24, textAlign: 'center' }}>{icon}</span>
      <span style={{ fontFamily: 'monospace', color: '#60a5fa', minWidth: 110 }}>{device.ip}</span>
      <div style={{ flex: 1, minWidth: 0 }}>
        <div style={{ color: '#f9fafb', fontWeight: device.isInfrastructure ? 600 : 400 }}>{label}</div>
        {device.mac && <div style={{ color: '#4b5563', fontSize: 11, fontFamily: 'monospace' }}>{device.mac}{device.vendor ? ` · ${device.vendor}` : ''}</div>}
      </div>
      <div style={{ display: 'flex', flexDirection: 'column', alignItems: 'flex-end', gap: 3, minWidth: 100 }}>
        {device.responseTimeMs !== null && (
          <span style={{ color: '#4ade80', fontSize: 11 }}>{device.responseTimeMs.toFixed(0)}ms</span>
        )}
        <span style={{ color: '#374151', fontSize: 10 }}>{device.discoveredVia.join('+')}</span>
      </div>
      <div style={{ minWidth: 120, textAlign: 'right' }}>
        {editing ? (
          <div style={{ display: 'flex', gap: 4 }}>
            <select
              value={roomVal}
              onChange={(e) => setRoomVal(e.target.value)}
              style={{ background: '#1f2937', color: '#d1d5db', border: '1px solid #374151', borderRadius: 4, padding: '2px 4px', fontSize: 12 }}
            >
              <option value=''>— clear —</option>
              {ROOM_OPTIONS.map((r) => <option key={r} value={r}>{r}</option>)}
            </select>
            <button onClick={saveRoom} style={{ background: '#1d4ed8', color: '#fff', border: 'none', borderRadius: 4, padding: '2px 8px', cursor: 'pointer', fontSize: 12 }}>✓</button>
            <button onClick={() => setEditing(false)} style={{ background: '#374151', color: '#d1d5db', border: 'none', borderRadius: 4, padding: '2px 8px', cursor: 'pointer', fontSize: 12 }}>✕</button>
          </div>
        ) : (
          <button
            onClick={() => setEditing(true)}
            style={{ background: 'transparent', border: '1px solid #374151', borderRadius: 4, padding: '2px 8px', cursor: 'pointer', color: device.room ? '#a78bfa' : '#6b7280', fontSize: 12 }}
          >
            {device.room ? `📍 ${device.room}` : '+ Room'}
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
  const [lastScan, setLastScan] = useState<string | null>(null);
  const [roomFilter, setRoomFilter] = useState<string>('all');

  const submitAndPoll = useCallback(async (jobType: string, payload: Record<string, unknown> = {}) => {
    const result = await serverApi.jobs.submit({ engineId: 'home-inspector', jobType, payload });
    const jobId = result.jobId;
    const deadline = Date.now() + 120000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, 2000));
      const status = await serverApi.jobs.get(jobId);
      if (status.status === 'completed') {
        return status.resultRef ? JSON.parse(status.resultRef as string) : {};
      }
      if (status.status === 'failed' || status.status === 'cancelled') {
        throw new Error(status.errorMessage ?? `Job ${status.status}`);
      }
    }
    throw new Error('Scan timed out');
  }, []);

  const runScan = useCallback(async () => {
    setScanning(true);
    setError(null);
    try {
      const data = await submitAndPoll('network.discover') as { devices: Device[]; gateway?: string; subnet?: string };
      setDevices(data.devices ?? []);
      setLastScan(new Date().toLocaleTimeString());
      const ov = await submitAndPoll('network.overview') as Overview;
      setOverview(ov);
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    } finally {
      setScanning(false);
    }
  }, [submitAndPoll]);

  const handleAssignRoom = useCallback(async (ip: string, room: string) => {
    try {
      await submitAndPoll('room.assign', { ip, room });
      setDevices((prev) => prev ? prev.map((d) => d.ip === ip ? { ...d, room: room || null } : d) : prev);
      if (overview) {
        setOverview((prev) => {
          if (!prev) return prev;
          const rooms = { ...prev.rooms };
          if (room) rooms[ip] = room; else delete rooms[ip];
          return { ...prev, rooms };
        });
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : String(err));
    }
  }, [submitAndPoll, overview]);

  useEffect(() => {
    // Load overview on mount
    submitAndPoll('network.overview').then((data) => setOverview(data as Overview)).catch(() => {});
  }, [submitAndPoll]);

  const rooms = Array.from(new Set(devices?.filter((d) => d.room).map((d) => d.room as string) ?? []));
  const filteredDevices = devices
    ? roomFilter === 'all' ? devices
      : roomFilter === 'unassigned' ? devices.filter((d) => !d.room)
      : devices.filter((d) => d.room === roomFilter)
    : null;

  const infra = filteredDevices?.filter((d) => d.isInfrastructure) ?? [];
  const others = filteredDevices?.filter((d) => !d.isInfrastructure) ?? [];

  return (
    <div style={{ padding: '32px 40px', maxWidth: 960 }}>
      <div style={{ display: 'flex', alignItems: 'flex-start', justifyContent: 'space-between', marginBottom: 24 }}>
        <div>
          <h1 style={{ fontSize: 22, fontWeight: 700, color: '#f9fafb', marginBottom: 4 }}>HOME NETWORK</h1>
          <p style={{ color: '#6b7280', fontSize: 13, margin: 0 }}>
            {overview?.gateway ? `Gateway: ${overview.gateway}` : 'Local network discovery'}
            {lastScan && <span style={{ marginLeft: 12, color: '#4b5563' }}>Last scan: {lastScan}</span>}
          </p>
        </div>
        <button
          onClick={() => void runScan()}
          disabled={scanning}
          style={{
            padding: '8px 20px', borderRadius: 6, border: 'none',
            background: scanning ? '#1e3a5f' : '#1d4ed8',
            color: '#fff', fontSize: 13, cursor: scanning ? 'not-allowed' : 'pointer',
            display: 'flex', alignItems: 'center', gap: 8,
          }}
        >
          {scanning ? (
            <><span style={{ display: 'inline-block', animation: 'spin 1s linear infinite' }}>⟳</span> Scanning...</>
          ) : (
            '⟳ Scan Network'
          )}
        </button>
      </div>

      {/* Stats row */}
      {overview && (
        <div style={{ display: 'flex', gap: 12, marginBottom: 24, flexWrap: 'wrap' }}>
          {overview.interfaces?.map((iface) => (
            <div key={iface.name} style={{ background: '#0f172a', borderRadius: 6, padding: '8px 14px', fontSize: 12 }}>
              <div style={{ color: '#6b7280', marginBottom: 2 }}>{iface.name}</div>
              <div style={{ color: '#60a5fa', fontFamily: 'monospace' }}>{iface.address}</div>
              <div style={{ color: '#374151', fontSize: 11 }}>{iface.subnet}</div>
            </div>
          ))}
          {devices && (
            <div style={{ background: '#0f172a', borderRadius: 6, padding: '8px 14px', fontSize: 12 }}>
              <div style={{ color: '#6b7280', marginBottom: 2 }}>Devices Found</div>
              <div style={{ color: '#4ade80', fontSize: 18, fontWeight: 700 }}>{devices.length}</div>
            </div>
          )}
          {devices && Object.keys(overview.rooms ?? {}).length > 0 && (
            <div style={{ background: '#0f172a', borderRadius: 6, padding: '8px 14px', fontSize: 12 }}>
              <div style={{ color: '#6b7280', marginBottom: 2 }}>Rooms Assigned</div>
              <div style={{ color: '#a78bfa', fontSize: 18, fontWeight: 700 }}>{Object.keys(overview.rooms).length}</div>
            </div>
          )}
        </div>
      )}

      {error && (
        <div style={{ background: '#450a0a', border: '1px solid #7f1d1d', borderRadius: 6, padding: '10px 14px', marginBottom: 20, color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      )}

      {!devices && !scanning && (
        <div style={{ background: '#0f172a', borderRadius: 8, padding: '32px', textAlign: 'center', color: '#4b5563' }}>
          <div style={{ fontSize: 40, marginBottom: 12 }}>🏠</div>
          <div style={{ fontSize: 15, color: '#6b7280', marginBottom: 8 }}>No scan results yet</div>
          <div style={{ fontSize: 13 }}>Click "Scan Network" to discover devices on your home network</div>
        </div>
      )}

      {scanning && !devices && (
        <div style={{ background: '#0f172a', borderRadius: 8, padding: '32px', textAlign: 'center', color: '#6b7280' }}>
          <div style={{ fontSize: 13 }}>Scanning network... this may take up to 60 seconds</div>
        </div>
      )}

      {devices && (
        <>
          {/* Room filter */}
          <div style={{ display: 'flex', gap: 6, marginBottom: 16, flexWrap: 'wrap' }}>
            {(['all', 'unassigned', ...rooms] as string[]).map((r) => (
              <button
                key={r}
                onClick={() => setRoomFilter(r)}
                style={{
                  padding: '4px 12px', borderRadius: 20, border: 'none', cursor: 'pointer', fontSize: 12,
                  background: roomFilter === r ? '#1d4ed8' : '#1f2937',
                  color: roomFilter === r ? '#fff' : '#9ca3af',
                }}
              >
                {r === 'all' ? `All (${devices.length})` : r === 'unassigned' ? `Unassigned (${devices.filter((d) => !d.room).length})` : r}
              </button>
            ))}
          </div>

          {/* Infrastructure */}
          {infra.length > 0 && (
            <section style={{ marginBottom: 20 }}>
              <h2 style={{ fontSize: 13, fontWeight: 600, color: '#6b7280', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Infrastructure ({infra.length})
              </h2>
              <div style={{ display: 'grid', gap: 6 }}>
                {infra.map((d) => <DeviceRow key={d.ip} device={d} onAssignRoom={(ip, room) => { void handleAssignRoom(ip, room); }} />)}
              </div>
            </section>
          )}

          {/* Other devices */}
          {others.length > 0 && (
            <section>
              <h2 style={{ fontSize: 13, fontWeight: 600, color: '#6b7280', marginBottom: 8, textTransform: 'uppercase', letterSpacing: '0.05em' }}>
                Devices ({others.length})
              </h2>
              <div style={{ display: 'grid', gap: 6 }}>
                {others.map((d) => <DeviceRow key={d.ip} device={d} onAssignRoom={(ip, room) => { void handleAssignRoom(ip, room); }} />)}
              </div>
            </section>
          )}
        </>
      )}
    </div>
  );
}
