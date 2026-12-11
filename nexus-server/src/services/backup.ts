import fs from 'fs';
import path from 'path';
import { config } from '../config';

const DB_PATH = config.dbPath ?? '';
const BACKUP_DIR = path.join(path.dirname(DB_PATH), 'backups');
const MAX_BACKUPS = 7;

let _timer: NodeJS.Timeout | null = null;

export function startBackupScheduler() {
  if (!DB_PATH || !fs.existsSync(DB_PATH)) {
    console.log('[backup] DB not found — skipping backup scheduler');
    return;
  }
  fs.mkdirSync(BACKUP_DIR, { recursive: true });
  runBackup();
  // daily backup every 24h
  _timer = setInterval(runBackup, 24 * 60 * 60 * 1000);
  console.log('[backup] scheduler started (interval: 24h)');
}

export function stopBackupScheduler() {
  if (_timer) { clearInterval(_timer); _timer = null; }
}

function runBackup() {
  try {
    const stamp = new Date().toISOString().replace(/[:.]/g, '-').slice(0, 19);
    const dest = path.join(BACKUP_DIR, `nexus-${stamp}.db`);
    fs.copyFileSync(DB_PATH, dest);
    console.log(`[backup] created ${dest}`);
    pruneOldBackups();
  } catch (err) {
    console.error('[backup] failed:', err);
  }
}

function pruneOldBackups() {
  try {
    const files = fs.readdirSync(BACKUP_DIR)
      .filter((f) => f.endsWith('.db'))
      .map((f) => ({ f, t: fs.statSync(path.join(BACKUP_DIR, f)).mtimeMs }))
      .sort((a, b) => b.t - a.t);
    files.slice(MAX_BACKUPS).forEach(({ f }) => {
      fs.unlinkSync(path.join(BACKUP_DIR, f));
      console.log(`[backup] pruned ${f}`);
    });
  } catch {}
}

export function listBackups(): Array<{ name: string; sizeBytes: number; createdAt: string }> {
  if (!fs.existsSync(BACKUP_DIR)) return [];
  return fs.readdirSync(BACKUP_DIR)
    .filter((f) => f.endsWith('.db'))
    .map((f) => {
      const stat = fs.statSync(path.join(BACKUP_DIR, f));
      return { name: f, sizeBytes: stat.size, createdAt: stat.mtime.toISOString() };
    })
    .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
}

export const backupService = { start: startBackupScheduler, stop: stopBackupScheduler, list: listBackups, run: runBackup };
