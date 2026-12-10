export interface NetworkInterface {
  name: string;
  address: string;
  netmask: string;
  family: 'IPv4';
  internal: boolean;
  cidr: string;
  subnet: string;
  gateway: string | null;
}

export interface DiscoveredDevice {
  deviceType: string;
  isInfrastructure: boolean;
  deviceLabel: string | null;
  room: string | null;
  confidence: string;
  ip: string;
  mac: string | null;
  hostname: string | null;
  vendor: string | null;
  openPorts: number[];
  services: ServiceInfo[];
  discoveredVia: ('ping' | 'arp' | 'ssdp' | 'mdns')[];
  ssdpInfo?: SsdpDeviceInfo;
  responseTimeMs: number | null;
}

export interface ServiceInfo {
  port: number;
  protocol: 'tcp';
  banner: string | null;
  service: string | null;
}

export interface SsdpDeviceInfo {
  location: string | null;
  server: string | null;
  usn: string | null;
  st: string | null;
  deviceType: string | null;
  friendlyName: string | null;
  manufacturer: string | null;
  modelName: string | null;
  modelNumber: string | null;
  serialNumber: string | null;
  udn: string | null;
}

export interface HisenseTV {
  ip: string;
  friendlyName: string | null;
  modelName: string | null;
  serialNumber: string | null;
  firmwareVersion: string | null;
  vidaaVersion: string | null;
  dialApps: string[];
  ssdpInfo: SsdpDeviceInfo;
  detectionMethod: ('ssdp-vidaa' | 'ssdp-upnp' | 'dial' | 'port-8080')[];
}

export interface DiagnosticsResult {
  target: string;
  ping: PingResult;
  dns: DnsResult;
  traceroute: TracerouteResult | null;
}

export interface PingResult {
  reachable: boolean;
  latencyMs: number | null;
  packetLoss: number | null;
  error: string | null;
}

export interface DnsResult {
  hostname: string | null;
  resolvedAddresses: string[];
  reverseLookup: string | null;
  error: string | null;
}

export interface TracerouteResult {
  hops: TracerouteHop[];
  completed: boolean;
  error: string | null;
}

export interface TracerouteHop {
  hop: number;
  ip: string | null;
  latencyMs: number | null;
  timeout: boolean;
}

export interface NetworkReport {
  generatedAt: string;
  localInterfaces: NetworkInterface[];
  discoveredDevices: DiscoveredDevice[];
  hisenseTVs: HisenseTV[];
  diagnostics: DiagnosticsResult[];
  summary: {
    totalDevices: number;
    onlineDevices: number;
    hisenseTVCount: number;
    scanDurationMs: number;
  };
}
