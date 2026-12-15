import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import test from 'node:test';
import {
  POINTER_CREDENTIALS,
  hydrateSecretsFromPointers,
  resolvePointerPath,
} from '../src/server/secretPointers.ts';

const exampleFile = path.resolve(import.meta.dirname, '..', '.env.example');

function parseEnv(text: string): Map<string, string> {
  const out = new Map<string, string>();
  for (const raw of text.split('\n')) {
    const line = raw.trim();
    if (!line || line.startsWith('#')) continue;
    const at = line.indexOf('=');
    if (at < 0) continue;
    out.set(line.slice(0, at).trim(), line.slice(at + 1).trim().replace(/^"|"$/g, ''));
  }
  return out;
}

test('the example env file holds pointers, never credential values', () => {
  const example = parseEnv(fs.readFileSync(exampleFile, 'utf8'));
  for (const name of POINTER_CREDENTIALS) {
    assert.equal(example.has(name), false, `${name} must not appear; use ${name}_FILE`);
    const pointer = example.get(`${name}_FILE`);
    assert.ok(pointer, `${name}_FILE is missing`);
    assert.match(pointer, /^CREDENTIALS\//, `${name}_FILE must point into Admin-Manual CREDENTIALS`);
  }
  for (const [key, value] of example) {
    if (key.endsWith('_FILE')) continue;
    if (/(SECRET|PRIVATE|TOKEN|PASSWORD|API_KEY|WEBHOOK_AUTH)/.test(key)) {
      assert.equal(value, '', `${key} looks like a credential and must not carry a value`);
    }
    assert.doesNotMatch(value, /^(sk_|rcb_|AIza|-----BEGIN)/, `${key} carries a credential value`);
  }
});

test('pointers resolve against ADMIN_MANUAL_ROOT and expand ~', () => {
  const env = { ADMIN_MANUAL_ROOT: '~/Admin-Manual' };
  assert.equal(
    resolvePointerPath('CREDENTIALS/RevenueCat/EnZIME/secret_key', env),
    path.join(os.homedir(), 'Admin-Manual/CREDENTIALS/RevenueCat/EnZIME/secret_key')
  );
  assert.equal(resolvePointerPath('/abs/key', env), '/abs/key');
  assert.equal(resolvePointerPath('~/k', env), path.join(os.homedir(), 'k'));
});

test('a pointer is read into the environment; an injected value wins; a bad pointer is reported', () => {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'enzime-pointers-'));
  fs.mkdirSync(path.join(dir, 'CREDENTIALS'));
  fs.writeFileSync(path.join(dir, 'CREDENTIALS/secret'), 'from-file\n');
  const warnings: string[] = [];
  const env: NodeJS.ProcessEnv = {
    ADMIN_MANUAL_ROOT: dir,
    REVENUECAT_SECRET_KEY_FILE: 'CREDENTIALS/secret',
    GEMINI_API_KEY: 'injected',
    GEMINI_API_KEY_FILE: 'CREDENTIALS/secret',
    REVENUECAT_WEBHOOK_AUTH_FILE: 'CREDENTIALS/absent',
  };
  const results = hydrateSecretsFromPointers(env, (m) => warnings.push(m));
  const source = (name: string) => results.find((r) => r.name === name)?.source;

  assert.equal(env.REVENUECAT_SECRET_KEY, 'from-file');
  assert.equal(source('REVENUECAT_SECRET_KEY'), 'pointer');
  assert.equal(env.GEMINI_API_KEY, 'injected');
  assert.equal(source('GEMINI_API_KEY'), 'environment');
  assert.equal(env.REVENUECAT_WEBHOOK_AUTH, undefined);
  assert.equal(source('REVENUECAT_WEBHOOK_AUTH'), 'unreadable');
  assert.equal(source('REVENUECAT_V2_SECRET_KEY'), 'unset');
  assert.equal(warnings.length, 1);
  assert.match(warnings[0], /REVENUECAT_WEBHOOK_AUTH_FILE points to .*absent/);
  assert.doesNotMatch(warnings.join('\n'), /from-file|injected/);
  fs.rmSync(dir, { recursive: true, force: true });
});
