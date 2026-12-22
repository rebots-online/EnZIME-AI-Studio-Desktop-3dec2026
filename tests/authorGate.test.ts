import { test } from 'node:test';
import assert from 'node:assert/strict';
import { canAuthor } from '../src/lib/authorGate';

test('the editor is part of the upgrade where the upgrade can be bought', () => {
  assert.equal(canAuthor(false, true), false);
  assert.equal(canAuthor(true, true), true);
});

test('a build with no store keeps the editor open', () => {
  assert.equal(canAuthor(false, false), true);
});
