import type {
  NetworkInterface, DiscoveredDevice, HisenseTV,
  DiagnosticsResult, NetworkReport,
} from '../types.js';

export function buildReport(params: {
  interfaces: NetworkInterface[];
  devices: DiscoveredDevice[];
  hisenseTVs: HisenseTV[];
  diagnostics: DiagnosticsResult[];
  scanDurationMs: number;
}): NetworkReport {
  const { interfaces, devices, hisenseTVs, diagnostics, scanDurationMs } = params;
  const onlineDevices = devices.filter((d) => d.responseTimeMs !== null).length;

  return {
    generatedAt: new Date().toISOString(),
    localInterfaces: interfaces,
    discoveredDevices: devices,
    hisenseTVs,
    diagnostics,
    summary: {
      totalDevices: devices.length,
      onlineDevices,
      hisenseTVCount: hisenseTVs.length,
      scanDurationMs,
    },
  };
}

export function formatReportText(report: NetworkReport): string {
  const lines: string[] = [];

  lines.push('# NEXUS HOME INSPECTOR — Network Report');
  lines.push(`Generated: ${new Date(report.generatedAt).toLocaleString()}`);
  lines.push('');

  lines.push('## Local Network Interfaces');
  for (const iface of report.localInterfaces) {
    lines.push(`  ${iface.name}: ${iface.address}  (subnet: ${iface.subnet})`);
  }
  lines.push('');

  lines.push('## Summary');
  lines.push(`  Total devices discovered: ${report.summary.totalDevices}`);
  lines.push(`  Online devices:           ${report.summary.onlineDevices}`);
  lines.push(`  Hisense TVs found:        ${report.summary.hisenseTVCount}`);
  lines.push(`  Scan duration:            ${(report.summary.scanDurationMs / 1000).toFixed(1)}s`);
  lines.push('');

  if (report.hisenseTVs.length > 0) {
    lines.push('## Hisense TVs');
    for (const tv of report.hisenseTVs) {
      lines.push(`  ${tv.ip}`);
      if (tv.friendlyName) lines.push(`    Name:    ${tv.friendlyName}`);
      if (tv.modelName)    lines.push(`    Model:   ${tv.modelName}`);
      if (tv.vidaaVersion) lines.push(`    VIDAA:   ${tv.vidaaVersion}`);
      lines.push(`    Method:  ${tv.detectionMethod.join(', ')}`);
      if (tv.dialApps.length > 0) lines.push(`    Apps:    ${tv.dialApps.join(', ')}`);
    }
    lines.push('');
  }

  if (report.discoveredDevices.length > 0) {
    lines.push('## Discovered Devices');
    for (const dev of report.discoveredDevices) {
      const portList = dev.openPorts.length > 0 ? ` ports: ${dev.openPorts.join(', ')}` : '';
      const mac = dev.mac ? ` (${dev.mac})` : '';
      const name = dev.hostname ? ` "${dev.hostname}"` : '';
      lines.push(`  ${dev.ip}${mac}${name}${portList}`);
    }
    lines.push('');
  }

  if (report.diagnostics.length > 0) {
    lines.push('## Diagnostics');
    for (const diag of report.diagnostics) {
      const ping = diag.ping.reachable
        ? `OK ${diag.ping.latencyMs?.toFixed(0)}ms`
        : `UNREACHABLE`;
      lines.push(`  ${diag.target}: ping=${ping} loss=${diag.ping.packetLoss ?? 100}%`);
      if (diag.dns.hostname) lines.push(`    Hostname: ${diag.dns.hostname}`);
      if (diag.traceroute) {
        lines.push(`    Traceroute: ${diag.traceroute.hops.length} hops${diag.traceroute.completed ? '' : ' (incomplete)'}`);
      }
    }
  }

  return lines.join('\n');
}
