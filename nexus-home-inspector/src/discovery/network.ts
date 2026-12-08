import os from 'os';
import { execFile } from 'child_process';
import { promisify } from 'util';
import type { NetworkInterface } from '../types.js';

const execFileAsync = promisify(execFile);

export function getLocalNetworkInterfaces(): NetworkInterface[] {
  const interfaces = os.networkInterfaces();
  const result: NetworkInterface[] = [];

  for (const [name, addrs] of Object.entries(interfaces)) {
    if (!addrs) continue;
    for (const addr of addrs) {
      if (addr.family !== 'IPv4' || addr.internal) continue;
      const cidr = addr.cidr ?? `${addr.address}/${netmaskToCidr(addr.netmask)}`;
      result.push({
        name,
        address: addr.address,
        netmask: addr.netmask,
        family: 'IPv4',
        internal: false,
        cidr,
        subnet: cidr,
        gateway: null,
      });
    }
  }

  return result;
}

export function netmaskToCidr(netmask: string): number {
  return netmask.split('.').reduce((acc, octet) => {
    let n = parseInt(octet, 10);
    let bits = 0;
    while (n > 0) { bits += n & 1; n >>= 1; }
    return acc + bits;
  }, 0);
}

export function subnetHosts(subnet: string): string[] {
  const [base, bits] = subnet.split('/');
  const prefix = parseInt(bits, 10);

  if (prefix < 16 || prefix > 30) {
    throw new Error(`Refusing to scan subnet larger than /16 or smaller than /30: ${subnet}`);
  }

  const octets = base.split('.').map(Number);
  const baseNum = (octets[0] << 24) | (octets[1] << 16) | (octets[2] << 8) | octets[3];
  const mask = prefix === 32 ? 0xffffffff : (~0 << (32 - prefix)) >>> 0;
  const networkNum = (baseNum & mask) >>> 0;
  const hostCount = (1 << (32 - prefix)) - 2;

  const hosts: string[] = [];
  for (let i = 1; i <= hostCount; i++) {
    const ip = networkNum + i;
    hosts.push([
      (ip >>> 24) & 0xff,
      (ip >>> 16) & 0xff,
      (ip >>> 8) & 0xff,
      ip & 0xff,
    ].join('.'));
  }
  return hosts;
}

export async function getArpTable(): Promise<Map<string, string>> {
  const table = new Map<string, string>();
  try {
    const isWindows = process.platform === 'win32';
    const { stdout } = isWindows
      ? await execFileAsync('arp', ['-a'], { timeout: 5000 })
      : await execFileAsync('arp', ['-n'], { timeout: 5000 });

    const macPattern = isWindows
      ? /(\d+\.\d+\.\d+\.\d+)\s+([0-9a-f-]{17})/gi
      : /(\d+\.\d+\.\d+\.\d+)\s+ether\s+([0-9a-f:]{17})/gi;

    let m: RegExpExecArray | null;
    while ((m = macPattern.exec(stdout)) !== null) {
      const ip = m[1];
      const mac = m[2].replace(/-/g, ':').toLowerCase();
      table.set(ip, mac);
    }
  } catch {
    // arp not available or failed — return empty
  }
  return table;
}
