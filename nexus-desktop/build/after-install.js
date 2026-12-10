/**
 * Post-install hook run by electron-builder after NEXUS-Setup.exe installs.
 * Registers NEXUS SERVER and NEXUS NODE as Windows Services.
 * Requires Administrator privileges (installer runs elevated).
 */

const path = require('path');
const { execSync } = require('child_process');

const installDir = process.env.NEXUS_INSTALL_DIR || 'C:\\Program Files\\NEXUS';

function run(cmd) {
  try {
    console.log(`Running: ${cmd}`);
    execSync(cmd, { stdio: 'inherit' });
  } catch (err) {
    console.error(`Failed: ${cmd}`, err.message);
  }
}

// Create data directory
run(`if not exist "C:\\ProgramData\\NEXUS" mkdir "C:\\ProgramData\\NEXUS"`);
run(`if not exist "C:\\ProgramData\\NEXUS\\logs" mkdir "C:\\ProgramData\\NEXUS\\logs"`);
run(`if not exist "C:\\ProgramData\\NEXUS\\results" mkdir "C:\\ProgramData\\NEXUS\\results"`);

// Register NEXUS SERVER as Windows Service
const serverScript = path.join(installDir, 'resources', 'nexus-server', 'dist', 'service.js');
run(`node "${serverScript}" --install`);

// Register NEXUS NODE as Windows Service
const nodeScript = path.join(installDir, 'resources', 'nexus-node', 'dist', 'service.js');
run(`node "${nodeScript}" --install`);

console.log('NEXUS installation complete.');
