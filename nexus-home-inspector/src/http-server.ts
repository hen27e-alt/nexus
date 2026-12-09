import 'dotenv/config';
import http from 'http';
import crypto from 'crypto';
import { getLocalNetworkInterfaces, subnetHosts, getArpTable } from './discovery/network.js';
import { pingSweep } from './discovery/arp.js';
import { discoverAllSsdpDevices } from './discovery/ssdp.js';
import { discoverHisenseTVs } from './discovery/hisense.js';
import { scanPorts } from './discovery/port-scanner.js';
import { runDiagnostics } from './diagnostics/index.js';
import { buildReport, formatReportText } from './reporting/index.js';
import type { DiscoveredDevice } from './types.js';

const VERSION = '0.1.0';
const PORT = parseInt(process.env.HOME_INSPECTOR_PORT ?? '8800', 10);
const BIND = '127.0.0.1';
const BEARER_TOKEN = process.env.NEXUS_ENGINE_SECRET_HOME_INSPECTOR ?? '';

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

async function runScan(jobType: string, payload: Record<string, unknown>): Promise<unknown> {
  const interfaces = getLocalNetworkInterfaces();

  switch (jobType) {
    case 'network.overview':
      return { interfaces };

    case 'network.discover': {
      const subnet = (payload.subnet as string | undefined) ?? interfaces[0]?.subnet;
      if (!subnet) throw new Error('No local subnet found');
      const hosts = subnetHosts(subnet);
      const [pingResults, arpTable, ssdpDevices] = await Promise.all([
        pingSweep(hosts),
        getArpTable(),
        discoverAllSsdpDevices(),
      ]);
      const aliveIps = new Set<string>([
        ...pingResults.filter((r) => r.alive).map((r) => r.ip),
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
        devices.push({
          ip, mac,
          hostname: ssdpInfo?.friendlyName ?? null,
          vendor: ssdpInfo?.manufacturer ?? null,
          openPorts: [], services: [],
          discoveredVia, ssdpInfo,
          responseTimeMs: ping?.latencyMs ?? null,
        });
      }
      return { subnet, deviceCount: devices.length, devices };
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
        devices.push({
          ip, mac,
          hostname: ssdpInfo?.friendlyName ?? null,
          vendor: ssdpInfo?.manufacturer ?? null,
          openPorts: [], services: [],
          discoveredVia, ssdpInfo,
          responseTimeMs: ping?.latencyMs ?? null,
        });
      }
      const report = buildReport({
        interfaces, devices, hisenseTVs, diagnostics: [],
        scanDurationMs: Date.now() - scanStart,
      });
      return { report, text: formatReportText(report) };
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

    default:
      throw new Error(`Unknown job type: ${jobType}`);
  }
}

const server = http.createServer(async (req, res) => {
  const url = new URL(req.url ?? '/', `http://${BIND}:${PORT}`);
  const path = url.pathname;

  if (req.method === 'GET' && path === '/health') {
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

  if (req.method === 'GET' && path === '/capabilities') {
    return sendJson(res, 200, {
      engineId: 'home-inspector',
      capabilities: [
        { id: 'network.overview', displayName: 'Network Overview', supported: true },
        { id: 'network.discover', displayName: 'Device Discovery', supported: true },
        { id: 'network.hisense', displayName: 'Hisense TV Discovery', supported: true },
        { id: 'network.report', displayName: 'Full Network Report', supported: true },
        { id: 'device.inspect', displayName: 'Device Port Scan', supported: true },
        { id: 'device.diagnose', displayName: 'Device Diagnostics', supported: true },
      ],
    });
  }

  if (req.method === 'POST' && path === '/jobs') {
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

  const jobMatch = /^\/jobs\/([0-9a-f-]{36})$/.exec(path);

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

  return sendJson(res, 404, { error: `No route: ${req.method} ${path}` });
});

if (!BEARER_TOKEN) {
  console.error('[home-inspector] FATAL: NEXUS_ENGINE_SECRET_HOME_INSPECTOR is not set');
  process.exit(1);
}

server.listen(PORT, BIND, () => {
  console.log(`[home-inspector] HTTP API → http://${BIND}:${PORT}`);
  console.log(`[home-inspector] Auth: token set ✓`);
});

server.on('error', (err) => {
  console.error('[home-inspector] Server error:', err.message);
  process.exit(1);
});
