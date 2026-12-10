# NEXUS NODE Architecture

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## 1. What NEXUS NODE Is

NEXUS NODE is the internal compute engine of the NEXUS platform.

It runs as a Windows background service, started and managed by NEXUS SERVER.
It executes authorized, capability-registered workloads on behalf of NEXUS SERVER.
It never accepts connections from NEXUS DESKTOP directly.
It never executes arbitrary code — only workers explicitly registered in its capability registry.

NEXUS NODE is not an engine. Engines (LEONIDAS, ZOULA) are independent projects.
NEXUS NODE is a managed compute pool that extends NEXUS SERVER's execution capacity locally.

---

## 2. Technology Decision: Node.js vs .NET Worker Service

| Technology | Pros | Cons | Verdict |
|------------|------|------|---------|
| **Node.js** | TypeScript consistency; BullMQ integration; shared types with SERVER | Weak GPU integration; single-threaded for CPU-intensive work | ✅ For Phase 1 (CPU + FFmpeg workers) |
| **.NET Worker Service** | True multithreading; excellent Windows integration; GPU via DirectML/CUDA; robust background service | Different language/ecosystem from SERVER | Revisit in Phase 5 for GPU workers |
| Python | LEONIDAS affinity; good ML ecosystem | Separate GIL; less natural for a service process | For AI workers where needed |

**Phase 1 decision:** Node.js (TypeScript) for consistency.  
**Phase 5 consideration:** Specialized .NET worker host for GPU-intensive tasks.

---

## 3. Component Architecture

```
nexus-node/
├── src/
│   ├── service.ts           ← Windows Service entry point (node-windows)
│   ├── node.ts              ← Node main: queue connect, worker pool init
│   ├── config.ts            ← Configuration loader
│   ├── workers/
│   │   ├── registry.ts      ← Worker capability registry
│   │   ├── base.ts          ← Abstract Worker base class
│   │   ├── cpu/
│   │   │   └── generic.ts   ← CPU-bound generic task worker
│   │   ├── ffmpeg/
│   │   │   ├── transcode.ts ← Video transcoding worker
│   │   │   └── probe.ts     ← Media probe worker
│   │   ├── ai/
│   │   │   └── text.ts      ← Local AI text workers (Whisper, etc.)
│   │   └── gpu/
│   │       └── stub.ts      ← GPU worker stub (Phase 5)
│   ├── monitor/
│   │   ├── hardware.ts      ← CPU, RAM, GPU, disk monitoring
│   │   └── reporter.ts      ← Report resources to NEXUS SERVER
│   ├── queue/
│   │   ├── consumer.ts      ← BullMQ queue consumer
│   │   └── progress.ts      ← Progress event publisher
│   └── health/
│       └── reporter.ts      ← NODE health reporting
├── package.json
└── tsconfig.json
```

---

## 4. Worker Capability Registry

Each worker declares its capabilities. NEXUS SERVER queries the registry to dispatch jobs.

```typescript
interface WorkerCapability {
  id: string;             // "ffmpeg:transcode"
  displayName: string;    // "FFmpeg Video Transcoder"
  version: string;
  concurrency: number;    // max simultaneous instances
  requiresGpu: boolean;
  estimatedRamMb: number;
  supportsProgress: boolean;
  timeoutSec: number;
}

// Registered capabilities at Phase 1
const registry: WorkerCapability[] = [
  {
    id: "ffmpeg:transcode",
    displayName: "FFmpeg Video Transcoder",
    version: "1.0.0",
    concurrency: 2,
    requiresGpu: false,
    estimatedRamMb: 512,
    supportsProgress: true,
    timeoutSec: 3600,
  },
  {
    id: "ffmpeg:probe",
    displayName: "FFmpeg Media Probe",
    version: "1.0.0",
    concurrency: 4,
    requiresGpu: false,
    estimatedRamMb: 64,
    supportsProgress: false,
    timeoutSec: 30,
  },
  {
    id: "ai:whisper",
    displayName: "Whisper Speech-to-Text",
    version: "1.0.0",
    concurrency: 1,
    requiresGpu: false,
    estimatedRamMb: 1024,
    supportsProgress: true,
    timeoutSec: 600,
  },
];
```

