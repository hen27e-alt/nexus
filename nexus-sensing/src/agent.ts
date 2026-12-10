import { collectInterfaces, collectTraffic } from './collectors/interfaces.js';
import { discoverArp, pingProbe, resolveHostname } from './collectors/devices.js';
import { checkLinkQuality } from './collectors/quality.js';
import {
  saveTrafficSample, upsertDevice, markDeviceOffline,
  saveLinkQuality, saveSensingEvent, getAllDevices,
} from './store.js';
import type { SensingState, DiscoveredDevice } from './types.js';

export type SensingEventCallback = (type: string, payload: unknown) => void;

const TRAFFIC_INTERVAL = parseInt(process.env.SENSING_TRAFFIC_INTERVAL_MS ?? '2000', 10);
const DISCOVERY_INTERVAL = parseInt(process.env.SENSING_DISCOVERY_INTERVAL_MS ?? '20000', 10);
const QUALITY_INTERVAL = parseInt(process.env.SENSING_QUALITY_INTERVAL_MS ?? '15000', 10);
const GATEWAY_IP = process.env.HOME_NETWORK_GATEWAY ?? '192.168.7.1';

export const state: SensingState = {
  running: false,
  startedAt: null,
  trafficIntervalMs: TRAFFIC_INTERVAL,
  discoveryIntervalMs: DISCOVERY_INTERVAL,
  qualityIntervalMs: QUALITY_INTERVAL,
  interfaces: [],
  devices: new Map(),
  trafficHistory: [],
  linkQuality: null,
  eventCount: 0,
};

let trafficTimer: NodeJS.Timeout | null = null;
let discoveryTimer: NodeJS.Timeout | null = null;
let qualityTimer: NodeJS.Timeout | null = null;
let onEvent: SensingEventCallback = () => {};

export function setEventCallback(cb: SensingEventCallback): void {
  onEvent = cb;
}

function emit(type: string, payload: unknown) {
  state.eventCount++;
  saveSensingEvent(type, payload);
  onEvent(type, payload);
}

export async function startAgent(): Promise<void> {
  if (state.running) return;
  state.running = true;
  state.startedAt = new Date().toISOString();

  // Load interfaces once at start
  state.interfaces = await collectInterfaces();

  // Load persisted devices
  for (const d of getAllDevices()) {
    state.devices.set(d.ip, d);
  }

  emit('sensing.started', { gateway: GATEWAY_IP, interfaces: state.interfaces.length });

  // Traffic loop
  trafficTimer = setInterval(async () => {
    if (!state.running) return;
    const samples = await collectTraffic(state.interfaces);
    for (const s of samples) {
      saveTrafficSample(s);
      state.trafficHistory = [...state.trafficHistory.slice(-299), s];
      emit('sensing.traffic.sample', s);
    }
  }, TRAFFIC_INTERVAL);

  // Discovery loop
  discoveryTimer = setInterval(async () => {
    if (!state.running) return;
    await runDiscovery();
  }, DISCOVERY_INTERVAL);

  // Quality loop
  qualityTimer = setInterval(async () => {
    if (!state.running) return;
    const q = await checkLinkQuality(GATEWAY_IP);
    state.linkQuality = q;
    saveLinkQuality(q);
    emit('sensing.link.quality', q);
  }, QUALITY_INTERVAL);

  // Run immediately
  void runDiscovery();
  const q = await checkLinkQuality(GATEWAY_IP);
  state.linkQuality = q;
  saveLinkQuality(q);
}

export function stopAgent(): void {
  if (!state.running) return;
  state.running = false;
  if (trafficTimer) { clearInterval(trafficTimer); trafficTimer = null; }
  if (discoveryTimer) { clearInterval(discoveryTimer); discoveryTimer = null; }
  if (qualityTimer) { clearInterval(qualityTimer); qualityTimer = null; }
  emit('sensing.stopped', { eventCount: state.eventCount });
}

async function runDiscovery(): Promise<void> {
  const arpDevices = await discoverArp();
  const now = new Date().toISOString();

  const seenIps = new Set<string>();

  for (const d of arpDevices) {
    if (!d.ip || d.ip.startsWith('127.')) continue;
    seenIps.add(d.ip);

    const existing = state.devices.get(d.ip);
    const device: DiscoveredDevice = {
      ip: d.ip,
      mac: d.mac ?? existing?.mac ?? null,
      hostname: existing?.hostname ?? null,
      vendor: d.vendor ?? existing?.vendor ?? null,
      discoveredVia: d.discoveredVia,
      firstSeen: existing?.firstSeen ?? now,
      lastSeen: now,
      status: 'online',
      dataAccuracy: 'presence-only',
    };

    // Async hostname resolution (don't block)
    if (!device.hostname) {
      resolveHostname(d.ip).then((h) => {
        if (h && state.devices.has(d.ip)) {
          const cur = state.devices.get(d.ip)!;
          state.devices.set(d.ip, { ...cur, hostname: h });
        }
      }).catch(() => {});
    }

    const eventType = upsertDevice(device);
    state.devices.set(d.ip, device);

    if (eventType === 'joined') {
      emit('sensing.device.joined', { ip: d.ip, mac: d.mac, vendor: d.vendor, source: 'arp' });
    } else if (eventType === 'returned') {
      emit('sensing.device.returned', { ip: d.ip, mac: d.mac, vendor: d.vendor });
    }
  }

  // Mark devices not seen as offline
  for (const [ip, dev] of state.devices) {
    if (!seenIps.has(ip) && dev.status === 'online') {
      const updated = { ...dev, status: 'offline' as const };
      state.devices.set(ip, updated);
      markDeviceOffline(ip);
      emit('sensing.device.left', { ip, mac: dev.mac, vendor: dev.vendor });
    }
  }
}
