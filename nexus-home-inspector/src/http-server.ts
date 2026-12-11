import 'dotenv/config';
import http from 'http';
import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { getLocalNetworkInterfaces, subnetHosts, getArpTable } from './discovery/network.js';
import { pingSweep } from './discovery/arp.js';
import { discoverAllSsdpDevices } from './discovery/ssdp.js';
import { discoverHisenseTVs } from './discovery/hisense.js';
import { scanPorts } from './discovery/port-scanner.js';
import { runDiagnostics } from './diagnostics/index.js';
import { buildReport, formatReportText } from './reporting/index.js';
import { lookupVendor } from './discovery/vendor.js';
import { fingerprint } from './discovery/fingerprint.js';
import type { DiscoveredDevice } from './types.js';

const VERSION = '0.1.0';
const PORT = parseInt(process.env.HOME_INSPECTOR_PORT ?? '8800', 10);
const BIND = '127.0.0.1';
const BEARER_TOKEN = process.env.NEXUS_ENGINE_SECRET_HOME_INSPECTOR ?? '';

// Room assignments persisted to file so they survive restarts
const ROOMS_FILE = path.join(process.env.PROGRAMDATA ?? 'C:\\ProgramData', 'NEXUS', 'home-inspector-rooms.json');
const roomAssignments = new Map<string, string>(); // ip → room name

function loadRooms(): void {
  try {
    if (fs.existsSync(ROOMS_FILE)) {
      const data = JSON.parse(fs.readFileSync(ROOMS_FILE, 'utf8')) as Record<string, string>;
      for (const [ip, room] of Object.entries(data)) roomAssignments.set(ip, room);
    }
  } catch { /* ignore */ }
}

function saveRooms(): void {
  try {
    const dir = path.dirname(ROOMS_FILE);
    if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(ROOMS_FILE, JSON.stringify(Object.fromEntries(roomAssignments), null, 2));
  } catch { /* ignore */ }
}

loadRooms();

interface Job {
  status: 'running' | 'completed' | 'failed' | 'cancelled';
  result?: unknown;
  error?: string;
  startedAt: string;
  jobType: string;
}

const jobs = new Map<string, Job>();

function sendJson(res: http.ServerResponse, status: number, body: unknown): void {
  const payload = JSON.stringify(body);
  res.writeHead(status, {
    'Content-Type': 'application/json',
    'Content-Length': Buffer.byteLength(payload),
    'Access-Control-Allow-Origin': '*',
  });
  res.end(payload);
}

function authenticate(req: http.IncomingMessage): boolean {
  if (!BEARER_TOKEN) return false;
  const auth = req.headers['authorization'] ?? '';
  if (!auth.startsWith('Bearer ')) return false;
  const token = auth.slice(7);
  try {
    const a = Buffer.alloc(Buffer.byteLength(BEARER_TOKEN), BEARER_TOKEN);
    const b = Buffer.alloc(Buffer.byteLength(BEARER_TOKEN));
    Buffer.from(token).copy(b);
    return crypto.timingSafeEqual(a, b);
  } catch {
    return false;
  }
}

async function readBody(req: http.IncomingMessage): Promise<string> {
  return new Promise((resolve, reject) => {
    const chunks: Buffer[] = [];
    req.on('data', (c: Buffer) => chunks.push(c));
    req.on('end', () => resolve(Buffer.concat(chunks).toString()));
    req.on('error', reject);
  });
}

function detectGateway(): string | null {
  // Try to find gateway from ARP/routing — on Windows we use env hint or default
  return process.env.HOME_NETWORK_GATEWAY ?? '192.168.7.1';
}

