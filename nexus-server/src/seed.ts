import { prisma } from './db/client';

const ENGINES = [
  {
    id: 'leonidas',
    name: 'LEONIDAS',
    description: 'Primary AI engine — conversational AI and content generation',
    version: '0.0.0',
    apiBaseUrl: 'http://127.0.0.1:8700',
    healthCheckPath: '/health',
    integrationStatus: 'active',
    operationalStatus: 'unconfigured',
    capabilities: JSON.stringify([
      { id: 'chat', displayName: 'Conversational AI', supported: true },
      { id: 'content_generation', displayName: 'Content Generation', supported: true },
      { id: 'channels', displayName: 'Multi-channel', supported: true },
    ]),
  },
  {
    id: 'zoula',
    name: 'ZOULA',
    description: 'AI cinematic production pipeline — story, image, video, voice, lipsync, editing, quality',
    version: '0.1.0',
    apiBaseUrl: 'http://127.0.0.1:4100',
    healthCheckPath: '/health',
    integrationStatus: 'active',
    operationalStatus: 'unconfigured',
    capabilities: JSON.stringify([
      { id: 'story',   displayName: 'Story Engine',   supported: true },
      { id: 'image',   displayName: 'Image Engine',   supported: true },
      { id: 'video',   displayName: 'Video Engine',   supported: true },
      { id: 'voice',   displayName: 'Voice Engine',   supported: true },
      { id: 'lipsync', displayName: 'Lipsync Engine', supported: true },
      { id: 'editing', displayName: 'Editing Engine', supported: true },
      { id: 'quality', displayName: 'Quality Engine', supported: true },
    ]),
  },
  {
    id: 'alpha',
    name: 'ALPHA',
    description: 'Experimental engine — research and development',
    version: '0.0.0',
    apiBaseUrl: '',
    healthCheckPath: '/health',
    integrationStatus: 'planned',
    operationalStatus: 'unconfigured',
    capabilities: JSON.stringify([]),
  },
  {
    id: 'home-inspector',
    name: 'HOME INSPECTOR',
    description: 'Local network discovery — LAN device scanner, Hisense TV detection, diagnostics',
    version: '0.1.0',
    apiBaseUrl: 'http://127.0.0.1:8800',
    healthCheckPath: '/health',
    integrationStatus: 'active',
    operationalStatus: 'unconfigured',
    capabilities: JSON.stringify([
      { id: 'network.overview', displayName: 'Network Overview', supported: true },
      { id: 'network.discover', displayName: 'Device Discovery', supported: true },
      { id: 'network.hisense', displayName: 'Hisense TV Discovery', supported: true },
      { id: 'network.report', displayName: 'Full Network Report', supported: true },
      { id: 'device.inspect', displayName: 'Device Port Scan', supported: true },
      { id: 'device.diagnose', displayName: 'Device Diagnostics', supported: true },
    ]),
  },
  {
    id: 'nexus-sensing',
    name: 'NEXUS HOME SENSING',
    description: 'Live home network monitoring — real-time traffic, device discovery, link quality',
    version: '0.1.0',
    apiBaseUrl: 'http://127.0.0.1:8900',
    healthCheckPath: '/health',
    integrationStatus: 'active',
    operationalStatus: 'unconfigured',
    capabilities: JSON.stringify([
      { id: 'sensing.status', displayName: 'Sensing Status', supported: true },
      { id: 'sensing.start', displayName: 'Start Sensing', supported: true },
      { id: 'sensing.stop', displayName: 'Stop Sensing', supported: true },
      { id: 'sensing.devices', displayName: 'Live Devices', supported: true },
      { id: 'sensing.traffic', displayName: 'Network Traffic', supported: true },
      { id: 'sensing.events', displayName: 'Event Stream', supported: true },
    ]),
  },
  {
    id: 'nexus-node',
    name: 'NEXUS NODE',
    description: 'Local compute worker — runs tasks on the Windows host machine',
    version: '0.1.0',
    apiBaseUrl: '',
    healthCheckPath: '/health',
    integrationStatus: 'active',
    operationalStatus: 'unconfigured',
    capabilities: JSON.stringify([
      { id: 'local.echo', displayName: 'Echo', supported: true },
      { id: 'local.health', displayName: 'Health Check', supported: true },
      { id: 'local.info', displayName: 'System Info', supported: true },
    ]),
  },
];

async function seed() {
  console.log('[seed] seeding engines...');

  for (const engine of ENGINES) {
    await prisma.engine.upsert({
      where: { id: engine.id },
      update: {},
      create: engine,
    });
    console.log(`[seed] upserted engine: ${engine.id}`);
  }

  console.log('[seed] done');
}

seed()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
