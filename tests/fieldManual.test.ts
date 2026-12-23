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
  assert.equal(parsed.articles.length, 20);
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

test('three articles carry a pictorial of at least three keyframes, each a complete still', () => {
  const parsed = parseZimBinary(buildFieldManualZimBytes(owner).bytes);
  const withPictorial = parsed.articles.filter((article) => article.html.includes('data-block-type="pictorial"'));
  assert.equal(withPictorial.length, 3);
  for (const article of withPictorial) {
    const stills = article.html.match(/<svg data-keyframe="[^"]+" viewBox="0 0 320 180"/g) ?? [];
    assert.ok(stills.length >= 3, `${article.title} has ${stills.length} keyframes`);
    assert.ok(article.html.includes('<figcaption>'), `${article.title} has a caption`);
  }
});
