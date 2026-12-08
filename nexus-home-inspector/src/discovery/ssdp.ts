import dgram from 'dgram';
import http from 'http';
import { URL } from 'url';
import type { SsdpDeviceInfo } from '../types.js';

const SSDP_ADDR = '239.255.255.250';
const SSDP_PORT = 1900;
const DISCOVERY_TIMEOUT_MS = 5000;

const MSEARCH_TEMPLATE = (st: string) =>
  `M-SEARCH * HTTP/1.1\r\nHOST: ${SSDP_ADDR}:${SSDP_PORT}\r\nMAN: "ssdp:discover"\r\nMX: 3\r\nST: ${st}\r\n\r\n`;

export interface SsdpResponse {
  ip: string;
  raw: string;
  parsed: Record<string, string>;
}

export async function ssdpDiscover(
  searchTarget = 'ssdp:all',
  timeoutMs = DISCOVERY_TIMEOUT_MS
): Promise<SsdpResponse[]> {
  return new Promise((resolve) => {
    const socket = dgram.createSocket({ type: 'udp4', reuseAddr: true });
    const responses: SsdpResponse[] = [];
    const seen = new Set<string>();

    socket.on('error', () => {
      socket.close();
      resolve(responses);
    });

    socket.on('message', (msg, rinfo) => {
      const raw = msg.toString('utf8');
      const key = `${rinfo.address}:${raw.substring(0, 100)}`;
      if (seen.has(key)) return;
      seen.add(key);

      const parsed = parseSsdpHeaders(raw);
      responses.push({ ip: rinfo.address, raw, parsed });
    });

    socket.bind(0, () => {
      socket.setMulticastTTL(4);
      const msg = Buffer.from(MSEARCH_TEMPLATE(searchTarget));
      socket.send(msg, 0, msg.length, SSDP_PORT, SSDP_ADDR, (err) => {
        if (err) {
          socket.close();
          resolve(responses);
        }
      });
    });

    setTimeout(() => {
      try { socket.close(); } catch { /* ignore */ }
      resolve(responses);
    }, timeoutMs);
  });
}

function parseSsdpHeaders(raw: string): Record<string, string> {
  const headers: Record<string, string> = {};
  for (const line of raw.split('\r\n')) {
    const idx = line.indexOf(':');
    if (idx < 0) continue;
    const key = line.slice(0, idx).trim().toLowerCase();
    const value = line.slice(idx + 1).trim();
    if (key) headers[key] = value;
  }
  return headers;
}

export async function fetchDeviceDescription(locationUrl: string): Promise<SsdpDeviceInfo | null> {
  return new Promise((resolve) => {
    let url: URL;
    try {
      url = new URL(locationUrl);
    } catch {
      return resolve(null);
    }

    const req = http.get(
      { hostname: url.hostname, port: parseInt(url.port || '80', 10), path: url.pathname + url.search, timeout: 3000 },
      (res) => {
        let body = '';
        res.on('data', (chunk: Buffer) => { body += chunk.toString(); });
        res.on('end', () => resolve(parseDeviceXml(locationUrl, body)));
      }
    );
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

function parseDeviceXml(location: string, xml: string): SsdpDeviceInfo {
  const extract = (tag: string): string | null => {
    const m = xml.match(new RegExp(`<${tag}[^>]*>([^<]+)<\/${tag}>`, 'i'));
    return m ? m[1].trim() : null;
  };

  return {
    location,
    server: null,
    usn: null,
    st: null,
    deviceType: extract('deviceType'),
    friendlyName: extract('friendlyName'),
    manufacturer: extract('manufacturer'),
    modelName: extract('modelName'),
    modelNumber: extract('modelNumber'),
    serialNumber: extract('serialNumber'),
    udn: extract('UDN'),
  };
}

export async function discoverAllSsdpDevices(): Promise<Map<string, SsdpDeviceInfo>> {
  const responses = await ssdpDiscover('ssdp:all');
  const deviceMap = new Map<string, SsdpDeviceInfo>();

  for (const resp of responses) {
    const location = resp.parsed['location'];
    let info: SsdpDeviceInfo;

    if (location) {
      const fetched = await fetchDeviceDescription(location);
      info = fetched ?? {
        location,
        server: resp.parsed['server'] ?? null,
        usn: resp.parsed['usn'] ?? null,
        st: resp.parsed['st'] ?? null,
        deviceType: null, friendlyName: null, manufacturer: null,
        modelName: null, modelNumber: null, serialNumber: null, udn: null,
      };
    } else {
      info = {
        location: null,
        server: resp.parsed['server'] ?? null,
        usn: resp.parsed['usn'] ?? null,
        st: resp.parsed['st'] ?? null,
        deviceType: null, friendlyName: null, manufacturer: null,
        modelName: null, modelNumber: null, serialNumber: null, udn: null,
      };
    }

    if (!deviceMap.has(resp.ip)) {
      deviceMap.set(resp.ip, info);
    }
  }

  return deviceMap;
}
