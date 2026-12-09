import { execFile } from 'child_process';
import { promisify } from 'util';
import type { NetworkInterface, TrafficSample } from '../types.js';

const execFileAsync = promisify(execFile);

// Cache previous byte counts for rate calculation
const prevBytes = new Map<string, { in: number; out: number; ts: number }>();

export async function collectInterfaces(): Promise<NetworkInterface[]> {
  if (process.platform !== 'win32') return _linuxFallback();

  const script = `
    Get-NetAdapter | ForEach-Object {
      $a = $_
      $ip = (Get-NetIPAddress -InterfaceIndex $a.InterfaceIndex -AddressFamily IPv4 -ErrorAction SilentlyContinue | Select-Object -First 1).IPAddress
      [PSCustomObject]@{
        Name        = $a.Name
        Description = $a.InterfaceDescription
        Status      = $a.Status
        Mac         = $a.MacAddress
        Type        = if ($a.Name -match 'Wi-Fi|Wireless') {'wifi'} elseif ($a.Name -match 'Loopback') {'loopback'} else {'ethernet'}
        IPv4        = if ($ip) { $ip } else { '' }
      }
    } | ConvertTo-Json -Compress
  `;

  try {
    const { stdout } = await execFileAsync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 8000 });
    const raw = JSON.parse(stdout.trim()) as Array<Record<string, string>> | Record<string, string>;
    const arr = Array.isArray(raw) ? raw : [raw];
    return arr.map((a) => ({
      name: a['Name'] ?? '',
      description: a['Description'] ?? '',
      status: (a['Status'] ?? '').toLowerCase() === 'up' ? 'up' : 'down',
      ipv4: a['IPv4'] || null,
      mac: a['Mac'] || null,
      type: (a['Type'] as NetworkInterface['type']) ?? 'other',
      source: 'host-interface' as const,
    }));
  } catch {
    return [];
  }
}

export async function collectTraffic(ifaces: NetworkInterface[]): Promise<TrafficSample[]> {
  if (process.platform !== 'win32') return [];

  const names = ifaces.filter((i) => i.status === 'up').map((i) => i.name);
  if (names.length === 0) return [];

  const script = `
    Get-NetAdapterStatistics | Select-Object Name, ReceivedBytes, SentBytes | ConvertTo-Json -Compress
  `;

  try {
    const { stdout } = await execFileAsync('powershell', ['-NoProfile', '-NonInteractive', '-Command', script], { timeout: 8000 });
    const raw = JSON.parse(stdout.trim()) as Array<{ Name: string; ReceivedBytes: number; SentBytes: number }> | { Name: string; ReceivedBytes: number; SentBytes: number };
    const arr = Array.isArray(raw) ? raw : [raw];
    const now = Date.now();
    const samples: TrafficSample[] = [];

    for (const row of arr) {
      if (!names.includes(row.Name)) continue;
      const prev = prevBytes.get(row.Name);
      let rateIn = 0, rateOut = 0;
      if (prev) {
        const dt = (now - prev.ts) / 1000;
        if (dt > 0) {
          rateIn = Math.max(0, (row.ReceivedBytes - prev.in) / dt);
          rateOut = Math.max(0, (row.SentBytes - prev.out) / dt);
        }
      }
      prevBytes.set(row.Name, { in: row.ReceivedBytes, out: row.SentBytes, ts: now });
      samples.push({
        interfaceName: row.Name,
        bytesIn: row.ReceivedBytes,
        bytesOut: row.SentBytes,
        rateInBps: Math.round(rateIn),
        rateOutBps: Math.round(rateOut),
        sampledAt: new Date(now).toISOString(),
        source: 'host-interface',
      });
    }
    return samples;
  } catch {
    return [];
  }
}

async function _linuxFallback(): Promise<NetworkInterface[]> {
  // For CI / dev on Linux — read /proc/net/dev
  try {
    const fs = await import('fs/promises');
    const data = await fs.readFile('/proc/net/dev', 'utf8');
    return data.split('\n').slice(2).filter(Boolean).map((line) => {
      const [nameRaw] = line.trim().split(/\s+/);
      const name = nameRaw.replace(':', '');
      return { name, description: name, status: 'up' as const, ipv4: null, mac: null, type: 'other' as const, source: 'host-interface' as const };
    });
  } catch {
    return [];
  }
}
