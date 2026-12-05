# NEXUS SERVER Architecture

**Version:** Phase A — Architecture  
**Date:** 2026-12-05

---

## 1. Technology Decision: Node.js + Fastify

**Chosen:** Node.js with Fastify (TypeScript)

**Evaluated alternatives:**

| Technology | Pros | Cons | Verdict |
|------------|------|------|---------|
| **Node.js + Fastify** | TypeScript shared with Desktop; fast HTTP; excellent ecosystem; BullMQ for jobs; Prisma ORM; runs as Windows Service via node-windows | Single-threaded (CPU-bound tasks offloaded to NODE); Windows Service setup manual | ✅ Recommended |
| .NET Worker Service + ASP.NET Core | Excellent Windows native integration; true multithreading; better for GPU/hardware | Different language from Desktop; no type sharing; heavier toolchain | Recommended for NEXUS NODE specifically |
| Python + FastAPI | LEONIDAS uses Python; good async | GIL limits concurrency; slower startup; less natural for Node.js-heavy stack | Not recommended |
| Go | Fast; small binary; good for services | Different ecosystem; no type sharing | Revisit in Phase 8 if needed |

**Decision rationale:**
- TypeScript types defined once, used in both NEXUS SERVER and NEXUS DESKTOP.
- Fastify is significantly faster than Express and has better TypeScript support.
- BullMQ (TypeScript, Redis or SQLite) provides robust job queuing without additional infrastructure.
- Prisma provides a type-safe ORM supporting SQLite (Phase 1) → PostgreSQL (future).
- Firebase Admin SDK works natively in Node.js.
- `node-windows` registers the server as a proper Windows Service.

---

## 2. Component Structure

```
nexus-server/
├── src/
│   ├── server.ts            ← Fastify app setup, plugin registration
│   ├── service.ts           ← Windows Service entry point (node-windows)
│   ├── config.ts            ← Configuration loader (env + local config file)
│   ├── auth/
│   │   ├── firebase.ts      ← Firebase Admin SDK initialization
│   │   ├── middleware.ts     ← Token verification middleware
│   │   └── session.ts       ← Session management
│   ├── routes/
│   │   ├── v1/
│   │   │   ├── auth.ts      ← POST /api/v1/auth/verify
│   │   │   ├── engines.ts   ← Engine CRUD and health proxy
│   │   │   ├── jobs.ts      ← Job submission, status, results
│   │   │   ├── node.ts      ← NEXUS NODE status and workers
│   │   │   ├── users.ts     ← User profile and workspace
│   │   │   ├── audit.ts     ← Audit log access
│   │   │   └── health.ts    ← Server health check
│   │   └── ws/
│   │       └── events.ts    ← WebSocket event subscription
│   ├── engines/
│   │   ├── registry.ts      ← Engine registration and lookup
│   │   ├── adapter.ts       ← Base engine adapter interface
│   │   ├── health.ts        ← Health check scheduler
│   │   └── adapters/
│   │       └── leonidas.ts  ← LEONIDAS-specific adapter
│   ├── jobs/
│   │   ├── queue.ts         ← BullMQ queue definitions
│   │   ├── scheduler.ts     ← Job dispatch logic
│   │   ├── tracker.ts       ← Job state machine
│   │   └── types.ts         ← Job payload types
│   ├── node/
│   │   ├── client.ts        ← Internal client to NEXUS NODE queue
│   │   └── monitor.ts       ← NODE health and resource monitoring
│   ├── audit/
│   │   └── logger.ts        ← Audit event writer (local DB + Firestore)
│   ├── db/
│   │   ├── prisma/
│   │   │   └── schema.prisma ← Database schema
│   │   └── client.ts        ← Prisma client singleton
│   └── firebase/
│       ├── admin.ts         ← Firebase Admin initialization
│       └── firestore.ts     ← Firestore sync operations
├── prisma/
│   ├── schema.prisma
│   └── migrations/
├── package.json
└── tsconfig.json
```

---

## 3. Database Schema

```prisma
// prisma/schema.prisma

model Engine {
  id                String   @id
  name              String
  description       String
  version           String
  apiBaseUrl        String   @default("")
  healthCheckPath   String   @default("/health")
  integrationStatus String   @default("planned")
  operationalStatus String   @default("unconfigured")
  lastHealthCheck   DateTime?
  lastHealthSuccess Boolean?
  healthLatencyMs   Int?
  capabilities      Json     @default("[]")
  requiredPerms     Json     @default("[]")
  metadata          Json     @default("{}")
  createdAt         DateTime @default(now())
  updatedAt         DateTime @updatedAt
  jobs              Job[]
  healthChecks      HealthCheck[]
}

model Job {
  id               String    @id @default(cuid())
  engineJobId      String?
  engineId         String
  engine           Engine    @relation(fields: [engineId], references: [id])
  jobType          String
  status           String    @default("pending")
  payload          Json
  requestedBy      String
  correlationId    String    @unique
  progress         Int?
  progressMessage  String?
  resultRef        String?
  resultMetadata   Json?
  errorCode        String?
  errorMessage     String?
  submittedAt      DateTime  @default(now())
  startedAt        DateTime?
  completedAt      DateTime?
  cancelledAt      DateTime?
}

model HealthCheck {
  id          String   @id @default(cuid())
  engineId    String
  engine      Engine   @relation(fields: [engineId], references: [id])
  status      String
  latencyMs   Int
  version     String?
  error       String?
  checkedAt   DateTime @default(now())
}

model AuditLog {
  id        String   @id @default(cuid())
  action    String
  userId    String?
  engineId  String?
  jobId     String?
  details   Json
  ipAddress String?
  createdAt DateTime @default(now())
}

model UserSession {
  id          String   @id @default(cuid())
  firebaseUid String
  token       String
  expiresAt   DateTime
  createdAt   DateTime @default(now())
  lastSeenAt  DateTime @default(now())
}
```

