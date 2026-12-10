/**
 * Post-uninstall hook: stops and unregisters Windows Services.
 */

const path = require('path');
const { execSync } = require('child_process');

const installDir = process.env.NEXUS_INSTALL_DIR || 'C:\\Program Files\\NEXUS';

function run(cmd) {
  try {
    execSync(cmd, { stdio: 'inherit' });
  } catch {
    // Ignore errors — service may already be stopped
  }
}

const serverScript = path.join(installDir, 'resources', 'nexus-server', 'dist', 'service.js');
run(`node "${serverScript}" --stop`);
run(`node "${serverScript}" --uninstall`);

const nodeScript = path.join(installDir, 'resources', 'nexus-node', 'dist', 'service.js');
run(`node "${nodeScript}" --stop`);
run(`node "${nodeScript}" --uninstall`);

console.log('NEXUS services unregistered.');