---

## 5. Job Execution Flow

```
NEXUS SERVER                NEXUS NODE
─────────────               ──────────
1. Submit job to BullMQ queue
   (job type, payload, metadata)
                             ──────────────────────────►
                             2. Consumer picks up job
                             3. Looks up worker by job type
                             4. Worker.validate(payload)
                             5. Worker.execute(payload)
                                - Reports progress every N%
                                - Writes intermediate results
                                - Handles cancellation signals
                             6. Worker.complete(result)
                             ◄──────────────────────────
7. Job record updated
8. Progress pushed to NEXUS DESKTOP via WebSocket
9. Tray notification on completion
```

**Cancellation:** NEXUS SERVER sets job status to `cancelling`.
NEXUS NODE polls for cancellation signal every 5 seconds.
On signal, the worker aborts, cleans up temp files, marks job `cancelled`.

---

## 6. Hardware Monitoring

NEXUS NODE monitors hardware resources every 10 seconds and reports to NEXUS SERVER:

```typescript
interface HardwareStatus {
  timestamp: string;
  cpu: {
    usagePercent: number;
    cores: number;
    model: string;
  };
  memory: {
    totalMb: number;
    usedMb: number;
    freeMb: number;
  };
  gpu: {
    available: boolean;
    model?: string;
    vramTotalMb?: number;
    vramUsedMb?: number;
    usagePercent?: number;
  };
  disk: {
    totalGb: number;
    usedGb: number;
    freeGb: number;
  };
  workers: {
    active: number;
    queued: number;
    completed: number;
    failed: number;
  };
}
```

---

## 7. Windows Service Setup

```typescript
// service.ts
import { Service } from 'node-windows';

const svc = new Service({
  name: 'NEXUS Node',
  description: 'NEXUS Compute Worker Node',
  script: 'dist/node.js',
  nodeOptions: ['--max-old-space-size=1024'],
  env: [
    { name: 'NODE_ENV', value: 'production' },
    { name: 'NEXUS_SERVER_QUEUE_URL', value: 'sqlite:C:\\ProgramData\\NEXUS\\queue.db' },
  ],
});
```

- **Start type:** Automatic (delayed, after NEXUS SERVER)
- **Dependencies:** NEXUS Server Windows Service
- **Recovery:** Restart on failure (5 attempts, then alert)

---

## 8. Security Rules

- NEXUS NODE never opens any network port (no inbound connections)
- NEXUS NODE reads from the internal BullMQ queue only (same machine, same ProgramData path)
- NEXUS NODE never executes shell commands from job payloads — only capability-registered functions
- NEXUS NODE writes results only to the designated `C:\ProgramData\NEXUS\results\` directory
- NEXUS NODE does not have access to Firebase credentials
- NEXUS NODE does not have access to engine adapter secrets

---

## 9. FFmpeg Worker Detail

The FFmpeg workers are NEXUS NODE's primary Phase 1 capability.

FFmpeg binary location: `C:\ProgramData\NEXUS\tools\ffmpeg\ffmpeg.exe`
(Bundled by installer, not system PATH — no dependency on user's system FFmpeg)

```typescript
class FfmpegTranscodeWorker extends BaseWorker {
  async execute(payload: TranscodePayload, ctx: WorkerContext): Promise<TranscodeResult> {
    const args = buildFfmpegArgs(payload);
    const proc = spawn(FFMPEG_BIN, args);
    
    proc.stderr.on('data', (data) => {
      const progress = parseFfmpegProgress(data.toString());
      if (progress) ctx.reportProgress(progress.percent, `Frame ${progress.frame}`);
    });

    await onProcessComplete(proc);
    return { outputPath: payload.outputPath, duration: probe(payload.outputPath).duration };
  }
}
```

**What NEXUS NODE's FFmpeg worker does NOT do:**
- It does not accept arbitrary FFmpeg command strings from NEXUS SERVER
- It accepts structured payloads (input path, output path, codec, resolution, bitrate)
- The worker constructs the FFmpeg command itself — the payload is data, not a command
