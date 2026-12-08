import { execFile } from 'child_process';
import { promisify } from 'util';
import dns from 'dns';
import type { DiagnosticsResult, PingResult, DnsResult, TracerouteResult } from '../types.js';

const execFileAsync = promisify(execFile);
const dnsReverse = promisify(dns.reverse);
const dnsResolve4 = promisify(dns.resolve4);

export async function pingDiagnostic(target: string): Promise<PingResult> {
  const start = Date.now();
  try {
    let stdout: string;
    if (process.platform === 'win32') {
      ({ stdout } = await execFileAsync('ping', ['-n', '4', '-w', '1000', target], { timeout: 10000 }));
    } else {
      ({ stdout } = await execFileAsync('ping', ['-c', '4', '-W', '2', target], { timeout: 15000 }));
    }

    // Parse loss from "X% packet loss" or "X% loss"
    const lossMatch = stdout.match(/(\d+(?:\.\d+)?)%\s+(?:packet\s+)?loss/i);
    const loss = lossMatch ? parseFloat(lossMatch[1]) : 0;

    // Parse avg RTT from "avg = X" or "X/X/X/X ms" etc.
    const rttMatch = stdout.match(/(?:Average|avg)[= ]+(\d+(?:\.\d+)?)/i)
      ?? stdout.match(/(?:min\/avg\/max[^\n]*?=\s*[\d.]+\/([\d.]+))/);
    const latency = rttMatch ? parseFloat(rttMatch[1]) : (Date.now() - start);

    return { reachable: loss < 100, latencyMs: latency, packetLoss: loss, error: null };
  } catch (err) {
    const isTimeout = err instanceof Error && err.message.includes('timeout');
    return {
      reachable: false,
      latencyMs: null,
      packetLoss: 100,
      error: isTimeout ? 'timeout' : (err instanceof Error ? err.message : String(err)),
    };
  }
}

export async function dnsDiagnostic(ip: string): Promise<DnsResult> {
  let hostname: string | null = null;
  let reverseLookup: string | null = null;
  let resolvedAddresses: string[] = [];
  let error: string | null = null;

  try {
    const names = await dnsReverse(ip);
    reverseLookup = names[0] ?? null;
    hostname = reverseLookup;
  } catch (err) {
    error = err instanceof Error ? err.message : String(err);
  }

  if (hostname) {
    try {
      resolvedAddresses = await dnsResolve4(hostname);
    } catch {
      // forward lookup failed — not critical
    }
  }

  return { hostname, resolvedAddresses, reverseLookup, error };
}

export async function tracerouteDiagnostic(target: string): Promise<TracerouteResult> {
  try {
    let stdout: string;
    if (process.platform === 'win32') {
      ({ stdout } = await execFileAsync('tracert', ['-d', '-h', '20', '-w', '500', target], { timeout: 30000 }));
    } else {
      ({ stdout } = await execFileAsync('traceroute', ['-n', '-m', '20', '-w', '1', target], { timeout: 30000 }));
    }

    const hops = parseTraceroute(stdout);
    return { hops, completed: hops.some((h) => h.ip === target), error: null };
  } catch (err) {
    return { hops: [], completed: false, error: err instanceof Error ? err.message : String(err) };
  }
}

function parseTraceroute(output: string): TracerouteResult['hops'] {
  const hops: TracerouteResult['hops'] = [];
  const lines = output.split('\n').filter((l) => l.trim());

  for (const line of lines) {
    // Windows format: "  1    <1 ms    <1 ms    <1 ms  192.168.1.1"
    // Linux format:   " 1  192.168.1.1  1.234 ms"
    const winMatch = line.match(/^\s*(\d+)\s+(?:<?\d+ ms|\*)\s+(?:<?\d+ ms|\*)\s+(?:<?\d+ ms|\*)\s+(\d+\.\d+\.\d+\.\d+|\*)/);
    const linMatch = line.match(/^\s*(\d+)\s+(\d+\.\d+\.\d+\.\d+|\*)\s+(\d+\.\d+) ms/);

    if (winMatch) {
      const latMatch = line.match(/(\d+) ms/);
      hops.push({
        hop: parseInt(winMatch[1], 10),
        ip: winMatch[2] === '*' ? null : winMatch[2],
        latencyMs: latMatch ? parseFloat(latMatch[1]) : null,
        timeout: winMatch[2] === '*',
      });
    } else if (linMatch) {
      hops.push({
        hop: parseInt(linMatch[1], 10),
        ip: linMatch[2] === '*' ? null : linMatch[2],
        latencyMs: linMatch[3] ? parseFloat(linMatch[3]) : null,
        timeout: linMatch[2] === '*',
      });
    }
  }

  return hops;
}

export async function runDiagnostics(
  target: string,
  includeTraceroute = false
): Promise<DiagnosticsResult> {
  const [ping, dnsResult, traceroute] = await Promise.all([
    pingDiagnostic(target),
    dnsDiagnostic(target),
    includeTraceroute ? tracerouteDiagnostic(target) : Promise.resolve(null),
  ]);

  return { target, ping, dns: dnsResult, traceroute };
}
