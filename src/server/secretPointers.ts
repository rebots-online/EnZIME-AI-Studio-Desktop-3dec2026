/**
 * Credential pointers.
 *
 * The env file never holds a credential value. For each credential `NAME` it
 * holds `NAME_FILE`, the path of the plaintext file in the private Admin-Manual
 * checkout (`~/Admin-Manual/CREDENTIALS/...`) that is the canonical copy.
 * `hydrateSecretsFromPointers()` reads those files once at startup and puts
 * the values in `process.env`, so the rest of the server reads `NAME` as before.
 *
 * A value the host injects directly as `NAME` (AI Studio, Cloud Run secrets)
 * wins over the pointer, because such hosts have no Admin-Manual checkout.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

export const POINTER_CREDENTIALS = [
  'GEMINI_API_KEY',
  'REVENUECAT_WEB_PUBLIC_KEY',
  'REVENUECAT_SECRET_KEY',
  'REVENUECAT_WEBHOOK_AUTH',
  'REVENUECAT_WEBHOOK_SIGNING_SECRET',
  'REVENUECAT_V2_SECRET_KEY',
  'ENZIME_ENTITLEMENT_ED25519_PRIVATE_KEY',
] as const;

export type PointerCredential = (typeof POINTER_CREDENTIALS)[number];

export interface PointerResult {
  name: PointerCredential;
  source: 'environment' | 'pointer' | 'unset' | 'unreadable';
  pointer?: string;
}

/** Expands `~` and resolves relative pointers against ADMIN_MANUAL_ROOT. */
export function resolvePointerPath(pointer: string, env: NodeJS.ProcessEnv = process.env): string {
  const home = os.homedir();
  const expand = (p: string) => (p === '~' || p.startsWith('~/') ? path.join(home, p.slice(1)) : p);
  const expanded = expand(pointer.trim());
  if (path.isAbsolute(expanded)) return expanded;
  const root = expand((env.ADMIN_MANUAL_ROOT || '~/Admin-Manual').trim());
  return path.resolve(root, expanded);
}

export function hydrateSecretsFromPointers(
  env: NodeJS.ProcessEnv = process.env,
  log: (message: string) => void = (m) => console.warn(m)
): PointerResult[] {
  return POINTER_CREDENTIALS.map((name): PointerResult => {
    const pointer = env[`${name}_FILE`]?.trim();
    if (env[name]?.trim()) return { name, source: 'environment', pointer };
    if (!pointer) return { name, source: 'unset' };
    const file = resolvePointerPath(pointer, env);
    try {
      const value = fs.readFileSync(file, 'utf8').trim();
      if (!value) throw new Error('file is empty');
      env[name] = value;
      return { name, source: 'pointer', pointer };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // The path is logged; the value never is.
      log(`[config] ${name} is not set: ${name}_FILE points to ${file}, which could not be read (${reason}).`);
      return { name, source: 'unreadable', pointer };
    }
  });
}
