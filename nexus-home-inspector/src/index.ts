import { McpServer } from '@modelcontextprotocol/sdk/server/mcp.js';
import { StdioServerTransport } from '@modelcontextprotocol/sdk/server/stdio.js';
import { z } from 'zod';
import { getLocalNetworkInterfaces, subnetHosts, getArpTable } from './discovery/network.js';
import { pingSweep } from './discovery/arp.js';
import { discoverAllSsdpDevices } from './discovery/ssdp.js';
import { discoverHisenseTVs } from './discovery/hisense.js';
import { scanPorts, HOME_DEVICE_PORTS } from './discovery/port-scanner.js';
import { runDiagnostics } from './diagnostics/index.js';
import { buildReport, formatReportText } from './reporting/index.js';
import type { DiscoveredDevice, NetworkInterface } from './types.js';
import { lookupVendor } from './discovery/vendor.js';
import { fingerprint } from './discovery/fingerprint.js';

const server = new McpServer({
  name: 'nexus-home-inspector',
  version: '0.1.0',
});

// ─── Tool: get_network_overview ────────────────────────────────────────────

server.registerTool(
  'get_network_overview',
  {
    description: 'Returns local network interfaces with IP addresses, subnets and netmasks. Read-only.',
    inputSchema: z.object({}),
  },
  async () => {
    const interfaces = getLocalNetworkInterfaces();
    if (interfaces.length === 0) {
      return { content: [{ type: 'text', text: 'No active IPv4 network interfaces found.' }] };
    }

    const lines = interfaces.map(
      (i) => `${i.name}: ${i.address} / ${i.netmask}  (${i.subnet})`
    );
    return {
      content: [{
        type: 'text',
        text: `Local Network Interfaces:\n${lines.join('\n')}`,
      }],
    };
  }
);

// ─── Tool: discover_devices ─────────────────────────────────────────────────

