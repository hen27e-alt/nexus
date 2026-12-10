import { execFile } from 'child_process';
import { promisify } from 'util';
import type { DiscoveredDevice } from '../types.js';

const execFileAsync = promisify(execFile);

// MAC OUI vendor lookup (first 3 octets, colon-separated uppercase)
const OUI: Record<string, string> = {
  'B0:92:4A': 'Tenda', 'C8:3A:35': 'Tenda', '00:26:4D': 'Tenda',
  'AC:67:B2': 'Hisense', '74:01:BB': 'Hisense', '28:76:10': 'Hisense',
  'D0:63:B4': 'Amino/ADB', '00:22:93': 'Amino/ADB', '00:14:46': 'Amino/ADB',
  'F4:DB:E6': 'Sagemcom', '5C:49:79': 'Sagemcom',
  'F8:FF:C2': 'Apple', '3C:22:FB': 'Apple', 'A4:83:E7': 'Apple',
  '50:DE:06': 'Samsung', 'F0:25:B7': 'Samsung',
};

function lookupVendor(mac: string | null): string | null {
  if (!mac) return null;
  const norm = mac.toUpperCase().replace(/-/g, ':');
  const prefix = norm.substring(0, 8);
  return OUI[prefix] ?? null;
}

export async function discoverArp(): Promise<DiscoveredDevice[]> {
  const now = new Date().toISOString();

  if (process.platform === 'win32') {
    return discoverArpWindows(now);
  }
  return discoverArpLinux(now);
}

async function discoverArpWindows(now: string): Promise<DiscoveredDevice[]> {
  const script = `
    Get-NetNeighbor -State Reachable,Stale,Permanent |
      Where-Object { $_.AddressFamily -eq 'IPv4' -and $_.IPAddress -notmatch '^(169|127|::)' } |
      Select-Object IPAddress, LinkLayerAddress, State |
      ConvertTo-Json -Compress
  `;
  try {
    const { stdout } = await execFileAsync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 10000 });
    const raw = JSON.parse(stdout.trim()) as Array<{ IPAddress: string; LinkLayerAddress: string; State: string }> | { IPAddress: string; LinkLayerAddress: string; State: string };
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr.map((r) => {
      const mac = r.LinkLayerAddress?.replace(/-/g, ':').toUpperCase() || null;
      return {
        ip: r.IPAddress,
        mac,
        hostname: null,
        vendor: lookupVendor(mac),
        discoveredVia: ['arp' as const],
        lastSeen: now,
        firstSeen: now,
        status: 'online' as const,
        dataAccuracy: 'presence-only' as const,
      };
    });
  } catch {
    return [];
  }
}

async function discoverArpLinux(now: string): Promise<DiscoveredDevice[]> {
  // Linux: parse /proc/net/arp
  try {
    const fs = await import('fs/promises');
    const data = await fs.readFile('/proc/net/arp', 'utf8');
    const lines = data.split('\n').slice(1).filter((l) => l.trim());
    return lines.map((line) => {
      const parts = line.trim().split(/\s+/);
      const ip = parts[0] ?? '';
      const mac = parts[3]?.toUpperCase() ?? null;
      return {
        ip,
        mac: mac === '00:00:00:00:00:00' ? null : mac,
        hostname: null,
        vendor: lookupVendor(mac),
        discoveredVia: ['arp' as const],
        lastSeen: now,
        firstSeen: now,
        status: 'online' as const,
        dataAccuracy: 'presence-only' as const,
      };
    }).filter((d) => d.ip && !d.ip.startsWith('127.'));
  } catch {
    return [];
  }
}

export async function pingProbe(ip: string): Promise<boolean> {
  const args = process.platform === 'win32'
    ? ['-n', '1', '-w', '500', ip]
    : ['-c', '1', '-W', '1', ip];
  const cmd = process.platform === 'win32' ? 'ping' : 'ping';
  try {
    const { stdout } = await execFileAsync(cmd, args, { timeout: 3000 });
    return process.platform === 'win32'
      ? stdout.includes('TTL=') || stdout.includes('ttl=')
      : stdout.includes('1 received') || stdout.includes('1 packets received');
  } catch {
    return false;
  }
}

export async function resolveHostname(ip: string): Promise<string | null> {
  if (process.platform !== 'win32') return null;
  try {
    const { stdout } = await execFileAsync('powershell', [
      '-NoProfile', '-NonInteractive', '-Command',
      `try { [System.Net.Dns]::GetHostEntry('${ip}').HostName } catch { '' }`
    ], { timeout: 3000 });
    const h = stdout.trim();
    return h || null;
  } catch {
    return null;
  }
}
