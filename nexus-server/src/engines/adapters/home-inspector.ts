import { StandardEngineAdapter } from '../adapter.js';

export const HOME_INSPECTOR_ENGINE_ID = 'home-inspector';

export function createHomeInspectorAdapter(): StandardEngineAdapter | null {
  const url = process.env.NEXUS_HOME_INSPECTOR_URL ?? 'http://127.0.0.1:8800';
  const secret = process.env.NEXUS_ENGINE_SECRET_HOME_INSPECTOR;

  if (!secret) {
    console.warn('[home-inspector] NEXUS_ENGINE_SECRET_HOME_INSPECTOR not set — adapter disabled');
    return null;
  }

  return new StandardEngineAdapter(HOME_INSPECTOR_ENGINE_ID, url, secret);
}
