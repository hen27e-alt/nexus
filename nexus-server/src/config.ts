import 'dotenv/config';
import path from 'path';

const DATA_DIR =
  process.env.NEXUS_DATA_DIR ??
  (process.platform === 'win32'
    ? 'C:\\ProgramData\\NEXUS'
    : path.join(process.env.HOME ?? '/tmp', '.nexus'));

export const config = {
  port: parseInt(process.env.NEXUS_PORT ?? '7700', 10),
  host: process.env.NEXUS_HOST ?? '127.0.0.1',
  dataDir: DATA_DIR,
  dbPath: path.join(DATA_DIR, 'nexus.db'),
  logLevel: (process.env.NEXUS_LOG_LEVEL ?? 'info') as
    | 'fatal'
    | 'error'
    | 'warn'
    | 'info'
    | 'debug'
    | 'trace',
  version: '0.1.0',
  minDesktopVersion: '0.1.0',
  firebase: {
    projectId: process.env.NEXUS_FIREBASE_PROJECT_ID ?? 'nexus-2f4bc',
    serviceAccountPath: process.env.NEXUS_FIREBASE_SA_PATH,
  },
  health: {
    engineCheckIntervalSec: parseInt(
      process.env.NEXUS_ENGINE_HEALTH_INTERVAL_SEC ?? '60',
      10
    ),
  },
};
