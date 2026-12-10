import { describe, it, expect } from 'vitest';
import { getLocalNetworkInterfaces, subnetHosts, netmaskToCidr } from '../src/discovery/network.js';

describe('netmaskToCidr', () => {
  it('converts /24 netmask', () => {
    expect(netmaskToCidr('255.255.255.0')).toBe(24);
  });

  it('converts /16 netmask', () => {
    expect(netmaskToCidr('255.255.0.0')).toBe(16);
  });

  it('converts /8 netmask', () => {
    expect(netmaskToCidr('255.0.0.0')).toBe(8);
  });

  it('converts /32 netmask', () => {
    expect(netmaskToCidr('255.255.255.255')).toBe(32);
  });
});

describe('subnetHosts', () => {
  it('generates /30 hosts (2 hosts)', () => {
    const hosts = subnetHosts('192.168.1.0/30');
    expect(hosts).toEqual(['192.168.1.1', '192.168.1.2']);
  });

  it('generates /29 hosts (6 hosts)', () => {
    const hosts = subnetHosts('192.168.1.0/29');
    expect(hosts.length).toBe(6);
    expect(hosts[0]).toBe('192.168.1.1');
    expect(hosts[5]).toBe('192.168.1.6');
  });

  it('generates /24 hosts (254 hosts)', () => {
    const hosts = subnetHosts('192.168.1.0/24');
    expect(hosts.length).toBe(254);
    expect(hosts[0]).toBe('192.168.1.1');
    expect(hosts[253]).toBe('192.168.1.254');
  });

  it('throws for /8 (too large)', () => {
    expect(() => subnetHosts('10.0.0.0/8')).toThrow();
  });

  it('throws for /31 (too small)', () => {
    expect(() => subnetHosts('192.168.1.0/31')).toThrow();
  });
});

describe('getLocalNetworkInterfaces', () => {
  it('returns an array', () => {
    const ifaces = getLocalNetworkInterfaces();
    expect(Array.isArray(ifaces)).toBe(true);
  });

  it('each interface has required fields', () => {
    const ifaces = getLocalNetworkInterfaces();
    for (const iface of ifaces) {
      expect(iface.name).toBeTruthy();
      expect(iface.address).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
      expect(iface.netmask).toMatch(/^\d+\.\d+\.\d+\.\d+$/);
      expect(iface.family).toBe('IPv4');
      expect(iface.internal).toBe(false);
      expect(iface.subnet).toContain('/');
    }
  });
});
