export interface NetworkInterface {
  name: string;
  description: string;
  status: 'up' | 'down' | 'unknown';
  ipv4: string | null;
  mac: string | null;
  type: 'ethernet' | 'wifi' | 'loopback' | 'other';
  source: 'host-interface';
}

export interface TrafficSample {
  interfaceName: string;
  bytesIn: number;
  bytesOut: number;
  rateInBps: number;
  rateOutBps: number;
  sampledAt: string;
  source: 'host-interface';
}

export interface ActiveConnection {
  pid: number;
  processName: string | null;
  localAddress: string;
  localPort: number;
  remoteAddress: string;
  remotePort: number;
  state: string;
  source: 'host-interface';
}

export interface DiscoveredDevice {
  ip: string;
  mac: string | null;
  hostname: string | null;
  vendor: string | null;
  discoveredVia: ('arp' | 'ping' | 'mdns' | 'ssdp')[];
  lastSeen: string;
  firstSeen: string;
  status: 'online' | 'offline';
  dataAccuracy: 'presence-only' | 'measured';
}

export interface LinkQuality {
  gatewayIp: string;
  reachable: boolean;
  latencyMs: number | null;
  dnsResolutionMs: number | null;
  checkedAt: string;
  source: 'host-interface';
}

export interface SensingState {
  running: boolean;
  startedAt: string | null;
  trafficIntervalMs: number;
  discoveryIntervalMs: number;
  qualityIntervalMs: number;
  interfaces: NetworkInterface[];
  devices: Map<string, DiscoveredDevice>;
  trafficHistory: TrafficSample[];
  linkQuality: LinkQuality | null;
  eventCount: number;
}
