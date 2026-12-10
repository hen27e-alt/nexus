import type admin from 'firebase-admin';
import { config } from '../config';

let _admin: typeof admin | null = null;
let _initialized = false;

export const DEV_MODE = process.env.NEXUS_DEV_MODE === 'true';

export const DEV_USER = {
  uid: 'dev-admin',
  email: 'dev@nexus.local',
  role: 'admin' as const,
  displayName: 'Dev Admin',
  workspaceId: 'default',
};

function getAdmin(): typeof admin {
  if (!_admin) {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    _admin = require('firebase-admin') as typeof admin;
  }
  return _admin;
}

export function initFirebase(): void {
  if (_initialized || DEV_MODE) return;

  const fb = getAdmin();

  if (fb.apps.length > 0) {
    _initialized = true;
    return;
  }

  if (config.firebase.serviceAccountPath) {
    fb.initializeApp({
      credential: fb.credential.cert(config.firebase.serviceAccountPath),
      projectId: config.firebase.projectId,
    });
  } else {
    // Application Default Credentials (gcloud auth or env var)
    fb.initializeApp({ projectId: config.firebase.projectId });
  }

  _initialized = true;
  console.log(`[auth] Firebase initialized (project: ${config.firebase.projectId})`);
}

export async function verifyIdToken(token: string): Promise<admin.auth.DecodedIdToken> {
  if (DEV_MODE) {
    throw new Error('DEV_MODE: use dev bypass instead of verifying tokens');
  }
  const fb = getAdmin();
  return fb.auth().verifyIdToken(token, true);
}
