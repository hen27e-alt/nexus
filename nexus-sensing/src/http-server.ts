import http from 'http';
import { startAgent, stopAgent, state, setEventCallback } from './agent.js';
import { getRecentTraffic, getRecentLinkQuality, getRecentEvents, getAllDevices } from './store.js';

const PORT = parseInt(process.env.SENSING_PORT ?? '8900', 10);
const HOST = process.env.SENSING_HOST ?? '127.0.0.1';
const NEXUS_URL = process.env.NEXUS_API_URL ?? 'http://127.0.0.1:7700';
const NEXUS_SECRET = process.env.NEXUS_ENGINE_SECRET_SENSING ?? '';

setEventCallback(async (type, payload) => {
  if (!NEXUS_SECRET) return;
  try {
    const body = JSON.stringify({ type, payload });
    const req = http.request(`${NEXUS_URL}/api/v1/sensing/ingest`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'Content-Length': Buffer.byteLength(body),
        'Authorization': `Bearer ${NEXUS_SECRET}`,
      },
    });
    req.on('error', () => {});
    req.write(body);
    req.end();
  } catch { /* fire and forget */ }
});

function json(res: http.ServerResponse, status: number, data: unknown) {
  const body = JSON.stringify(data);
  res.writeHead(status, { 'Content-Type': 'application/json' });
  res.end(body);
}

const server = http.createServer((req, res) => {
  const url = new URL(req.url ?? '/', `http://${HOST}:${PORT}`);
  const path = url.pathname;
  const method = req.method ?? 'GET';

  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type, Authorization');
  if (method === 'OPTIONS') { res.writeHead(204); res.end(); return; }

  if (path === '/health' && method === 'GET') {
    return json(res, 200, {
      status: 'ok',
      service: 'nexus-sensing',
      version: '0.1.0',
      running: state.running,
      uptime: Math.floor(process.uptime()),
    });
  }

  if (path === '/capabilities' && method === 'GET') {
    return json(res, 200, {
      engine: 'nexus-sensing',
      version: '0.1.0',
      tools: ['sensing_status', 'sensing_start', 'sensing_stop', 'sensing_devices', 'sensing_traffic', 'sensing_events'],
    });
  }

  if (path === '/status' && method === 'GET') {
    return json(res, 200, {
      running: state.running,
      startedAt: state.startedAt,
      eventCount: state.eventCount,
      interfaces: state.interfaces,
      deviceCount: state.devices.size,
      linkQuality: state.linkQuality,
      intervals: {
        trafficMs: state.trafficIntervalMs,
        discoveryMs: state.discoveryIntervalMs,
        qualityMs: state.qualityIntervalMs,
      },
    });
  }

  if (path === '/start' && method === 'POST') {
    startAgent().catch(console.error);
    return json(res, 200, { ok: true, running: true });
  }

  if (path === '/stop' && method === 'POST') {
    stopAgent();
    return json(res, 200, { ok: true, running: false });
  }

  if (path === '/devices' && method === 'GET') {
    const devices = getAllDevices();
    return json(res, 200, { devices, count: devices.length, source: 'arp' });
  }

  if (path === '/traffic' && method === 'GET') {
    const iface = url.searchParams.get('interface');
    const limit = parseInt(url.searchParams.get('limit') ?? '60', 10);
    if (!iface) {
      const all: Record<string, unknown> = {};
      for (const i of state.interfaces) {
        all[i.name] = getRecentTraffic(i.name, limit);
      }
      return json(res, 200, { traffic: all, source: 'host-interface' });
    }
    return json(res, 200, { interface: iface, samples: getRecentTraffic(iface, limit), source: 'host-interface' });
  }

  if (path === '/events' && method === 'GET') {
    const limit = parseInt(url.searchParams.get('limit') ?? '50', 10);
    return json(res, 200, { events: getRecentEvents(limit) });
  }

  if (path === '/link-quality' && method === 'GET') {
    return json(res, 200, { history: getRecentLinkQuality(30), current: state.linkQuality });
  }

  // NEXUS engine contract: POST /jobs
  if (path === '/jobs' && method === 'POST') {
    let body = '';
    req.on('data', (c) => { body += c; });
    req.on('end', () => {
      try {
        const job = JSON.parse(body);
        const jobId = `sensing-${Date.now()}`;
        if (job.type === 'sensing.start') startAgent().catch(console.error);
        else if (job.type === 'sensing.stop') stopAgent();
        return json(res, 202, { jobId, status: 'accepted' });
      } catch {
        return json(res, 400, { error: 'invalid_body' });
      }
    });
    return;
  }

  return json(res, 404, { error: 'not_found' });
});

server.listen(PORT, HOST, () => {
  console.log(`[nexus-sensing] HTTP API → http://${HOST}:${PORT}`);
  console.log(`[nexus-sensing] Auth: ${NEXUS_SECRET ? 'token set ✓' : 'no token (local only)'}`);
  startAgent().catch(console.error);
});
