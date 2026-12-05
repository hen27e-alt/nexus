/**
 * NEXUS NODE — Phase 1 stub.
 * Starts, reports healthy, connects to job queue (empty).
 * Workers registered in Phase 5.
 */

const startTime = Date.now();

function uptimeSec(): number {
  return Math.floor((Date.now() - startTime) / 1000);
}

function log(msg: string): void {
  console.log(`[NEXUS NODE] ${new Date().toISOString()} ${msg}`);
}

log('Starting NEXUS NODE...');
log('Worker registry: 0 workers registered (Phase 1 stub)');
log('Job queue: waiting for NEXUS SERVER connection...');

// Heartbeat
setInterval(() => {
  log(`Heartbeat — uptime: ${uptimeSec()}s — workers: 0 active`);
}, 60_000);

log('NEXUS NODE ready.');

// Graceful shutdown
process.on('SIGTERM', () => {
  log('Received SIGTERM, shutting down gracefully...');
  process.exit(0);
});

process.on('SIGINT', () => {
  log('Received SIGINT, shutting down...');
  process.exit(0);
});
