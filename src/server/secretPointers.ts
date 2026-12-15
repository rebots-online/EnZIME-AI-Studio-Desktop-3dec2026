/**
 * Credential pointers.
 *
 * The env file never holds a credential value. For each credential `NAME` it
 * holds `NAME_FILE`, a pointer to the canonical plaintext copy in the private
 * Admin-Manual checkout (`~/Admin-Manual/CREDENTIALS/...`).
 *
 * A pointer is `<path>` or `<path>#<KEY>`:
 *   - `<path>#<KEY>` reads the `KEY=VALUE` line named KEY from an entity set file
 *     such as `CREDENTIALS/GoogleAI/credentials.env` (the Admin-Manual layout:
 *     one `KEY=VALUE` file per entity, see CREDENTIALS/README.md there).
 *   - `<path>` alone reads the line named NAME when the file is a `KEY=VALUE`
 *     file, otherwise the first line (the `<service>-api-key.txt` layout).
 * An empty pointer means Admin-Manual holds no such credential yet.
 *
 * `hydrateSecretsFromPointers()` reads the pointers once at startup and puts
 * the values in `process.env`, so the rest of the server reads `NAME` as before.
 * A value the host injects directly as `NAME` (AI Studio, Cloud Run secrets)
 * wins over the pointer, because such hosts have no Admin-Manual checkout.
 *
 * scripts/build_set.py resolves the same pointer syntax for the build.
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

/** Splits `<path>#<KEY>` into its two parts. */
export function splitPointer(pointer: string): { file: string; key?: string } {
  const trimmed = pointer.trim();
  const at = trimmed.lastIndexOf('#');
  if (at < 0) return { file: trimmed };
  return { file: trimmed.slice(0, at), key: trimmed.slice(at + 1) || undefined };
}

/** Expands `~` and resolves relative pointers against ADMIN_MANUAL_ROOT. */
export function resolvePointerPath(pointer: string, env: NodeJS.ProcessEnv = process.env): string {
  const home = os.homedir();
  const expand = (p: string) => (p === '~' || p.startsWith('~/') ? path.join(home, p.slice(1)) : p);
  const expanded = expand(splitPointer(pointer).file);
  if (path.isAbsolute(expanded)) return expanded;
  const root = expand((env.ADMIN_MANUAL_ROOT || '~/Admin-Manual').trim());
  return path.resolve(root, expanded);
}

/** Parses `KEY=VALUE` lines; comments and blank lines are skipped. */
export function parseKeyValueFile(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    const match = /^(?:export\s+)?([A-Za-z_][A-Za-z0-9_]*)\s*=\s*(.*)$/.exec(line);
    if (!match) continue;
    let value = match[2].trim();
    if (value.length >= 2 && value[0] === value[value.length - 1] && `'"`.includes(value[0])) {
      value = value.slice(1, -1);
    }
    out.set(match[1], value);
  }
  return out;
}

/** Reads the value a pointer names. Throws with a reason that never includes the value. */
export function readPointer(name: string, pointer: string, env: NodeJS.ProcessEnv = process.env): string {
  const { key } = splitPointer(pointer);
  const text = fs.readFileSync(resolvePointerPath(pointer, env), 'utf8');
  const pairs = parseKeyValueFile(text);
  let value: string | undefined;
  if (key) {
    if (!pairs.has(key)) throw new Error(`the file has no ${key} line`);
    value = pairs.get(key);
  } else if (pairs.size > 0) {
    if (!pairs.has(name)) throw new Error(`the file has no ${name} line; name the line as <path>#<KEY>`);
    value = pairs.get(name);
  } else {
    value = text.split('\n').find((line) => line.trim() && !line.trim().startsWith('#'))?.trim();
  }
  if (!value) throw new Error('the value is empty');
  return value;
}

export function hydrateSecretsFromPointers(
  env: NodeJS.ProcessEnv = process.env,
  log: (message: string) => void = (m) => console.warn(m)
): PointerResult[] {
  return POINTER_CREDENTIALS.map((name): PointerResult => {
    const pointer = env[`${name}_FILE`]?.trim();
    if (env[name]?.trim()) return { name, source: 'environment', pointer };
    if (!pointer) return { name, source: 'unset' };
    try {
      env[name] = readPointer(name, pointer, env);
      return { name, source: 'pointer', pointer };
    } catch (error) {
      const reason = error instanceof Error ? error.message : String(error);
      // The path is logged; the value never is.
      log(
        `[config] ${name} is not set: ${name}_FILE points to ${resolvePointerPath(pointer, env)}` +
          `${splitPointer(pointer).key ? ` (line ${splitPointer(pointer).key})` : ''}, which could not be read (${reason}).`
      );
      return { name, source: 'unreadable', pointer };
    }
  });
}
