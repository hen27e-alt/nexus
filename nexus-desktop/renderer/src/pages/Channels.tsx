import React, { useEffect, useState, useCallback } from 'react';
import { serverApi, type ChannelInfo } from '../hooks/useServerApi';

const STATUS_COLOR: Record<string, string> = {
  active: '#22c55e',
  paused: '#f59e0b',
  error: '#ef4444',
};

export function Channels() {
  const [channels, setChannels] = useState<ChannelInfo[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedId, setSelectedId] = useState<string | null>(null);

  const load = useCallback(async () => {
    try {
      const data = await serverApi.channels.list();
      setChannels(data);
      setError(null);
    } catch (e) {
      setError(e instanceof Error ? e.message : 'Failed to load channels');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    load();
  }, [load]);

  useEffect(() => {
    const IS_ELECTRON = typeof window !== "undefined" && "nexusAPI" in window;
    if (!IS_ELECTRON) return;
    const unsub = (window as any).nexusAPI.events.onChannelEvent(() => { load().catch(() => {}); });
    return unsub;
  }, [load]);

  const selectedChannel = channels.find((c) => c.id === selectedId) ?? null;

  return (
    <div style={{ padding: '32px 40px', height: '100%', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 24 }}>
        <h1 style={{ fontSize: 22, fontWeight: 700, color: '#f9fafb', margin: 0 }}>Channels</h1>
        <span style={{ marginLeft: 12, fontSize: 12, color: '#6b7280' }}>LEONIDAS data streams</span>
        <button
          onClick={load}
          style={{ marginLeft: 'auto', fontSize: 12, color: '#6b7280', background: '#1e2535', border: '1px solid #2d3748', borderRadius: 6, padding: '4px 10px', cursor: 'pointer' }}
        >
          Refresh
        </button>
      </div>

      {error && (
        <div style={{ background: '#1a0a0a', border: '1px solid #7f1d1d', borderRadius: 8, padding: '12px 16px', marginBottom: 16, color: '#fca5a5', fontSize: 13 }}>
          {error}
        </div>
      )}

      {loading ? (
        <div style={{ color: '#4b5563', fontSize: 13 }}>Loading channels…</div>
      ) : channels.length === 0 ? (
        <EmptyState />
      ) : (
        <div style={{ display: 'grid', gridTemplateColumns: selectedId ? '340px 1fr' : '1fr', gap: 16, alignItems: 'start' }}>
          <ChannelList channels={channels} selectedId={selectedId} onSelect={setSelectedId} />
          {selectedChannel && (
            <ChannelDetail channel={selectedChannel} onClose={() => setSelectedId(null)} />
          )}
        </div>
      )}
    </div>
  );
}

function ChannelList({
  channels,
  selectedId,
  onSelect,
}: {
  channels: ChannelInfo[];
  selectedId: string | null;
  onSelect: (id: string | null) => void;
}) {
  return (
    <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
      {channels.map((ch) => (
        <button
          key={ch.id}
          onClick={() => onSelect(ch.id === selectedId ? null : ch.id)}
          style={{
            background: ch.id === selectedId ? '#1a2744' : '#111827',
            border: `1px solid ${ch.id === selectedId ? '#3b82f6' : '#1f2937'}`,
            borderRadius: 8,
            padding: '12px 16px',
            textAlign: 'left',
            cursor: 'pointer',
            transition: 'border-color 0.15s',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
            <span style={{ fontSize: 13, fontWeight: 600, color: '#f9fafb', flex: 1 }}>{ch.name}</span>
            <span
              style={{
                fontSize: 10,
                color: STATUS_COLOR[ch.status] ?? '#6b7280',
                background: '#0a0f1e',
                borderRadius: 10,
                padding: '1px 7px',
                fontWeight: 500,
              }}
            >
              {ch.status}
            </span>
          </div>
          <div style={{ fontSize: 11, color: '#6b7280' }}>
            {ch.engineId} · {ch.eventCount} events
            {ch.lastEventAt && ` · ${new Date(ch.lastEventAt).toLocaleString()}`}
          </div>
          {ch.description && (
            <div style={{ fontSize: 11, color: '#4b5563', marginTop: 4, whiteSpace: 'nowrap', overflow: 'hidden', textOverflow: 'ellipsis' }}>
              {ch.description}
            </div>
          )}
        </button>
      ))}
    </div>
  );
}

function ChannelDetail({ channel, onClose }: { channel: ChannelInfo; onClose: () => void }) {
  const [events, setEvents] = useState<Array<{ id: string; eventType: string; payload: Record<string, unknown>; source: string | null; receivedAt: string }>>([]);
  const [loadingDetail, setLoadingDetail] = useState(true);

  useEffect(() => {
    setLoadingDetail(true);
    serverApi.channels.get(channel.id).then((data) => {
      setEvents(data.recentEvents ?? []);
    }).catch(() => {}).finally(() => setLoadingDetail(false));
  }, [channel.id]);

  return (
    <div style={{ background: '#111827', border: '1px solid #1f2937', borderRadius: 8, padding: '20px 24px' }}>
      <div style={{ display: 'flex', alignItems: 'center', marginBottom: 16 }}>
        <h2 style={{ fontSize: 15, fontWeight: 600, color: '#f9fafb', margin: 0, flex: 1 }}>{channel.name}</h2>
        <button
          onClick={onClose}
          style={{ fontSize: 12, color: '#6b7280', background: 'none', border: 'none', cursor: 'pointer', padding: 0 }}
        >
          ✕ Close
        </button>
      </div>

      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px 16px', marginBottom: 16 }}>
        <Stat label="Engine" value={channel.engineId} />
        <Stat label="Status" value={channel.status} valueColor={STATUS_COLOR[channel.status]} />
        <Stat label="Events" value={String(channel.eventCount)} />
        <Stat label="Created" value={new Date(channel.createdAt).toLocaleDateString()} />
      </div>

      {channel.description && (
        <p style={{ fontSize: 12, color: '#6b7280', marginBottom: 16, margin: '0 0 16px 0' }}>{channel.description}</p>
      )}

      <h3 style={{ fontSize: 12, fontWeight: 600, color: '#9ca3af', textTransform: 'uppercase', letterSpacing: '0.08em', margin: '0 0 10px 0' }}>
        Recent Events ({events.length})
      </h3>

      {loadingDetail ? (
        <div style={{ color: '#4b5563', fontSize: 12 }}>Loading…</div>
      ) : events.length === 0 ? (
        <div style={{ color: '#4b5563', fontSize: 12 }}>No events yet.</div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: 6, maxHeight: 300, overflowY: 'auto' }}>
          {events.map((ev) => (
            <div key={ev.id} style={{ background: '#0a0f1e', borderRadius: 6, padding: '8px 10px' }}>
              <div style={{ display: 'flex', alignItems: 'center', marginBottom: 4 }}>
                <span style={{ fontSize: 11, fontWeight: 600, color: '#60a5fa', flex: 1 }}>{ev.eventType}</span>
                <span style={{ fontSize: 10, color: '#374151' }}>{new Date(ev.receivedAt).toLocaleTimeString()}</span>
              </div>
              {ev.source && <div style={{ fontSize: 10, color: '#374151', marginBottom: 4 }}>from {ev.source}</div>}
              <pre style={{ fontSize: 10, color: '#6b7280', margin: 0, whiteSpace: 'pre-wrap', wordBreak: 'break-word' }}>
                {JSON.stringify(ev.payload, null, 2)}
              </pre>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

function Stat({ label, value, valueColor }: { label: string; value: string; valueColor?: string }) {
  return (
    <div>
      <div style={{ fontSize: 10, color: '#4b5563', textTransform: 'uppercase', letterSpacing: '0.06em', marginBottom: 2 }}>{label}</div>
      <div style={{ fontSize: 12, color: valueColor ?? '#d1d5db', fontWeight: 500 }}>{value}</div>
    </div>
  );
}

function EmptyState() {
  return (
    <div style={{ textAlign: 'center', padding: '60px 0', color: '#4b5563' }}>
      <div style={{ fontSize: 32, marginBottom: 12 }}>⬡</div>
      <div style={{ fontSize: 14, fontWeight: 600, color: '#6b7280', marginBottom: 6 }}>No channels yet</div>
      <div style={{ fontSize: 12 }}>Channels are created by LEONIDAS engines to stream persistent data.</div>
    </div>
  );
}