---

## 4. API Routes

### Authentication
```
POST /api/v1/auth/verify        ← Verify Firebase ID token, establish session
POST /api/v1/auth/logout        ← Invalidate session
GET  /api/v1/auth/me            ← Current user profile
```

### Engines
```
GET  /api/v1/engines            ← List all registered engines
GET  /api/v1/engines/:id        ← Engine detail + current status
POST /api/v1/engines/:id/health ← Trigger health check (server-side)
GET  /api/v1/engines/:id/capabilities ← Get engine capabilities
```

### Jobs
```
POST /api/v1/jobs               ← Submit job to an engine
GET  /api/v1/jobs               ← List jobs (with filters)
GET  /api/v1/jobs/:id           ← Job detail + live status
DELETE /api/v1/jobs/:id         ← Cancel job
GET  /api/v1/jobs/:id/result    ← Get job result reference
```

### NEXUS NODE
```
GET  /api/v1/node/status        ← NODE health and worker pool status
GET  /api/v1/node/workers       ← List workers and capabilities
GET  /api/v1/node/resources     ← Hardware metrics (CPU, GPU, memory)
```

### Users
```
GET  /api/v1/users/me           ← Own profile
PATCH /api/v1/users/me          ← Update profile
GET  /api/v1/users              ← List users (admin only)
POST /api/v1/users              ← Create user (admin only)
PATCH /api/v1/users/:id/role    ← Change user role (admin only)
```

### Audit
```
GET  /api/v1/audit              ← Audit log (admin only, paginated)
```

### Server Health
```
GET  /api/v1/health             ← Server health (no auth required, for local checks)
GET  /api/v1/version            ← Server version
```

---

## 5. WebSocket Events

NEXUS DESKTOP subscribes to real-time events after authentication.

```
ws://localhost:7700/api/v1/events (upgraded from HTTP with session cookie)
```

### Event Types

```typescript
// Server → Client events
interface NexusEvent {
  type: string;
  timestamp: string;
  payload: unknown;
}

// Job events
{ type: "job.progress",   payload: { jobId, progress, message } }
{ type: "job.started",    payload: { jobId, engineId, startedAt } }
{ type: "job.completed",  payload: { jobId, resultRef, completedAt } }
{ type: "job.failed",     payload: { jobId, errorCode, errorMessage } }

// Engine events
{ type: "engine.online",  payload: { engineId, version, latencyMs } }
{ type: "engine.offline", payload: { engineId, error } }
{ type: "engine.degraded",payload: { engineId, reason } }

// Server events
{ type: "server.health",  payload: { status, uptime, jobsActive } }
{ type: "node.resources", payload: { cpu, memory, gpu } }

// Notifications
{ type: "notification",   payload: { title, body, level, link? } }
```

---

## 6. Windows Service Setup

NEXUS SERVER runs as a Windows Service using `node-windows`:

```typescript
// service.ts
import { Service } from 'node-windows';

const svc = new Service({
  name: 'NEXUS Server',
  description: 'NEXUS Central Operations Server',
  script: 'dist/server.js',
  nodeOptions: ['--max-old-space-size=512'],
  env: [
    { name: 'NODE_ENV', value: 'production' },
    { name: 'NEXUS_DATA_DIR', value: 'C:\\ProgramData\\NEXUS\\data' },
  ],
});

svc.on('install', () => svc.start());
svc.install();
```

Service configuration:
- **Start type:** Automatic (delayed start)
- **Recovery:** Restart on failure (3 attempts, then alert)
- **Data directory:** `C:\ProgramData\NEXUS\` (survives upgrades)
- **Logs:** Windows Event Log + local file (`C:\ProgramData\NEXUS\logs\`)

---

## 7. Health Check Scheduler

NEXUS SERVER runs a background scheduler that checks all active engine health every 60 seconds:

```
Every 60 seconds:
  FOR each engine WHERE integrationStatus = 'active' AND apiBaseUrl != '':
    GET {engine.apiBaseUrl}/health  (5s timeout, 1 retry)
    IF success: update status=online, record latency
    IF 5xx/timeout: update status=degraded
    IF connection refused: update status=offline
    IF 3 consecutive offline: emit engine.offline notification
  Persist results to local DB
  Sync engine statuses to Firestore
  Emit engine status events to all connected WebSocket clients
```

---

## 8. Configuration

NEXUS SERVER loads configuration from (in order of precedence):
1. Environment variables
2. `C:\ProgramData\NEXUS\config.json` (created by installer, editable by operator)
3. Defaults

```json
{
  "port": 7700,
  "dataDir": "C:\\ProgramData\\NEXUS\\data",
  "logLevel": "info",
  "engineHealthCheckIntervalSec": 60,
  "jobTimeoutSec": 3600,
  "cors": {
    "allowedOrigins": ["app://nexus-desktop"]
  },
  "firebase": {
    "projectId": "nexus-2f4bc"
  }
}
```

Secrets (Firebase service account key, engine tokens) are stored in:
- Windows Credential Manager (via `keytar`) or
- Encrypted file in `C:\ProgramData\NEXUS\secrets\` (AES-256-GCM, key derived from Windows DPAPI)

They are NEVER stored in `config.json` or committed to version control.
