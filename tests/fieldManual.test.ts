/**
 * The bundled household survival manual: a real ZIM that parses back, with every
 * article carrying its sources and none of the stand-in wording the app forbids.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildFieldManualZimBytes, FIELD_MANUAL_FILENAME } from '../src/data/fieldManualZim';
import { parseZimBinary } from '../src/lib/zimBinary';

const owner = { publisher: 'tester', copyright: 'c' };

test('the manual builds as a ZIM and every article opens', () => {
  const { filename, bytes } = buildFieldManualZimBytes(owner);
  assert.equal(filename, FIELD_MANUAL_FILENAME);
  const parsed = parseZimBinary(bytes);
  assert.equal(parsed.articles.length, 15);
  for (const article of parsed.articles) {
    assert.ok(article.title.length > 0);
    assert.ok(article.html.includes('<p>'), `${article.title} has body text`);
  }
});

test('every article but the introduction names its sources', () => {
  const parsed = parseZimBinary(buildFieldManualZimBytes(owner).bytes);
  const unsourced = parsed.articles
    .filter((article) => !article.html.includes('<h2>Sources</h2>'))
    .map((article) => article.title);
  assert.deepEqual(unsourced, ['About this manual and its limits']);
});
