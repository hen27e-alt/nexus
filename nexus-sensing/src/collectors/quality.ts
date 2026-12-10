import { execFile } from 'child_process';
import { promisify } from 'util';
import type { LinkQuality } from '../types.js';

const execFileAsync = promisify(execFile);

export async function checkLinkQuality(gatewayIp: string): Promise<LinkQuality> {
  const checkedAt = new Date().toISOString();
  let latencyMs: number | null = null;
  let reachable = false;

  // Ping gateway
  if (process.platform === 'win32') {
    try {
      const { stdout } = await execFileAsync('powershell', [
        '-NoProfile', '-NonInteractive', '-Command',
        `Test-Connection -ComputerName '${gatewayIp}' -Count 1 -Quiet -ErrorAction SilentlyContinue | Out-String`,
      ], { timeout: 5000 });
      reachable = stdout.trim().toLowerCase() === 'true';

      if (reachable) {
        const { stdout: s2 } = await execFileAsync('powershell', [
          '-NoProfile', '-NonInteractive', '-Command',
          `(Test-Connection -ComputerName '${gatewayIp}' -Count 1 -ErrorAction SilentlyContinue).ResponseTime`,
        ], { timeout: 5000 });
        const ms = parseInt(s2.trim(), 10);
        if (!isNaN(ms)) latencyMs = ms;
      }
    } catch { reachable = false; }
  } else {
    // Linux fallback
    try {
      const t0 = Date.now();
      await execFileAsync('ping', ['-c', '1', '-W', '2', gatewayIp], { timeout: 5000 });
      latencyMs = Date.now() - t0;
      reachable = true;
    } catch { reachable = false; }
  }

  // DNS resolution time
  let dnsResolutionMs: number | null = null;
  try {
    const t0 = Date.now();
    if (process.platform === 'win32') {
      await execFileAsync('powershell', [
        '-NoProfile', '-NonInteractive', '-Command',
        `[System.Net.Dns]::GetHostEntry('google.com') | Out-Null`,
      ], { timeout: 5000 });
    } else {
      await execFileAsync('nslookup', ['google.com'], { timeout: 5000 });
    }
    dnsResolutionMs = Date.now() - t0;
  } catch { /* DNS failed */ }

  return { gatewayIp, reachable, latencyMs, dnsResolutionMs, checkedAt, source: 'host-interface' };
}
