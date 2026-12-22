/**
 * The ZIM editor's save step: every saved file is a new ZIM that opens again
 * with the edited text, and the source is never named as the output.
 */
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEditedZim, blocksToHtml, editedZimFilename } from '../src/lib/zimEdit';
import { buildZimBinary, parseZimBinary } from '../src/lib/zimBinary';

const now = new Date('2026-12-22T21:40:00Z');
const base = { description: 'd', language: 'en', creator: 'tester', now };

function source() {
  const articles = [
    { slug: 'water', title: 'Water', domain: 'Water', topic: 'Treatment', html: '<p>Boil water for one minute.</p>' },
    { slug: 'fire', title: 'Fire', domain: 'Camp', topic: 'Fire', html: '<p>Clear a ring of ground.</p>' },
  ];
  const bytes = buildZimBinary({ name: 'field', title: 'Field', description: 'x', language: 'en', creator: 'x', license: 'CC BY-SA 4.0', articles });
  return { articles, bytes };
}

test('blocks become the HTML the reader parses, with text escaped', () => {
  const html = blocksToHtml([
    { type: 'heading', content: 'Step <one>', semanticLabel: '' },
    { type: 'paragraph', content: '  Fill & boil  ', semanticLabel: '' },
    { type: 'caution', content: 'Hot', semanticLabel: 'Burns' },
    { type: 'paragraph', content: '   ', semanticLabel: '' },
  ]);
  assert.equal(
    html,
    '<h2>Step &lt;one&gt;</h2>\n<p>Fill &amp; boil</p>\n<div data-block-type="caution" data-label="Burns"><p>Hot</p></div>'
  );
});

test('an edited copy reopens with the edit and keeps every other article', () => {
  const src = source();
  const parsedSource = parseZimBinary(src.bytes);
  const out = buildEditedZim({
    ...base,
    mode: 'copy',
    title: 'Field (edited)',
    derivedFrom: 'field.zim',
    license: 'CC BY-SA 4.0',
    sourceArticles: src.articles,
    edited: [{ slug: 'water', title: 'Water', domain: 'Water', topic: 'Treatment', blocks: [{ type: 'paragraph', content: 'Boil water for three minutes above 2000 m.', semanticLabel: '' }] }],
  });
  assert.equal(out.filename, 'field_edited_202612222140.zim');
  const reopened = parseZimBinary(out.bytes);
  assert.equal(reopened.articles.length, parsedSource.articles.length);
  const water = reopened.articles.find((a) => a.url === 'water')!;
  assert.match(water.html, /three minutes above 2000 m/);
  assert.match(reopened.articles.find((a) => a.url === 'fire')!.html, /Clear a ring of ground/);
  assert.equal(reopened.metadata.DerivedFrom, 'field.zim');
  assert.equal(reopened.metadata.License, 'CC BY-SA 4.0');
  assert.equal(reopened.metadata.Date, '2026-12-22');
});

test('a companion holds only the edited articles of a large source', () => {
  const out = buildEditedZim({
    ...base,
    mode: 'companion',
    title: 'Wikipedia · my edits',
    derivedFrom: 'wikipedia_en_all.zim',
    edited: [{ slug: 'A/Water', title: 'Water', domain: 'Wiki', topic: 'Science', blocks: [{ type: 'paragraph', content: 'My corrected text.', semanticLabel: '' }] }],
  });
  assert.equal(out.filename, 'wikipedia_en_all_edits_202612222140.zim');
  const reopened = parseZimBinary(out.bytes);
  assert.equal(reopened.articles.length, 1);
  assert.match(reopened.articles[0].html, /My corrected text/);
});

test('a new ZIM written from scratch reopens with its title and articles', () => {
  const out = buildEditedZim({
    ...base,
    mode: 'new',
    title: 'Street Plan: Water Shut-offs',
    license: 'All rights reserved',
    edited: [
      { slug: 'shutoffs', title: 'Shut-offs', domain: 'Neighbourhood', topic: 'Water', blocks: [
        { type: 'heading', content: 'Main valve', semanticLabel: '' },
        { type: 'paragraph', content: 'Under the north kerb box.', semanticLabel: '' },
      ] },
    ],
  });
  assert.equal(out.filename, 'street_plan_water_shut_offs_202612222140.zim');
  const reopened = parseZimBinary(out.bytes);
  assert.equal(reopened.metadata.Title, 'Street Plan: Water Shut-offs');
  assert.equal(reopened.metadata.DerivedFrom, undefined);
  assert.match(reopened.articles[0].html, /<h2>Main valve<\/h2>/);
});

test('the output name is never the source name, and empty saves are refused', () => {
  assert.notEqual(editedZimFilename({ mode: 'copy', title: 'x', derivedFrom: 'field.zim', now }), 'field.zim');
  assert.throws(() => buildEditedZim({ ...base, mode: 'new', title: 'x', edited: [] }), /nothing to save/);
  assert.throws(
    () => buildEditedZim({ ...base, mode: 'new', title: 'x', edited: [{ slug: 'a', title: 'a', domain: 'd', topic: 't', blocks: [{ type: 'paragraph', content: ' ', semanticLabel: '' }] }] }),
    /at least one passage/
  );
});