function buildDevice(params: {
  ip: string;
  mac: string | null;
  ssdpInfo: (ReturnType<typeof discoverAllSsdpDevices> extends Promise<Map<string, infer V>> ? V : never) | undefined;
  pingResult: { alive: boolean; latencyMs: number | null } | undefined;
  discoveredVia: DiscoveredDevice['discoveredVia'];
  gatewayIp: string | null;
}): DiscoveredDevice {
  const { ip, mac, ssdpInfo, pingResult, discoveredVia, gatewayIp } = params;
  const vendor = mac ? lookupVendor(mac) : (ssdpInfo?.manufacturer ?? null);
  const fp = fingerprint({
    ip, mac, vendor,
    ssdp: ssdpInfo,
    openPorts: [],
    gatewayIp: gatewayIp ?? undefined,
  });
  return {
    ip, mac,
    hostname: ssdpInfo?.friendlyName ?? null,
    vendor,
    openPorts: [],
    services: [],
    discoveredVia,
    ssdpInfo,
    responseTimeMs: pingResult?.latencyMs ?? null,
    deviceType: fp.deviceType,
    isInfrastructure: fp.isInfrastructure,
    deviceLabel: fp.label,
    room: roomAssignments.get(ip) ?? null,
    confidence: fp.confidence,
  };
}

