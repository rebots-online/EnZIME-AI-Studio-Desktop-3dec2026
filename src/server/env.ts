/**
 * The server's configuration, read in the same order as every build step
 * (scripts/app_env.py): process environment, `.env`, the secrets file a
 * `*_CREDENTIALS` key points to, the edition file `.env.<APP_EDITION>`, then
 * the committed defaults in `.env.example`. An empty value means "not set
 * here" and falls through to the next source.
 */
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';

type Values = Record<string, string>;

function parse(file: string): Values {
  const out: Values = {};
  if (!fs.existsSync(file)) return out;
  for (const raw of fs.readFileSync(file, 'utf8').split(/\r?\n/)) {
    const line = raw.trim();
    if (!line || line.startsWith('#') || !line.includes('=')) continue;
    const at = line.indexOf('=');
    let value = line.slice(at + 1).trim();
    if (value.length >= 2 && value[0] === value[value.length - 1] && (value[0] === '"' || value[0] === "'")) {
      value = value.slice(1, -1);
    }
    if (value !== '') out[line.slice(0, at).trim()] = value;
  }
  return out;
}

/** `~/Admin-Manual/…`; ADMIN_MANUAL_ROOT moves the manual. */
function pointedFile(pointer: string): string {
  const manual = process.env.ADMIN_MANUAL_ROOT;
  if (manual && pointer.startsWith('~/Admin-Manual/')) {
    return path.join(manual, pointer.slice('~/Admin-Manual/'.length));
  }
  return pointer.startsWith('~/') ? path.join(os.homedir(), pointer.slice(2)) : path.resolve(pointer);
}

/** Fills `process.env` with every configured value it does not already hold. */
export function loadServerEnv(root = process.cwd()): void {
  const defaults = parse(path.join(root, '.env.example'));
  const local = parse(path.join(root, '.env'));
  const edition = process.env.APP_EDITION || local.APP_EDITION || defaults.APP_EDITION || '';
  const overlay = /^[a-z0-9-]+$/.test(edition) ? parse(path.join(root, `.env.${edition}`)) : {};
  const pointers: Values = { ...defaults, ...overlay, ...local };
  const secrets: Values = {};
  for (const [key, value] of Object.entries(pointers)) {
    const pointer = process.env[key] || value;
    if (key.endsWith('_CREDENTIALS') && pointer) Object.assign(secrets, parse(pointedFile(pointer)));
  }
  const merged: Values = { ...defaults, ...overlay, ...secrets, ...local };
  for (const [key, value] of Object.entries(merged)) {
    if (!process.env[key]) process.env[key] = value;
  }
}

export const setting = (key: string): string => (process.env[key] ?? '').trim();
