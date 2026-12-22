/**
 * What this customer owns: hosted credit, and the on-device assistant. The
 * answer comes from our service (which asks RevenueCat) and is kept, so a
 * purchase already seen works with no connection for good.
 */
import { APP } from '../config/app';
import { platform } from '../platform';

const ACCESS_KEY = 'assistant_access_v1';

export interface AssistantAccess {
  appUserId: string;
  checkedAtIso: string;
  /** Null when this service sells no hosted answers. */
  hosted: { creditUsd: number; leftUsd: number } | null;
  onDevice: { purchasedAtIso: string | null; updates: boolean };
}

/** A failure the person reads as written; `code` decides what the screen offers. */
export class AssistantError extends Error {
  code: 'no_credit' | 'unavailable' | 'offline' | 'failed' | 'not_bought';
  constructor(code: AssistantError['code'], message: string) {
    super(message);
    this.code = code;
  }
}

/** Our service: the web build's own origin, or the address in .env. Null when an installed app was built without one. */
function serviceUrl(path: string): string | null {
  if (APP.apiUrl) return new URL(path, APP.apiUrl).href;
  const kind = platform.shell.kind;
  return kind === 'web' || kind === 'pwa' ? path : null;
}

export async function callService<T>(path: string, appUserId: string): Promise<T> {
  const url = serviceUrl(path);
  if (!url) throw new AssistantError('unavailable', 'Online answers are not switched on in this version.');
  let response: Response;
  try {
    response = await fetch(url, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ appUserId }),
      signal: AbortSignal.timeout(30_000),
    });
  } catch {
    throw new AssistantError('offline', 'The online service could not be reached.');
  }
  const body = (await response.json().catch(() => null)) as (T & { error?: string }) | null;
  if (response.ok && body) return body;
  switch (body?.error) {
    case 'no_credit':
      throw new AssistantError('no_credit', 'There is no online credit left.');
    case 'not_configured':
      throw new AssistantError('unavailable', 'Online answers are not switched on in this version.');
    case 'too_many':
      throw new AssistantError('failed', 'Too many tries in a short time. Try again in a few minutes.');
    default:
      throw new AssistantError('failed', 'The online service did not answer. Try again in a minute.');
  }
}

export async function storedAccess(appUserId: string): Promise<AssistantAccess | null> {
  const kept = await platform.kv.get<AssistantAccess>(ACCESS_KEY);
  return kept?.appUserId === appUserId ? kept : null;
}

/** Asks the service, or answers from what was kept when it can't be reached. */
export async function readAccess(appUserId: string): Promise<AssistantAccess | null> {
  try {
    const fresh = await callService<Pick<AssistantAccess, 'hosted' | 'onDevice'>>('/api/ai/access', appUserId);
    const access: AssistantAccess = {
      appUserId,
      checkedAtIso: new Date().toISOString(),
      hosted: fresh.hosted,
      onDevice: fresh.onDevice,
    };
    await platform.kv.set(ACCESS_KEY, access);
    return access;
  } catch {
    return storedAccess(appUserId);
  }
}
