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
    description: 'Independent creative and drama-production engine for stories, scenes, characters and dialogue, with ComfyUI-backed image/video workflows.',
    version: '0.1.0',
    apiBaseUrl: 'http://127.0.0.1:4100',
    healthCheckPath: '/health',
    integrationStatus: 'planned',
    operationalStatus: 'unconfigured',
    capabilities: JSON.stringify([
      { id: 'creative.story', displayName: 'Story Development', supported: false, description: 'Generate complete stories in Hebrew or English.' },
      { id: 'creative.scene', displayName: 'Dramatic Scene Writing', supported: false, description: 'Write playable dramatic scenes.' },
      { id: 'creative.character', displayName: 'Character Development', supported: false, description: 'Develop layered characters and character arcs.' },
      { id: 'creative.dialogue', displayName: 'Dialogue Writing', supported: false, description: 'Write natural dialogue.' },
      { id: 'image.generate', displayName: 'Image Generation', supported: false, description: 'ComfyUI-backed image workflows; model-dependent.' },
      { id: 'video.generate', displayName: 'Video Generation', supported: false, description: 'ComfyUI-backed video workflows; model-dependent.' },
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
      update: engine.id === 'zoula' ? {
        name: engine.name,
        description: engine.description,
        version: engine.version,
        apiBaseUrl: engine.apiBaseUrl,
        healthCheckPath: engine.healthCheckPath,
        integrationStatus: engine.integrationStatus,
        operationalStatus: engine.operationalStatus,
        capabilities: engine.capabilities,
      } : {},
      create: engine,
    });
    console.log(`[seed] upserted engine: ${engine.id}`);
  }

  console.log('[seed] done');
}

seed()
  .catch((e) => { console.error(e); process.exit(1); })
  .finally(() => prisma.$disconnect());
