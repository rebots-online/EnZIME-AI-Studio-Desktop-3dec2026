// Writes an imported knowledge space (space-data.js from import_markdown.py) into one ZIM:
// every note as an article, plus the knowledge bundle under X/enzime/ that other readers ignore.
//   node make_zim.mjs SPACE_DATA_JS OUT.zim [path to zimBinary.ts]
// Preview tooling for the thinking pysanky view; not part of the release build.
import { readFileSync, writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { resolve } from 'node:path';

const [, , dataPath, outPath, writerPath] = process.argv;
const writer = resolve(writerPath ?? new URL('../../../src/lib/zimBinary.ts', import.meta.url).pathname);
const { buildZimBinary } = await import(pathToFileURL(writer).href);
const text = readFileSync(dataPath, 'utf8');
const S = JSON.parse(text.slice(text.indexOf('{'), text.lastIndexOf('}') + 1));
const N = S.titles.length, enc = new TextEncoder();
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const slug = (i) => `note/${i}`;
const byTitle = new Map(S.titles.map((t, i) => [t.toLowerCase(), i]));

const articles = S.titles.map((title, i) => {
  // Links between notes are matched on the original text and take the destination the importer
  // resolved for that exact link (S.linkTargets), so same-named files and front-matter titles go
  // to the right note. Text and labels are escaped exactly once. Data written before the importer
  // recorded destinations falls back to wikilinks by title.
  const raw = S.texts[i] || '', known = S.linkTargets?.[i];
  let body = '', last = 0;
  for (const m of raw.matchAll(/\[\[([^\]|#]+)(?:#[^\]|]*)?(?:\|([^\]]+))?\]\]|\[([^\]]+)\]\((?![a-z][a-z0-9+.-]*:)([^)#\s]+\.md)(?:#[^)]*)?\)/gi)) {
    const wiki = m[1] !== undefined;
    const j = known ? known[(wiki ? 'w:' : 'm:') + (wiki ? m[1] : m[4])] : wiki ? byTitle.get(m[1].trim().toLowerCase()) : undefined;
    if (!wiki && j === undefined) continue;
    const label = esc(wiki ? m[2] ?? m[1] : m[3]);
    body += esc(raw.slice(last, m.index)) + (j === undefined ? label : `<a href="../${slug(j)}">${label}</a>`);
    last = m.index + m[0].length;
  }
  body += esc(raw.slice(last));
  const tag = S.tags[i][0] ?? '';
  return {
    slug: slug(i), title, domain: S.groups[S.group[i]] || 'Untagged', topic: tag || 'Untagged',
    html: `<h1>${esc(title)}</h1>\n${body.split(/\n{2,}/).map((p) => `<p>${p.replace(/\n/g, '<br>')}</p>`).join('\n')}`,
  };
});
articles.push({
  slug: 'index', title: S.name, domain: 'Start', topic: 'Start',
  html: `<h1>${esc(S.name)}</h1><p>${N} notes in ${S.regions[0].length} regions.</p><ul>${S.regions[0].map((r) => `<li>${esc(r.name)} (${r.count})</li>`).join('')}</ul>`,
});

const set = 'main';
const vectors = Uint8Array.from(Buffer.from(S.vectors, 'base64'));
const extent = S.pos.reduce((m, v) => Math.max(m, Math.abs(v)), 1);
const layout = new Int16Array(S.pos.map((v) => Math.round((v / extent) * 32767)));
const knn = new Uint8Array(N * S.k * 5), kv = new DataView(knn.buffer);
for (let n = 0; n < N * S.k; n++) { kv.setUint32(n * 5, S.knn[n], true); knn[n * 5 + 4] = Math.max(0, Math.min(255, Math.round(S.knnSim[n] * 255))); }
const triples = [];
for (let i = 0; i < S.links.length; i += 2) triples.push(JSON.stringify([slug(S.links[i]), 'links', slug(S.links[i + 1])]));
S.tags.forEach((tags, i) => tags.forEach((t) => triples.push(JSON.stringify([slug(i), 'tagged', t]))));
const bytes = (a) => new Uint8Array(a.buffer, a.byteOffset, a.byteLength);
const bin = 'application/octet-stream', json = 'application/json';
const extra = (url, mimeType, data) => ({ namespace: 'X', url: `enzime/${url}`, mimeType, data });

const zim = buildZimBinary({
  name: 'imported-knowledge-space', title: S.name, description: `${N} notes with graph and vectors`, language: 'eng', creator: 'EnZIME importer',
  mainPageSlug: 'index', articles,
  extraEntries: [
    extra('knowledge.json', json, enc.encode(JSON.stringify({
      version: 1, passages: N, passageIds: 'passages.json',
      sets: [{ id: set, model: S.embedding, dims: S.dims, encoding: 'int8, unit length times 127', neighbours: S.k, neighbourRecord: 'uint32 passage, uint8 similarity times 255', layoutScale: extent, layoutEncoding: 'int16 xyz, value / 32767 * layoutScale' }],
      regions: S.regions, structure: 'triples.jsonl',
    }))),
    extra('passages.json', json, enc.encode(JSON.stringify(S.titles.map((_, i) => slug(i))))),
    extra(`vec/${set}.i8`, bin, vectors),
    extra(`knn/${set}.bin`, bin, knn),
    extra(`layout/${set}.i16`, bin, bytes(layout)),
    extra('triples.jsonl', 'application/jsonl', enc.encode(triples.join('\n'))),
  ],
});
writeFileSync(outPath, zim);
console.log(`written ${outPath}: ${(zim.length / 1048576).toFixed(1)} MB, ${articles.length} articles, ${triples.length} graph statements, ${N} vectors of ${S.dims} dimensions`);
