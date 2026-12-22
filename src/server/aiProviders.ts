/**
 * Creating, reading and deleting one customer's own key at the hosted AI
 * provider. The provider enforces the spend limit and the expiry; the customer's
 * app talks to it directly.
 */
import { setting } from './env.ts';

export interface CreatedKey {
  keyId: string;
  key: string;
}

export interface KeyUsage {
  usedUsd: number;
}

export interface KeyProvider {
  id: 'openrouter' | 'venice';
  /** Where the app sends its questions. */
  baseUrl: string;
  create(label: string, limitUsd: number, expiresAt: Date): Promise<CreatedKey>;
  /** Null when the provider no longer has the key. */
  usage(keyId: string): Promise<KeyUsage | null>;
  /** Stops the key at once. True when it is gone afterwards. */
  remove(keyId: string): Promise<boolean>;
  findByLabel(label: string): Promise<string | null>;
}

export class ProviderError extends Error {}

const DEFAULT_BASE: Record<KeyProvider['id'], string> = {
  openrouter: 'https://openrouter.ai/api/v1',
  venice: 'https://api.venice.ai/api/v1',
};
const TIMEOUT_MS = 15_000;

async function call(base: string, secret: string, method: string, route: string, body?: unknown): Promise<Response> {
  try {
    return await fetch(`${base}${route}`, {
      method,
      headers: {
        Authorization: `Bearer ${secret}`,
        Accept: 'application/json',
        ...(body === undefined ? {} : { 'Content-Type': 'application/json' }),
      },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT_MS),
    });
  } catch {
    throw new ProviderError(`${method} ${route.split('?')[0]} did not reach the AI provider`);
  }
}

async function json<T>(resp: Response, what: string): Promise<T> {
  if (!resp.ok) throw new ProviderError(`${what} answered HTTP ${resp.status}`);
  return (await resp.json()) as T;
}

/** The providers refuse fractions of a second. */
const isoSeconds = (at: Date): string => `${at.toISOString().slice(0, 19)}Z`;

function openRouter(base: string, secret: string): KeyProvider {
  const at = (id: string) => `/keys/${encodeURIComponent(id)}`;
  return {
    id: 'openrouter',
    baseUrl: base,
    async create(label, limitUsd, expiresAt) {
      const made = await json<{ key: string; data: { hash: string } }>(
        await call(base, secret, 'POST', '/keys', {
          name: label,
          limit: limitUsd,
          limit_reset: null,
          expires_at: isoSeconds(expiresAt),
        }),
        'Creating a key'
      );
      return { keyId: made.data.hash, key: made.key };
    },
    async usage(keyId) {
      const resp = await call(base, secret, 'GET', at(keyId));
      if (resp.status === 404) return null;
      const got = await json<{ data: { usage: number } }>(resp, 'Reading a key');
      return { usedUsd: Number(got.data.usage) || 0 };
    },
    async remove(keyId) {
      const resp = await call(base, secret, 'DELETE', at(keyId));
      return resp.ok || resp.status === 404;
    },
    async findByLabel(label) {
      for (let offset = 0; ; offset += 100) {
        const page = await json<{ data: { hash: string; name: string }[] }>(
          await call(base, secret, 'GET', `/keys?offset=${offset}`),
          'Listing keys'
        );
        const hit = page.data.find((k) => k.name === label);
        if (hit) return hit.hash;
        if (page.data.length < 100) return null;
      }
    },
  };
}

function venice(base: string, secret: string): KeyProvider {
  return {
    id: 'venice',
    baseUrl: base,
    async create(label, limitUsd, expiresAt) {
      const made = await json<{ data: { id: string; apiKey: string } }>(
        await call(base, secret, 'POST', '/api_keys', {
          apiKeyType: 'INFERENCE',
          description: label,
          consumptionLimit: { usd: limitUsd },
          limitPeriod: 'LIFETIME',
          expiresAt: isoSeconds(expiresAt),
        }),
        'Creating a key'
      );
      return { keyId: made.data.id, key: made.data.apiKey };
    },
    async usage(keyId) {
      const resp = await call(base, secret, 'GET', `/api_keys/${encodeURIComponent(keyId)}`);
      if (resp.status === 404) return null;
      const got = await json<{ data: { currentPeriodUsage?: { usd?: string | number } } }>(resp, 'Reading a key');
      return { usedUsd: Number(got.data.currentPeriodUsage?.usd ?? 0) || 0 };
    },
    async remove(keyId) {
      const resp = await call(base, secret, 'DELETE', `/api_keys?id=${encodeURIComponent(keyId)}`);
      return resp.ok || resp.status === 404;
    },
    async findByLabel(label) {
      const all = await json<{ data: { id: string; description?: string }[] }>(
        await call(base, secret, 'GET', '/api_keys'),
        'Listing keys'
      );
      return all.data.find((k) => k.description === label)?.id ?? null;
    },
  };
}

/** Null while the provider or its key is not configured. */
export function configuredProvider(): KeyProvider | null {
  const id = setting('APP_HOSTED_AI_PROVIDER');
  if (id !== 'openrouter' && id !== 'venice') return null;
  const secret = setting(id === 'openrouter' ? 'OPENROUTER_MANAGEMENT_KEY' : 'VENICE_ADMIN_KEY');
  if (!secret) return null;
  const base = (setting('APP_HOSTED_AI_BASE_URL') || DEFAULT_BASE[id]).replace(/\/+$/, '');
  return id === 'openrouter' ? openRouter(base, secret) : venice(base, secret);
}
