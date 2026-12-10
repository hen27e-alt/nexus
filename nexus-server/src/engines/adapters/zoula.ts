import { StandardEngineAdapter } from '../adapter';

export const ZOULA_ENGINE_ID = 'zoula';

export function createZoulaAdapter(): StandardEngineAdapter | null {
  const url = process.env.NEXUS_ZOULA_URL ?? 'http://127.0.0.1:4100';
  const secret = process.env.NEXUS_ENGINE_SECRET_ZOULA;

  if (!secret) {
    console.warn('[zoula] NEXUS_ENGINE_SECRET_ZOULA not set — adapter disabled');
    return null;
  }

  return new StandardEngineAdapter(ZOULA_ENGINE_ID, url, secret);
}
