import type { SsdpDeviceInfo } from '../types.js';

export type DeviceType =
  | 'gateway'
  | 'mesh-node'
  | 'tv'
  | 'streamer'
  | 'phone'
  | 'computer'
  | 'tablet'
  | 'camera'
  | 'nas'
  | 'printer'
  | 'iot'
  | 'unknown';

export interface FingerprintResult {
  deviceType: DeviceType;
  isInfrastructure: boolean;
  confidence: 'high' | 'medium' | 'low';
  label: string | null;
}

function containsAny(haystack: string, needles: string[]): boolean {
  const h = haystack.toLowerCase();
  return needles.some((n) => h.includes(n.toLowerCase()));
}

function ssdpText(ssdp: SsdpDeviceInfo | undefined): string {
  if (!ssdp) return '';
  return [
    ssdp.manufacturer, ssdp.friendlyName, ssdp.modelName,
    ssdp.modelNumber, ssdp.deviceType, ssdp.server, ssdp.st,
  ].filter(Boolean).join(' ');
}

export function fingerprint(params: {
  ip: string;
  mac: string | null;
  vendor: string | null;
  ssdp?: SsdpDeviceInfo;
  openPorts: number[];
  gatewayIp?: string;
}): FingerprintResult {
  const { ip, mac, vendor, ssdp, openPorts, gatewayIp } = params;
  const v = (vendor ?? '').toLowerCase();
  const ssdpStr = ssdpText(ssdp);
  const ports = new Set(openPorts);

  // Gateway
  if (gatewayIp && ip === gatewayIp) {
    return { deviceType: 'gateway', isInfrastructure: true, confidence: 'high', label: 'Gateway / Router' };
  }

  // Tenda Mesh nodes (same OUI as gateway but different IP)
  if (v === 'tenda') {
    return { deviceType: 'mesh-node', isInfrastructure: true, confidence: 'high', label: 'Tenda Mesh Node' };
  }

  // Hisense TV
  if (v === 'hisense' || containsAny(ssdpStr, ['hisense', 'vidaa', 'hicast'])) {
    const model = ssdp?.modelName ?? ssdp?.friendlyName ?? null;
    return { deviceType: 'tv', isInfrastructure: false, confidence: 'high', label: model ? `Hisense ${model}` : 'Hisense TV' };
  }

  // YES set-top boxes (Amino, ADB, Sagemcom)
  if (vendor && containsAny(vendor, ['amino', 'adb', 'sagemcom'])) {
    return { deviceType: 'streamer', isInfrastructure: false, confidence: 'high', label: `YES Decoder (${vendor})` };
  }

  // SSDP MediaRenderer → likely streamer or TV
  if (containsAny(ssdpStr, ['MediaRenderer', 'urn:schemas-upnp-org:device:MediaRenderer'])) {
    return { deviceType: 'streamer', isInfrastructure: false, confidence: 'medium', label: ssdp?.friendlyName ?? 'Media Renderer' };
  }

  // Google / Chromecast
  if (v === 'google' || containsAny(ssdpStr, ['chromecast', 'google cast', 'google tv'])) {
    return { deviceType: 'streamer', isInfrastructure: false, confidence: 'high', label: ssdp?.friendlyName ?? 'Chromecast / Google TV' };
  }

  // Amazon FireTV / Echo
  if (v === 'amazon' || containsAny(ssdpStr, ['amazon', 'firetv', 'fire tv', 'alexa'])) {
    const isTV = ports.has(8008) || containsAny(ssdpStr, ['firetv', 'fire tv']);
    return { deviceType: isTV ? 'streamer' : 'iot', isInfrastructure: false, confidence: 'high', label: ssdp?.friendlyName ?? (isTV ? 'Amazon Fire TV' : 'Amazon Echo') };
  }

  // Roku
  if (v === 'roku' || containsAny(ssdpStr, ['roku'])) {
    return { deviceType: 'streamer', isInfrastructure: false, confidence: 'high', label: ssdp?.friendlyName ?? 'Roku' };
  }

  // Apple TV / AirPlay
  if (v === 'apple' && ports.has(7000)) {
    return { deviceType: 'streamer', isInfrastructure: false, confidence: 'medium', label: ssdp?.friendlyName ?? 'Apple TV' };
  }

  // Apple device (iPhone / MacBook / iPad)
  if (v === 'apple') {
    return { deviceType: 'phone', isInfrastructure: false, confidence: 'low', label: 'Apple Device' };
  }

  // Samsung Smart TV (port 55000 + MediaRenderer)
  if (v === 'samsung' && containsAny(ssdpStr, ['samsung', 'tv', 'smarttv'])) {
    return { deviceType: 'tv', isInfrastructure: false, confidence: 'high', label: ssdp?.friendlyName ?? 'Samsung Smart TV' };
  }

  // LG TV
  if (v === 'lg electronics' && containsAny(ssdpStr, ['lg', 'tv', 'netcast', 'webos'])) {
    return { deviceType: 'tv', isInfrastructure: false, confidence: 'high', label: ssdp?.friendlyName ?? 'LG Smart TV' };
  }

  // NAS devices
  if (containsAny(ssdpStr, ['synology', 'qnap', 'nas', 'diskstation'])) {
    return { deviceType: 'nas', isInfrastructure: false, confidence: 'high', label: ssdp?.friendlyName ?? 'NAS' };
  }

  // Printers
  if (containsAny(ssdpStr, ['printer', 'hp ', 'brother', 'epson', 'canon', 'xerox']) || ports.has(9100)) {
    return { deviceType: 'printer', isInfrastructure: false, confidence: 'medium', label: ssdp?.friendlyName ?? 'Printer' };
  }

  // Camera / RTSP
  if (ports.has(554) || containsAny(ssdpStr, ['camera', 'ipcam', 'hikvision', 'dahua'])) {
    return { deviceType: 'camera', isInfrastructure: false, confidence: 'medium', label: ssdp?.friendlyName ?? 'IP Camera' };
  }

  // Other routers/APs by SSDP deviceType
  if (containsAny(ssdpStr, ['InternetGatewayDevice', 'WANDevice', 'WANConnectionDevice'])) {
    return { deviceType: 'gateway', isInfrastructure: true, confidence: 'medium', label: ssdp?.friendlyName ?? 'Router / Gateway' };
  }

  // IoT / smart home
  if (containsAny(ssdpStr, ['iot', 'smart', 'zigbee', 'z-wave', 'philips hue', 'bridge'])) {
    return { deviceType: 'iot', isInfrastructure: false, confidence: 'low', label: ssdp?.friendlyName ?? 'Smart Device' };
  }

  return { deviceType: 'unknown', isInfrastructure: false, confidence: 'low', label: ssdp?.friendlyName ?? null };
}
