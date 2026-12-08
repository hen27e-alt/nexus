import { describe, it, expect } from 'vitest';
import { buildReport, formatReportText } from '../src/reporting/index.js';
import type { NetworkInterface, DiscoveredDevice, HisenseTV, DiagnosticsResult } from '../src/types.js';

const mockInterface: NetworkInterface = {
  name: 'eth0',
  address: '192.168.1.100',
  netmask: '255.255.255.0',
  family: 'IPv4',
  internal: false,
  cidr: '192.168.1.100/24',
  subnet: '192.168.1.0/24',
  gateway: null,
};

const mockDevice: DiscoveredDevice = {
  ip: '192.168.1.1',
  mac: 'aa:bb:cc:dd:ee:ff',
  hostname: 'Router',
  vendor: 'TP-Link',
  openPorts: [80, 443],
  services: [
    { port: 80, protocol: 'tcp', banner: 'HTTP/1.0 200 OK', service: 'http' },
    { port: 443, protocol: 'tcp', banner: null, service: 'https' },
  ],
  discoveredVia: ['ping', 'arp'],
  responseTimeMs: 2,
};

const mockTV: HisenseTV = {
  ip: '192.168.1.50',
  friendlyName: 'Living Room TV',
  modelName: 'H65A6K',
  serialNumber: 'SN12345678',
  firmwareVersion: null,
  vidaaVersion: '5.0',
  dialApps: ['YouTube', 'Netflix'],
  ssdpInfo: {
    location: 'http://192.168.1.50:8080/description.xml',
    server: 'Hisense/VIDAA',
    usn: 'uuid:12345678',
    st: 'urn:vidaa:device:1',
    deviceType: 'urn:schemas-upnp-org:device:MediaRenderer:1',
    friendlyName: 'Living Room TV',
    manufacturer: 'Hisense',
    modelName: 'H65A6K',
    modelNumber: '65A6K',
    serialNumber: 'SN12345678',
    udn: 'uuid:12345678',
  },
  detectionMethod: ['ssdp-vidaa'],
};

const mockDiagnostics: DiagnosticsResult = {
  target: '192.168.1.1',
  ping: { reachable: true, latencyMs: 2, packetLoss: 0, error: null },
  dns: { hostname: 'router.local', resolvedAddresses: ['192.168.1.1'], reverseLookup: 'router.local', error: null },
  traceroute: null,
};

describe('buildReport', () => {
  it('builds a valid report', () => {
    const report = buildReport({
      interfaces: [mockInterface],
      devices: [mockDevice],
      hisenseTVs: [mockTV],
      diagnostics: [mockDiagnostics],
      scanDurationMs: 5000,
    });

    expect(report.generatedAt).toBeTruthy();
    expect(report.localInterfaces.length).toBe(1);
    expect(report.discoveredDevices.length).toBe(1);
    expect(report.hisenseTVs.length).toBe(1);
    expect(report.diagnostics.length).toBe(1);
    expect(report.summary.totalDevices).toBe(1);
    expect(report.summary.onlineDevices).toBe(1);
    expect(report.summary.hisenseTVCount).toBe(1);
    expect(report.summary.scanDurationMs).toBe(5000);
  });

  it('counts only devices with responseTimeMs as online', () => {
    const offlineDevice: DiscoveredDevice = { ...mockDevice, responseTimeMs: null };
    const report = buildReport({
      interfaces: [mockInterface],
      devices: [mockDevice, offlineDevice],
      hisenseTVs: [],
      diagnostics: [],
      scanDurationMs: 1000,
    });

    expect(report.summary.totalDevices).toBe(2);
    expect(report.summary.onlineDevices).toBe(1);
  });
});

describe('formatReportText', () => {
  it('produces a non-empty text report', () => {
    const report = buildReport({
      interfaces: [mockInterface],
      devices: [mockDevice],
      hisenseTVs: [mockTV],
      diagnostics: [mockDiagnostics],
      scanDurationMs: 5000,
    });

    const text = formatReportText(report);
    expect(text).toContain('NEXUS HOME INSPECTOR');
    expect(text).toContain('192.168.1.1');
    expect(text).toContain('Living Room TV');
    expect(text).toContain('H65A6K');
    expect(text).toContain('VIDAA');
  });
});