server.registerTool(
  'discover_devices',
  {
    description: 'Discovers devices on the local network using ping sweep, ARP and SSDP. Read-only. Never scans outside your local subnet.',
    inputSchema: z.object({
      subnet: z.string().optional().describe('CIDR subnet to scan, e.g. "192.168.1.0/24". Defaults to first local IPv4 subnet.'),
      includePortScan: z.boolean().optional().default(false).describe('Also run a port scan on discovered devices (slower).'),
    }),
  },
  async ({ subnet, includePortScan }) => {
    const interfaces = getLocalNetworkInterfaces();
    if (interfaces.length === 0) {
      return { content: [{ type: 'text', text: 'No local network interface found.' }], isError: true };
    }

    const targetSubnet = subnet ?? interfaces[0].subnet;

    let hosts: string[];
    try {
      hosts = subnetHosts(targetSubnet);
    } catch (err) {
      return { content: [{ type: 'text', text: `Invalid subnet: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
    }

    // Enforce local subnet constraint
    if (!isSubnetLocal(targetSubnet, interfaces)) {
      return {
        content: [{ type: 'text', text: 'Security constraint: will only scan subnets that belong to a local network interface.' }],
        isError: true,
      };
    }

    const [pingResults, arpTable, ssdpDevices] = await Promise.all([
      pingSweep(hosts),
      getArpTable(),
      discoverAllSsdpDevices(),
    ]);

    const aliveIps = new Set<string>([
      ...pingResults.filter((r) => r.alive).map((r) => r.ip),
      ...ssdpDevices.keys(),
    ]);

    const devices: DiscoveredDevice[] = [];
    for (const ip of aliveIps) {
      const pingResult = pingResults.find((r) => r.ip === ip);
      const mac = arpTable.get(ip) ?? null;
      const ssdpInfo = ssdpDevices.get(ip);
      const discoveredVia: DiscoveredDevice['discoveredVia'] = [];
      if (pingResult?.alive) discoveredVia.push('ping');
      if (arpTable.has(ip)) discoveredVia.push('arp');
      if (ssdpDevices.has(ip)) discoveredVia.push('ssdp');

      let services: DiscoveredDevice['services'] = [];
      if (includePortScan) {
        services = await scanPorts(ip);
      }

      const _vendor1 = mac ? lookupVendor(mac) : (ssdpInfo?.manufacturer ?? null);
      const _fp1 = fingerprint({ ip, mac, vendor: _vendor1, ssdp: ssdpInfo, openPorts: services.map((s) => s.port) });
      devices.push({
        ip,
        mac,
        hostname: ssdpInfo?.friendlyName ?? null,
        vendor: _vendor1,
        openPorts: services.map((s) => s.port),
        services,
        discoveredVia,
        ssdpInfo,
        responseTimeMs: pingResult?.latencyMs ?? null,
        deviceType: _fp1.deviceType,
        isInfrastructure: _fp1.isInfrastructure,
        deviceLabel: _fp1.label,
        room: null,
        confidence: _fp1.confidence,
      });
    }

    const summary = devices.map((d) => {
      const mac = d.mac ? ` [${d.mac}]` : '';
      const name = d.hostname ? ` "${d.hostname}"` : '';
      const ports = d.openPorts.length > 0 ? ` ports: ${d.openPorts.join(',')}` : '';
      return `${d.ip}${mac}${name} via: ${d.discoveredVia.join('+')}${ports}`;
    });

    return {
      content: [{
        type: 'text',
        text: `Found ${devices.length} devices on ${targetSubnet}:\n${summary.join('\n')}`,
      }],
    };
  }
);

// ─── Tool: inspect_device ───────────────────────────────────────────────────

server.registerTool(
  'inspect_device',
  {
    description: 'Runs a port scan and banner grab on a specific device IP. Read-only.',
    inputSchema: z.object({
      ip: z.string().ip({ version: 'v4' }).describe('IPv4 address of the device to inspect.'),
      ports: z.array(z.number().int().min(1).max(65535)).optional()
        .describe('Specific ports to scan. Defaults to common home device ports.'),
    }),
  },
  async ({ ip, ports }) => {
    const interfaces = getLocalNetworkInterfaces();
    if (!isIpLocal(ip, interfaces)) {
      return {
        content: [{ type: 'text', text: 'Security constraint: will only inspect IPs on a local subnet.' }],
        isError: true,
      };
    }

    const services = await scanPorts(ip, ports ?? HOME_DEVICE_PORTS);
    if (services.length === 0) {
      return { content: [{ type: 'text', text: `No open ports found on ${ip}.` }] };
    }

    const lines = services.map((s) => {
      const banner = s.banner ? ` — ${s.banner.substring(0, 80).replace(/\r?\n/g, ' ')}` : '';
      return `  ${s.port}/tcp  ${s.service ?? 'unknown'}${banner}`;
    });

    return {
      content: [{
        type: 'text',
        text: `Open ports on ${ip}:\n${lines.join('\n')}`,
      }],
    };
  }
);

// ─── Tool: discover_hisense_tv ──────────────────────────────────────────────

server.registerTool(
  'discover_hisense_tv',
  {
    description: 'Discovers Hisense TVs on the local network using SSDP VIDAA, DIAL and port detection. Read-only.',
    inputSchema: z.object({}),
  },
  async () => {
    const tvs = await discoverHisenseTVs();

    if (tvs.length === 0) {
      return { content: [{ type: 'text', text: 'No Hisense TVs found on the local network.' }] };
    }

    const lines = tvs.map((tv) => {
      const parts = [`IP: ${tv.ip}`];
      if (tv.friendlyName) parts.push(`Name: ${tv.friendlyName}`);
      if (tv.modelName) parts.push(`Model: ${tv.modelName}`);
      if (tv.serialNumber) parts.push(`Serial: ${tv.serialNumber}`);
      if (tv.vidaaVersion) parts.push(`VIDAA: ${tv.vidaaVersion}`);
      parts.push(`Detected via: ${tv.detectionMethod.join(', ')}`);
      if (tv.dialApps.length > 0) parts.push(`DIAL Apps: ${tv.dialApps.join(', ')}`);
      return parts.join('\n  ');
    });

    return {
      content: [{
        type: 'text',
        text: `Found ${tvs.length} Hisense TV(s):\n\n${lines.join('\n\n')}`,
      }],
    };
  }
);

// ─── Tool: run_network_diagnostics ─────────────────────────────────────────

server.registerTool(
  'run_network_diagnostics',
  {
    description: 'Runs ping, DNS reverse lookup, and optionally traceroute for a device. Read-only.',
    inputSchema: z.object({
      ip: z.string().ip({ version: 'v4' }).describe('Target IPv4 address.'),
      includeTraceroute: z.boolean().optional().default(false).describe('Also run traceroute (takes 10–30 seconds).'),
    }),
  },
  async ({ ip, includeTraceroute }) => {
    const interfaces = getLocalNetworkInterfaces();
    if (!isIpLocal(ip, interfaces)) {
      return {
        content: [{ type: 'text', text: 'Security constraint: diagnostics are limited to local subnet IPs.' }],
        isError: true,
      };
    }

    const result = await runDiagnostics(ip, includeTraceroute);
    const lines: string[] = [];

    lines.push(`Diagnostics for ${ip}:`);
    lines.push(`  Ping: ${result.ping.reachable ? `reachable, avg ${result.ping.latencyMs?.toFixed(0)}ms, ${result.ping.packetLoss}% loss` : `unreachable${result.ping.error ? ` (${result.ping.error})` : ''}`}`);
    lines.push(`  DNS:  reverse=${result.dns.reverseLookup ?? 'n/a'}${result.dns.error ? ` (${result.dns.error})` : ''}`);

    if (result.traceroute) {
      if (result.traceroute.error) {
        lines.push(`  Traceroute: error — ${result.traceroute.error}`);
      } else {
        lines.push(`  Traceroute (${result.traceroute.hops.length} hops):`);
        for (const hop of result.traceroute.hops.slice(0, 10)) {
          const lat = hop.latencyMs !== null ? `${hop.latencyMs.toFixed(1)}ms` : '*';
          lines.push(`    ${hop.hop}. ${hop.ip ?? '*'} ${lat}`);
        }
        if (result.traceroute.hops.length > 10) lines.push('    ... (truncated)');
      }
    }

    return { content: [{ type: 'text', text: lines.join('\n') }] };
  }
);

// ─── Tool: generate_network_report ─────────────────────────────────────────

server.registerTool(
  'generate_network_report',
  {
    description: 'Runs a full network discovery scan and produces a comprehensive report. Read-only. This takes 15–60 seconds.',
    inputSchema: z.object({
      subnet: z.string().optional().describe('CIDR subnet. Defaults to first local subnet.'),
      includePortScan: z.boolean().optional().default(false).describe('Include port scanning (much slower).'),
      runDiagnosticsOnAll: z.boolean().optional().default(false).describe('Run ping diagnostics on every discovered device.'),
    }),
  },
  async ({ subnet, includePortScan, runDiagnosticsOnAll }) => {
    const scanStart = Date.now();
    const interfaces = getLocalNetworkInterfaces();

    if (interfaces.length === 0) {
      return { content: [{ type: 'text', text: 'No local network interface found.' }], isError: true };
    }

    const targetSubnet = subnet ?? interfaces[0].subnet;
    if (!isSubnetLocal(targetSubnet, interfaces)) {
      return {
        content: [{ type: 'text', text: 'Security constraint: will only scan subnets that belong to a local network interface.' }],
        isError: true,
      };
    }

    let hosts: string[];
    try {
      hosts = subnetHosts(targetSubnet);
    } catch (err) {
      return { content: [{ type: 'text', text: `Invalid subnet: ${err instanceof Error ? err.message : String(err)}` }], isError: true };
    }

    const [pingResults, arpTable, ssdpDevices, hisenseTVs] = await Promise.all([
      pingSweep(hosts),
      getArpTable(),
      discoverAllSsdpDevices(),
      discoverHisenseTVs(),
    ]);

    const aliveIps = new Set<string>([
      ...pingResults.filter((r) => r.alive).map((r) => r.ip),
      ...ssdpDevices.keys(),
    ]);

    const devices: DiscoveredDevice[] = [];
    for (const ip of aliveIps) {
      const pingResult = pingResults.find((r) => r.ip === ip);
      const mac = arpTable.get(ip) ?? null;
      const ssdpInfo = ssdpDevices.get(ip);
      const discoveredVia: DiscoveredDevice['discoveredVia'] = [];
      if (pingResult?.alive) discoveredVia.push('ping');
      if (arpTable.has(ip)) discoveredVia.push('arp');
      if (ssdpDevices.has(ip)) discoveredVia.push('ssdp');

      let services: DiscoveredDevice['services'] = [];
      if (includePortScan) {
        services = await scanPorts(ip);
      }

      const _vendor2 = mac ? lookupVendor(mac) : (ssdpInfo?.manufacturer ?? null);
      const _fp2 = fingerprint({ ip, mac, vendor: _vendor2, ssdp: ssdpInfo, openPorts: services.map((s) => s.port) });
      devices.push({
        ip, mac,
        hostname: ssdpInfo?.friendlyName ?? null,
        vendor: _vendor2,
        openPorts: services.map((s) => s.port),
        services, discoveredVia, ssdpInfo,
        responseTimeMs: pingResult?.latencyMs ?? null,
        deviceType: _fp2.deviceType,
        isInfrastructure: _fp2.isInfrastructure,
        deviceLabel: _fp2.label,
        room: null,
        confidence: _fp2.confidence,
      });
    }

    const diagnostics = runDiagnosticsOnAll
      ? await Promise.all(devices.map((d) => runDiagnostics(d.ip, false)))
      : [];

    const report = buildReport({
      interfaces,
      devices,
      hisenseTVs,
      diagnostics,
      scanDurationMs: Date.now() - scanStart,
    });

    return {
      content: [{ type: 'text', text: formatReportText(report) }],
    };
  }
);

// ─── Security helpers ───────────────────────────────────────────────────────

function isSubnetLocal(subnet: string, interfaces: NetworkInterface[]): boolean {
  const [subnetBase, subnetBits] = subnet.split('/');
  const reqPrefix = parseInt(subnetBits ?? '24', 10);
  if (isNaN(reqPrefix) || reqPrefix < 1 || reqPrefix > 32) return false;
  const reqMask = reqPrefix === 32 ? 0xffffffff : (~0 << (32 - reqPrefix)) >>> 0;
  const reqNet = ipToNum(subnetBase) & reqMask;

  return interfaces.some((iface) => {
    const [ifaceBase, ifaceBits] = iface.subnet.split('/');
    const ifacePrefix = parseInt(ifaceBits ?? '24', 10);
    if (isNaN(ifacePrefix)) return false;
    // Requested subnet must be entirely contained within an interface subnet (prefix >= iface prefix)
    if (reqPrefix < ifacePrefix) return false;
    const ifaceMask = ifacePrefix === 32 ? 0xffffffff : (~0 << (32 - ifacePrefix)) >>> 0;
    return (ipToNum(ifaceBase) & ifaceMask) === (reqNet & ifaceMask);
  });
}

function isIpLocal(ip: string, interfaces: NetworkInterface[]): boolean {
  const ipNum = ipToNum(ip);
  return interfaces.some((iface) => {
    const [base, bits] = iface.subnet.split('/');
    const prefix = parseInt(bits, 10);
    const mask = prefix === 32 ? 0xffffffff : (~0 << (32 - prefix)) >>> 0;
    return (ipToNum(base) & mask) === (ipNum & mask);
  });
}

function ipToNum(ip: string): number {
  const parts = ip.split('.').map(Number);
  return ((parts[0] << 24) | (parts[1] << 16) | (parts[2] << 8) | parts[3]) >>> 0;
}

// ─── Main ───────────────────────────────────────────────────────────────────

async function main() {
  const transport = new StdioServerTransport();
  await server.connect(transport);
}

main().catch((err) => {
  process.stderr.write(`NEXUS HOME INSPECTOR startup error: ${err}\n`);
  process.exit(1);
});
