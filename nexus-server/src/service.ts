/**
 * Windows Service registration for NEXUS SERVER.
 * Run with --install to register, --uninstall to remove.
 * Requires node-windows and Administrator privileges.
 */

// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Service } = require('node-windows') as typeof import('node-windows');
import path from 'path';

const scriptPath = path.join(__dirname, 'server.js');

const svc = new Service({
  name: 'NEXUS Server',
  description: 'NEXUS Central Operations Server — manages engines, jobs, and workers',
  script: scriptPath,
  nodeOptions: ['--max-old-space-size=512'],
  env: [
    { name: 'NODE_ENV', value: 'production' },
    { name: 'NEXUS_DATA_DIR', value: 'C:\\ProgramData\\NEXUS' },
  ],
});

const arg = process.argv[2];

svc.on('install', () => {
  console.log('NEXUS Server service installed. Starting...');
  svc.start();
});

svc.on('start', () => {
  console.log('NEXUS Server service started.');
});

svc.on('stop', () => {
  console.log('NEXUS Server service stopped.');
});

svc.on('uninstall', () => {
  console.log('NEXUS Server service uninstalled.');
});

svc.on('error', (err: Error) => {
  console.error('Service error:', err.message);
});

if (arg === '--install') {
  console.log('Installing NEXUS Server Windows Service...');
  svc.install();
} else if (arg === '--uninstall') {
  console.log('Uninstalling NEXUS Server Windows Service...');
  svc.uninstall();
} else if (arg === '--start') {
  svc.start();
} else if (arg === '--stop') {
  svc.stop();
} else {
  console.error('Usage: node service.js [--install|--uninstall|--start|--stop]');
  process.exit(1);
}
