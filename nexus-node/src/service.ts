// eslint-disable-next-line @typescript-eslint/no-require-imports
const { Service } = require('node-windows') as typeof import('node-windows');
import path from 'path';

const scriptPath = path.join(__dirname, 'node.js');

const svc = new Service({
  name: 'NEXUS Node',
  description: 'NEXUS Compute Worker Node — executes authorized workloads',
  script: scriptPath,
  nodeOptions: ['--max-old-space-size=1024'],
  env: [
    { name: 'NODE_ENV', value: 'production' },
    { name: 'NEXUS_DATA_DIR', value: 'C:\\ProgramData\\NEXUS' },
  ],
  wait: 2,
  grow: 0.5,
});

svc.on('install', () => { console.log('NEXUS Node service installed.'); svc.start(); });
svc.on('uninstall', () => console.log('NEXUS Node service uninstalled.'));
svc.on('error', (err: Error) => console.error('Service error:', err.message));

const arg = process.argv[2];
if (arg === '--install') svc.install();
else if (arg === '--uninstall') svc.uninstall();
else if (arg === '--start') svc.start();
else if (arg === '--stop') svc.stop();
else { console.error('Usage: node service.js [--install|--uninstall|--start|--stop]'); process.exit(1); }
