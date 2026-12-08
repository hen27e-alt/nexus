import { execFile } from 'child_process';
import { promisify } from 'util';

const execFileAsync = promisify(execFile);

const SCAN_TIMEOUT_MS = parseInt(process.env.INSPECTOR_SCAN_TIMEOUT_MS ?? '2000', 10);

export interface PingResult {
  ip: string;
  alive: boolean;
  latencyMs: number | null;
}

export async function pingHost(ip: string): Promise<PingResult> {
  const start = Date.now();
  try {
    if (process.platform === 'win32') {
      await execFileAsync('ping', ['-n', '1', '-w', String(SCAN_TIMEOUT_MS), ip], {
        timeout: SCAN_TIMEOUT_MS + 1000,
      });
    } else {
      await execFileAsync('ping', ['-c', '1', '-W', String(Math.ceil(SCAN_TIMEOUT_MS / 1000)), ip], {
        timeout: SCAN_TIMEOUT_MS + 1000,
      });
    }
    return { ip, alive: true, latencyMs: Date.now() - start };
  } catch {
    return { ip, alive: false, latencyMs: null };
  }
}

export async function pingSweep(ips: string[], concurrency = 20): Promise<PingResult[]> {
  const results: PingResult[] = [];
  for (let i = 0; i < ips.length; i += concurrency) {
    const batch = ips.slice(i, i + concurrency);
    const batchResults = await Promise.all(batch.map(pingHost));
    results.push(...batchResults);
  }
  return results;
}
