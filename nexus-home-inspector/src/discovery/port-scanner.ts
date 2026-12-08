import net from 'net';
import type { ServiceInfo } from '../types.js';

const SCAN_TIMEOUT_MS = parseInt(process.env.INSPECTOR_SCAN_TIMEOUT_MS ?? '2000', 10);
const DEFAULT_CONCURRENCY = parseInt(process.env.INSPECTOR_PORT_CONCURRENCY ?? '50', 10);

// Well-known ports relevant for home network devices
export const HOME_DEVICE_PORTS = [
  21,   // FTP
  22,   // SSH
  23,   // Telnet
  25,   // SMTP
  53,   // DNS
  80,   // HTTP
  443,  // HTTPS
  554,  // RTSP (cameras, media)
  1900, // SSDP/UPnP
  5000, // UPnP / some smart devices
  7000, // AirPlay
  8008, // Google Cast
  8080, // HTTP alt (Hisense TV)
  8443, // HTTPS alt
  9000, // Various smart TV APIs
  9080, // Various smart devices
  49152, // UPnP dynamic
];

export async function checkPort(ip: string, port: number): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let resolved = false;

    const done = (open: boolean) => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve(open);
      }
    };

    socket.setTimeout(SCAN_TIMEOUT_MS);
    socket.once('connect', () => done(true));
    socket.once('timeout', () => done(false));
    socket.once('error', () => done(false));
    socket.connect(port, ip);
  });
}

export async function grabBanner(ip: string, port: number): Promise<string | null> {
  return new Promise((resolve) => {
    const socket = new net.Socket();
    let banner = '';
    let resolved = false;

    const done = (result: string | null) => {
      if (!resolved) {
        resolved = true;
        socket.destroy();
        resolve(result);
      }
    };

    socket.setTimeout(1500);
    socket.once('connect', () => {
      // Send HTTP HEAD for port 80/8080/8008/8443/443
      if ([80, 8080, 8008, 443, 8443].includes(port)) {
        socket.write(`HEAD / HTTP/1.0\r\nHost: ${ip}\r\n\r\n`);
      }
    });
    socket.on('data', (data) => {
      banner += data.toString('utf8', 0, Math.min(data.length, 512));
      if (banner.length >= 256) done(banner.trim().substring(0, 256));
    });
    socket.once('timeout', () => done(banner.trim() || null));
    socket.once('error', () => done(null));
    socket.once('close', () => done(banner.trim() || null));
    socket.connect(port, ip);
  });
}

function inferService(port: number, banner: string | null): string | null {
  const knownServices: Record<number, string> = {
    21: 'ftp', 22: 'ssh', 23: 'telnet', 25: 'smtp', 53: 'dns',
    80: 'http', 443: 'https', 554: 'rtsp', 1900: 'upnp', 5000: 'upnp',
    7000: 'airplay', 8008: 'chromecast', 8080: 'http-alt', 8443: 'https-alt',
    9000: 'smart-tv', 9080: 'smart-device',
  };
  if (knownServices[port]) return knownServices[port];
  if (banner?.includes('HTTP')) return 'http';
  if (banner?.startsWith('SSH')) return 'ssh';
  return null;
}

export async function scanPorts(
  ip: string,
  ports: number[] = HOME_DEVICE_PORTS,
  concurrency = DEFAULT_CONCURRENCY
): Promise<ServiceInfo[]> {
  const openPorts: number[] = [];

  for (let i = 0; i < ports.length; i += concurrency) {
    const batch = ports.slice(i, i + concurrency);
    const results = await Promise.all(
      batch.map(async (port) => ({ port, open: await checkPort(ip, port) }))
    );
    openPorts.push(...results.filter((r) => r.open).map((r) => r.port));
  }

  const services: ServiceInfo[] = await Promise.all(
    openPorts.map(async (port) => {
      const banner = await grabBanner(ip, port);
      return {
        port,
        protocol: 'tcp' as const,
        banner: banner?.substring(0, 128) ?? null,
        service: inferService(port, banner),
      };
    })
  );

  return services;
}
