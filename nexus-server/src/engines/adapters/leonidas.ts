import { StandardEngineAdapter } from '../adapter';

export const LEONIDAS_ENGINE_ID = 'leonidas';

export function createLeonidasAdapter(): StandardEngineAdapter | null {
  const url = process.env.NEXUS_LEONIDAS_URL ?? 'http://127.0.0.1:8700';
  const secret = process.env.NEXUS_ENGINE_SECRET_LEONIDAS;

  if (!secret) {
    console.warn('[leonidas] NEXUS_ENGINE_SECRET_LEONIDAS not set — adapter disabled');
    return null;
  }

  return new StandardEngineAdapter(LEONIDAS_ENGINE_ID, url, secret);
}
