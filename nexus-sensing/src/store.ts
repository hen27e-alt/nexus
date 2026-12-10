import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';
import type { TrafficSample, DiscoveredDevice, LinkQuality } from './types.js';

const DB_PATH = process.env.SENSING_DB_PATH
  ?? (process.platform === 'win32' ? 'C:\\ProgramData\\NEXUS\\sensing.db' : '/tmp/nexus-sensing.db');

function ensureDir(p: string) {
  const dir = path.dirname(p);
  if (!fs.existsSync(dir)) fs.mkdirSync(dir, { recursive: true });
}

let _db: Database.Database | null = null;

function getDb(): Database.Database {
  if (_db) return _db;
  ensureDir(DB_PATH);
  _db = new Database(DB_PATH);
  _db.pragma('journal_mode = WAL');
  _db.exec(`
    CREATE TABLE IF NOT EXISTS traffic_samples (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      interface_name TEXT NOT NULL,
      bytes_in INTEGER,
      bytes_out INTEGER,
      rate_in_bps INTEGER,
      rate_out_bps INTEGER,
      sampled_at TEXT NOT NULL
    );
    CREATE TABLE IF NOT EXISTS devices (
      ip TEXT PRIMARY KEY,
      mac TEXT,
      hostname TEXT,
      vendor TEXT,
      discovered_via TEXT,
      first_seen TEXT,
      last_seen TEXT,
      status TEXT DEFAULT 'online'
    );
    CREATE TABLE IF NOT EXISTS link_quality (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      gateway_ip TEXT,
      reachable INTEGER,
      latency_ms INTEGER,
      dns_ms INTEGER,
      checked_at TEXT
    );
    CREATE TABLE IF NOT EXISTS sensing_events (
      id INTEGER PRIMARY KEY AUTOINCREMENT,
      type TEXT NOT NULL,
      payload TEXT,
      occurred_at TEXT NOT NULL
    );
  `);
  return _db;
}

export function saveTrafficSample(s: TrafficSample): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO traffic_samples (interface_name, bytes_in, bytes_out, rate_in_bps, rate_out_bps, sampled_at)
    VALUES (?, ?, ?, ?, ?, ?)
  `).run(s.interfaceName, s.bytesIn, s.bytesOut, s.rateInBps, s.rateOutBps, s.sampledAt);
  // Keep only last 500 rows per interface
  db.prepare(`
    DELETE FROM traffic_samples WHERE interface_name = ? AND id NOT IN (
      SELECT id FROM traffic_samples WHERE interface_name = ? ORDER BY id DESC LIMIT 500
    )
  `).run(s.interfaceName, s.interfaceName);
}

export function getRecentTraffic(interfaceName: string, limit = 60): TrafficSample[] {
  const db = getDb();
  const rows = db.prepare(`
    SELECT * FROM traffic_samples WHERE interface_name = ? ORDER BY id DESC LIMIT ?
  `).all(interfaceName, limit) as Array<Record<string, unknown>>;
  return rows.reverse().map((r) => ({
    interfaceName: r['interface_name'] as string,
    bytesIn: r['bytes_in'] as number,
    bytesOut: r['bytes_out'] as number,
    rateInBps: r['rate_in_bps'] as number,
    rateOutBps: r['rate_out_bps'] as number,
    sampledAt: r['sampled_at'] as string,
    source: 'host-interface' as const,
  }));
}

export function upsertDevice(d: DiscoveredDevice): 'joined' | 'returned' | 'updated' {
  const db = getDb();
  const existing = db.prepare('SELECT * FROM devices WHERE ip = ?').get(d.ip) as Record<string, unknown> | undefined;
  if (!existing) {
    db.prepare(`
      INSERT INTO devices (ip, mac, hostname, vendor, discovered_via, first_seen, last_seen, status)
      VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(d.ip, d.mac, d.hostname, d.vendor, JSON.stringify(d.discoveredVia), d.firstSeen, d.lastSeen, d.status);
    return 'joined';
  }
  const wasOffline = existing['status'] === 'offline';
  db.prepare(`
    UPDATE devices SET mac=?, hostname=?, vendor=?, discovered_via=?, last_seen=?, status=? WHERE ip=?
  `).run(d.mac ?? existing['mac'], d.hostname ?? existing['hostname'], d.vendor ?? existing['vendor'],
    JSON.stringify(d.discoveredVia), d.lastSeen, d.status, d.ip);
  return wasOffline ? 'returned' : 'updated';
}

export function markDeviceOffline(ip: string): void {
  const db = getDb();
  db.prepare('UPDATE devices SET status=? WHERE ip=?').run('offline', ip);
}

export function getAllDevices(): DiscoveredDevice[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM devices ORDER BY last_seen DESC').all() as Array<Record<string, unknown>>;
  return rows.map((r) => ({
    ip: r['ip'] as string,
    mac: r['mac'] as string | null,
    hostname: r['hostname'] as string | null,
    vendor: r['vendor'] as string | null,
    discoveredVia: JSON.parse(r['discovered_via'] as string || '[]') as ('arp' | 'ping' | 'mdns' | 'ssdp')[],
    firstSeen: r['first_seen'] as string,
    lastSeen: r['last_seen'] as string,
    status: r['status'] as 'online' | 'offline',
    dataAccuracy: 'presence-only' as const,
  }));
}

export function saveLinkQuality(q: LinkQuality): void {
  const db = getDb();
  db.prepare(`
    INSERT INTO link_quality (gateway_ip, reachable, latency_ms, dns_ms, checked_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(q.gatewayIp, q.reachable ? 1 : 0, q.latencyMs, q.dnsResolutionMs, q.checkedAt);
  db.prepare('DELETE FROM link_quality WHERE id NOT IN (SELECT id FROM link_quality ORDER BY id DESC LIMIT 200)').run();
}

export function getRecentLinkQuality(limit = 30): LinkQuality[] {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM link_quality ORDER BY id DESC LIMIT ?').all(limit) as Array<Record<string, unknown>>;
  return rows.reverse().map((r) => ({
    gatewayIp: r['gateway_ip'] as string,
    reachable: (r['reachable'] as number) === 1,
    latencyMs: r['latency_ms'] as number | null,
    dnsResolutionMs: r['dns_ms'] as number | null,
    checkedAt: r['checked_at'] as string,
    source: 'host-interface' as const,
  }));
}

export function saveSensingEvent(type: string, payload: unknown): void {
  const db = getDb();
  db.prepare('INSERT INTO sensing_events (type, payload, occurred_at) VALUES (?, ?, ?)').run(
    type, JSON.stringify(payload), new Date().toISOString()
  );
  db.prepare('DELETE FROM sensing_events WHERE id NOT IN (SELECT id FROM sensing_events ORDER BY id DESC LIMIT 1000)').run();
}

export function getRecentEvents(limit = 50): Array<{ id: number; type: string; payload: unknown; occurredAt: string }> {
  const db = getDb();
  const rows = db.prepare('SELECT * FROM sensing_events ORDER BY id DESC LIMIT ?').all(limit) as Array<Record<string, unknown>>;
  return rows.reverse().map((r) => ({
    id: r['id'] as number,
    type: r['type'] as string,
    payload: JSON.parse(r['payload'] as string || 'null'),
    occurredAt: r['occurred_at'] as string,
  }));
}
