import http from 'http';
import { ssdpDiscover } from './ssdp.js';
import type { HisenseTV, SsdpDeviceInfo } from '../types.js';

// SSDP search targets used by Hisense VIDAA smart TVs
const VIDAA_SEARCH_TARGETS = [
  'urn:vidaa:device:1',
  'urn:dial-multiscreen-org:service:dial:1',
  'urn:schemas-upnp-org:device:MediaRenderer:1',
];

const HISENSE_SIGNATURES = [
  'hisense', 'vidaa', 'hicast', 'rtc_hi_', 'hi_smart',
];

function isHisenseDevice(info: SsdpDeviceInfo, raw: string): boolean {
  const haystack = [
    info.manufacturer, info.friendlyName, info.modelName,
    info.modelNumber, info.server, raw,
  ].join(' ').toLowerCase();

  return HISENSE_SIGNATURES.some((sig) => haystack.includes(sig));
}

export async function discoverHisenseTVs(): Promise<HisenseTV[]> {
  const tvMap = new Map<string, HisenseTV>();

  // Run all SSDP searches in parallel
  const allResponses = await Promise.all(
    VIDAA_SEARCH_TARGETS.map((st) => ssdpDiscover(st, 6000))
  ).then((arrays) => arrays.flat());

  for (const resp of allResponses) {
    if (tvMap.has(resp.ip)) continue;

    const location = resp.parsed['location'];
    let deviceInfo: SsdpDeviceInfo = {
      location: location ?? null,
      server: resp.parsed['server'] ?? null,
      usn: resp.parsed['usn'] ?? null,
      st: resp.parsed['st'] ?? null,
      deviceType: null, friendlyName: null, manufacturer: null,
      modelName: null, modelNumber: null, serialNumber: null, udn: null,
    };

    if (location) {
      const fetched = await fetchXmlDescription(location);
      if (fetched) deviceInfo = { ...deviceInfo, ...fetched };
    }

    if (!isHisenseDevice(deviceInfo, resp.raw)) continue;

    const st = resp.parsed['st'] ?? '';
    const detectionMethod: HisenseTV['detectionMethod'] = [];
    if (st.includes('vidaa')) detectionMethod.push('ssdp-vidaa');
    else if (st.includes('dial')) detectionMethod.push('ssdp-upnp');
    else detectionMethod.push('ssdp-upnp');

    // Check DIAL port 8008 for apps
    const dialApps = await fetchDialApps(resp.ip);
    if (dialApps.length > 0 && !detectionMethod.includes('ssdp-upnp')) {
      detectionMethod.push('dial');
    }

    // Check port 8080 (Hisense TV HTTP API)
    const hasHisenseApi = await checkHisensePort(resp.ip);
    if (hasHisenseApi) detectionMethod.push('port-8080');

    tvMap.set(resp.ip, {
      ip: resp.ip,
      friendlyName: deviceInfo.friendlyName,
      modelName: deviceInfo.modelName,
      serialNumber: deviceInfo.serialNumber,
      firmwareVersion: null,
      vidaaVersion: extractVidaaVersion(deviceInfo),
      dialApps,
      ssdpInfo: deviceInfo,
      detectionMethod,
    });
  }

  return Array.from(tvMap.values());
}

async function fetchXmlDescription(url: string): Promise<Partial<SsdpDeviceInfo> | null> {
  return new Promise((resolve) => {
    let parsed: URL;
    try { parsed = new URL(url); } catch { return resolve(null); }

    const req = http.get(
      { hostname: parsed.hostname, port: parseInt(parsed.port || '80', 10), path: parsed.pathname + parsed.search, timeout: 3000 },
      (res) => {
        let body = '';
        res.on('data', (c: Buffer) => { body += c.toString(); });
        res.on('end', () => {
          const extract = (tag: string) => {
            const m = body.match(new RegExp(`<${tag}[^>]*>([^<]+)<\/${tag}>`, 'i'));
            return m ? m[1].trim() : null;
          };
          resolve({
            deviceType: extract('deviceType'),
            friendlyName: extract('friendlyName'),
            manufacturer: extract('manufacturer'),
            modelName: extract('modelName'),
            modelNumber: extract('modelNumber'),
            serialNumber: extract('serialNumber'),
            udn: extract('UDN'),
          });
        });
      }
    );
    req.on('error', () => resolve(null));
    req.on('timeout', () => { req.destroy(); resolve(null); });
  });
}

async function fetchDialApps(ip: string): Promise<string[]> {
  return new Promise((resolve) => {
    const req = http.get(
      { hostname: ip, port: 8008, path: '/apps', timeout: 2000 },
      (res) => {
        let body = '';
        res.on('data', (c: Buffer) => { body += c.toString(); });
        res.on('end', () => {
          const apps: string[] = [];
          const matches = body.matchAll(/<name>([^<]+)<\/name>/g);
          for (const m of matches) apps.push(m[1]);
          resolve(apps);
        });
      }
    );
    req.on('error', () => resolve([]));
    req.on('timeout', () => { req.destroy(); resolve([]); });
  });
}

async function checkHisensePort(ip: string): Promise<boolean> {
  return new Promise((resolve) => {
    const req = http.get(
      { hostname: ip, port: 8080, path: '/', timeout: 2000 },
      (res) => {
        res.resume();
        resolve(res.statusCode !== undefined);
      }
    );
    req.on('error', () => resolve(false));
    req.on('timeout', () => { req.destroy(); resolve(false); });
  });
}

function extractVidaaVersion(info: SsdpDeviceInfo): string | null {
  const haystack = [info.server, info.modelName, info.modelNumber].join(' ');
  const m = haystack.match(/vidaa[^0-9]*(\d+[\d.]*)/i);
  return m ? m[1] : null;
}