async function runScan(jobType: string, payload: Record<string, unknown>): Promise<unknown> {
  const interfaces = getLocalNetworkInterfaces();
  const gatewayIp = detectGateway();

  switch (jobType) {
    case 'network.overview':
      return {
        interfaces,
        gateway: gatewayIp,
        rooms: Object.fromEntries(roomAssignments),
      };

    case 'network.discover': {
      const subnet = (payload.subnet as string | undefined) ?? interfaces[0]?.subnet;
      if (!subnet) throw new Error('No local subnet found');
      const hosts = subnetHosts(subnet);
      const [pingResults, arpTable, ssdpDevices] = await Promise.all([
        pingSweep(hosts),
        getArpTable(),
        discoverAllSsdpDevices(),
      ]);

      // Also include gateway even if not in subnet hosts
      if (gatewayIp) {
        const gwPing = pingResults.find((r) => r.ip === gatewayIp);
        if (!gwPing) {
          const { pingHost } = await import('./discovery/arp.js');
          const result = await pingHost(gatewayIp);
          pingResults.push(result);
        }
      }

      const aliveIps = new Set<string>([
        ...pingResults.filter((r) => r.alive).map((r) => r.ip),
        ...arpTable.keys(),
        ...ssdpDevices.keys(),
      ]);

      const devices: DiscoveredDevice[] = [];
      for (const ip of aliveIps) {
        const ping = pingResults.find((r) => r.ip === ip);
        const mac = arpTable.get(ip) ?? null;
        const ssdpInfo = ssdpDevices.get(ip);
        const discoveredVia: DiscoveredDevice['discoveredVia'] = [];
        if (ping?.alive) discoveredVia.push('ping');
        if (arpTable.has(ip)) discoveredVia.push('arp');
        if (ssdpDevices.has(ip)) discoveredVia.push('ssdp');
        devices.push(buildDevice({ ip, mac, ssdpInfo, pingResult: ping, discoveredVia, gatewayIp }));
      }

      // Sort: infrastructure first, then by IP
      devices.sort((a, b) => {
        if (a.isInfrastructure && !b.isInfrastructure) return -1;
        if (!a.isInfrastructure && b.isInfrastructure) return 1;
        return a.ip.localeCompare(b.ip, undefined, { numeric: true });
      });

      return { subnet, gateway: gatewayIp, deviceCount: devices.length, devices };
    }

    case 'network.hisense': {
      const tvs = await discoverHisenseTVs();
      return { found: tvs.length, tvs };
    }

    case 'network.report': {
      const subnet = interfaces[0]?.subnet;
      if (!subnet) throw new Error('No local subnet found');
      const scanStart = Date.now();
      const hosts = subnetHosts(subnet);
      const [pingResults, arpTable, ssdpDevices, hisenseTVs] = await Promise.all([
        pingSweep(hosts), getArpTable(), discoverAllSsdpDevices(), discoverHisenseTVs(),
      ]);
      const aliveIps = new Set<string>([
        ...pingResults.filter((r) => r.alive).map((r) => r.ip),
        ...arpTable.keys(),
        ...ssdpDevices.keys(),
      ]);
      const devices: DiscoveredDevice[] = [];
      for (const ip of aliveIps) {
        const ping = pingResults.find((r) => r.ip === ip);
        const mac = arpTable.get(ip) ?? null;
        const ssdpInfo = ssdpDevices.get(ip);
        const discoveredVia: DiscoveredDevice['discoveredVia'] = [];
        if (ping?.alive) discoveredVia.push('ping');
        if (arpTable.has(ip)) discoveredVia.push('arp');
        if (ssdpDevices.has(ip)) discoveredVia.push('ssdp');
        devices.push(buildDevice({ ip, mac, ssdpInfo, pingResult: ping, discoveredVia, gatewayIp }));
      }
      devices.sort((a, b) => {
        if (a.isInfrastructure && !b.isInfrastructure) return -1;
        if (!a.isInfrastructure && b.isInfrastructure) return 1;
        return a.ip.localeCompare(b.ip, undefined, { numeric: true });
      });
      const report = buildReport({ interfaces, devices, hisenseTVs, diagnostics: [], scanDurationMs: Date.now() - scanStart });
      return { gateway: gatewayIp, report, text: formatReportText(report) };
    }

    case 'device.inspect': {
      const ip = payload.ip as string;
      if (!ip) throw new Error('ip is required');
      const services = await scanPorts(ip);
      return { ip, serviceCount: services.length, services };
    }

    case 'device.diagnose': {
      const ip = payload.ip as string;
      if (!ip) throw new Error('ip is required');
      return runDiagnostics(ip, (payload.includeTraceroute as boolean | undefined) ?? false);
    }

    case 'room.assign': {
      const ip = payload.ip as string;
      const room = payload.room as string;
      if (!ip) throw new Error('ip is required');
      if (!room) {
        roomAssignments.delete(ip);
      } else {
        roomAssignments.set(ip, room);
      }
      saveRooms();
      return { ip, room: room || null, assignments: Object.fromEntries(roomAssignments) };
    }

    default:
      throw new Error(`Unknown job type: ${jobType}`);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${BIND}:${PORT}`);
  const path2 = url.pathname;

  if (req.method === 'GET' && path2 === '/health') {
    return sendJson(res, 200, {
      status: 'ok',
      version: VERSION,
      engine: 'home-inspector',
      uptime: Math.round(process.uptime()),
    });
  }

  if (!authenticate(req)) {
    return sendJson(res, 401, { error: 'Unauthorized' });
  }

  if (req.method === 'GET' && path2 === '/capabilities') {
    return sendJson(res, 200, {
      engineId: 'home-inspector',
      capabilities: [
        { id: 'network.overview', displayName: 'Network Overview', supported: true },
        { id: 'network.discover', displayName: 'Device Discovery', supported: true },
        { id: 'network.hisense', displayName: 'Hisense TV Discovery', supported: true },
        { id: 'network.report', displayName: 'Full Network Report', supported: true },
        { id: 'device.inspect', displayName: 'Device Port Scan', supported: true },
        { id: 'device.diagnose', displayName: 'Device Diagnostics', supported: true },
        { id: 'room.assign', displayName: 'Assign Device to Room', supported: true },
      ],
    });
  }

  // Room assignments direct API
  if (req.method === 'GET' && path2 === '/rooms') {
    return sendJson(res, 200, { assignments: Object.fromEntries(roomAssignments) });
  }

  if (req.method === 'PUT' && path2 === '/rooms') {
    let body: Record<string, unknown>;
    try { body = JSON.parse(await readBody(req)) as Record<string, unknown>; }
    catch { return sendJson(res, 400, { error: 'Invalid JSON' }); }
    const ip = body.ip as string;
    const room = body.room as string | undefined;
    if (!ip) return sendJson(res, 400, { error: 'ip required' });
    if (!room) roomAssignments.delete(ip); else roomAssignments.set(ip, room);
    saveRooms();
    return sendJson(res, 200, { ip, room: room ?? null });
  }

  if (req.method === 'POST' && path2 === '/jobs') {
    let body: Record<string, unknown>;
    try {
      body = JSON.parse(await readBody(req)) as Record<string, unknown>;
    } catch {
      return sendJson(res, 400, { error: 'Invalid JSON body' });
    }
    const jobType = body.jobType as string;
    const payload = (body.payload ?? {}) as Record<string, unknown>;
    if (!jobType) return sendJson(res, 400, { error: 'jobType is required' });

    const jobId = crypto.randomUUID();
    jobs.set(jobId, { status: 'running', startedAt: new Date().toISOString(), jobType });

    runScan(jobType, payload).then((result) => {
      const j = jobs.get(jobId);
      if (j) jobs.set(jobId, { ...j, status: 'completed', result });
    }).catch((err: unknown) => {
      const j = jobs.get(jobId);
      if (j) jobs.set(jobId, { ...j, status: 'failed', error: err instanceof Error ? err.message : String(err) });
    });

    return sendJson(res, 202, { engineJobId: jobId, status: 'running' });
  }

  const jobMatch = /^\/jobs\/([0-9a-f-]{36})$/.exec(path2);

  if (req.method === 'GET' && jobMatch) {
    const job = jobs.get(jobMatch[1]);
    if (!job) return sendJson(res, 404, { error: 'Job not found' });
    return sendJson(res, 200, {
      engineJobId: jobMatch[1],
      status: job.status,
      progress: job.status === 'completed' ? 100 : job.status === 'running' ? 50 : null,
      progressMessage: job.status === 'running' ? 'Scanning network...' : null,
      resultRef: job.status === 'completed' ? JSON.stringify(job.result) : null,
      errorCode: job.status === 'failed' ? 'SCAN_ERROR' : null,
      errorMessage: job.error ?? null,
    });
  }

  if (req.method === 'DELETE' && jobMatch) {
    const job = jobs.get(jobMatch[1]);
    if (!job) return sendJson(res, 404, { error: 'Job not found' });
    jobs.set(jobMatch[1], { ...job, status: 'cancelled' });
    return sendJson(res, 200, { engineJobId: jobMatch[1], status: 'cancelled' });
  }

  // POST /wake — Wake-on-LAN
  if (req.method === 'POST' && path2 === '/wake') {
    const payload = JSON.parse(await readBody(req)) as Record<string, unknown>;
    const mac = (payload.mac as string | undefined)?.trim();
    if (!mac || !/^([0-9A-Fa-f]{2}[:-]){5}[0-9A-Fa-f]{2}$/.test(mac)) {
      return sendJson(res, 400, { error: 'Invalid MAC address' });
    }
    try {
      await sendWoL(mac);
      return sendJson(res, 200, { ok: true, mac, message: `Magic packet sent to ${mac}` });
    } catch (err: any) {
      return sendJson(res, 500, { error: err.message });
    }
  }

  // POST /ping — single ping check
  if (req.method === 'POST' && path2 === '/ping') {
    const payload = JSON.parse(await readBody(req)) as Record<string, unknown>;
    const ip = (payload.ip as string | undefined)?.trim();
    if (!ip) return sendJson(res, 400, { error: 'ip required' });
    const { exec } = await import('child_process');
    const alive = await new Promise<boolean>((resolve) => {
      exec(`ping -n 1 -w 500 ${ip}`, (err) => resolve(!err));
    });
    return sendJson(res, 200, { ip, alive });
  }

  return sendJson(res, 404, { error: `No route: ${req.method} ${path2}` });
});

async function sendWoL(mac: string): Promise<void> {
  const { createSocket } = await import('dgram');
  const hex = mac.replace(/[:-]/g, '');
  const macBytes = Buffer.from(hex, 'hex');
  const magic = Buffer.alloc(102);
  magic.fill(0xff, 0, 6);
  for (let i = 1; i <= 16; i++) macBytes.copy(magic, i * 6);
  await new Promise<void>((resolve, reject) => {
    const sock = createSocket('udp4');
    sock.once('error', reject);
    sock.bind(() => {
      sock.setBroadcast(true);
      sock.send(magic, 0, magic.length, 9, '255.255.255.255', (err) => {
        sock.close();
        if (err) reject(err); else resolve();
      });
    });
  });
}

if (!BEARER_TOKEN) {
  console.error('[home-inspector] FATAL: NEXUS_ENGINE_SECRET_HOME_INSPECTOR is not set');
  process.exit(1);
}

server.listen(PORT, BIND, () => {
  console.log(`[home-inspector] HTTP API → http://${BIND}:${PORT}`);
  console.log(`[home-inspector] Auth: token set ✓`);
});

server.on('error', (err) => {
  console.error('[home-inspector] Server error:', (err as Error).message);
  process.exit(1);
});
