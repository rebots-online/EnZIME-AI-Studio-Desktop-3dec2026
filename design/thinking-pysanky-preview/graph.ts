/**
 * Derives a graph from a ZIM's articles with nothing stored beforehand: no embeddings,
 * no triples, no model. Every edge comes from the articles' own structure or wording.
 * Preview code for the thinking pysanky view; not part of the release build.
 */
export interface SourceArticle {
  slug: string;
  title: string;
  domain: string;
  topic: string;
  html: string;
}

export type NodeKind = 'article' | 'section' | 'term' | 'source';
export type EdgeKind = 'link' | 'section' | 'term' | 'source';

export interface GraphNode {
  id: string;
  kind: NodeKind;
  title: string;
  group: string;
  article?: number;
}

export interface GraphEdge {
  a: number;
  b: number;
  kind: EdgeKind;
  /** Subject, relation, object: the triple this edge stands for. */
  relation: string;
  weight: number;
}

export interface DerivedGraph {
  nodes: GraphNode[];
  edges: GraphEdge[];
  /** Wording nearness between articles, 0 to 1 (cosine of TF-IDF vectors). */
  nearness: Float32Array[];
  articleCount: number;
  buildMs: number;
}

const STOP = new Set(
  ('a an and are as at be been but by can could do does for from had has have how if in into is it its may more most must ' +
    'no not of on one or other our out over should so some such than that the their them then there these they this those ' +
    'to up use used was were what when where which while who will with would you your about after all also any before ' +
    'each first get keep less make many much need only same take two very check sources source day days hours hour per run inside carry').split(' '),
);

export function textOf(html: string): string {
  return html
    .replace(/<svg[\s\S]*?<\/svg>/gi, ' ')
    .replace(/<[^>]+>/g, ' ')
    .replace(/&[a-z#0-9]+;/gi, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

function stem(word: string): string {
  if (word.length > 5 && word.endsWith('ies')) return word.slice(0, -3) + 'y';
  if (word.length > 4 && word.endsWith('es') && !word.endsWith('ses')) return word.slice(0, -1);
  if (word.length > 3 && word.endsWith('s') && !word.endsWith('ss')) return word.slice(0, -1);
  return word;
}

function termsOf(text: string): string[] {
  const out: string[] = [];
  for (const raw of text.toLowerCase().match(/[a-z][a-z-]{2,}/g) ?? []) {
    if (!STOP.has(raw)) out.push(stem(raw));
  }
  return out;
}

function sourcesOf(html: string): string[] {
  const block = /<h2>Sources<\/h2>\s*<ul>([\s\S]*?)<\/ul>/i.exec(html);
  if (!block) return [];
  const found: string[] = [];
  for (const item of block[1].match(/<li>([\s\S]*?)<\/li>/gi) ?? []) {
    const text = textOf(item);
    // A note that says there is no published source is not a citation.
    if (/\bno (single )?published source\b/i.test(text)) continue;
    const publisher = text.split(',')[0].trim();
    if (publisher.length > 2 && publisher.length < 70) found.push(publisher);
  }
  return found;
}

function linksOf(html: string): string[] {
  const out: string[] = [];
  for (const m of html.matchAll(/<a\s[^>]*href="([^"#?]+)[^"]*"/gi)) {
    if (!/^[a-z]+:/i.test(m[1])) out.push(decodeURIComponent(m[1]).replace(/^(\.\.\/|\.\/|\/)+/, '').replace(/^[A-Z]\//, ''));
  }
  return out;
}

export function deriveGraph(articles: SourceArticle[]): DerivedGraph {
  const started = performance.now();
  const nodes: GraphNode[] = [];
  const edges: GraphEdge[] = [];
  const index = new Map<string, number>();
  const node = (id: string, make: () => GraphNode): number => {
    let i = index.get(id);
    if (i === undefined) {
      i = nodes.length;
      nodes.push(make());
      index.set(id, i);
    }
    return i;
  };

  articles.forEach((a, i) => node(`article:${a.slug}`, () => ({ id: a.slug, kind: 'article', title: a.title, group: a.domain, article: i })));

  // Section: the grouping the ZIM already declares for each article.
  articles.forEach((a, i) => {
    const hub = node(`section:${a.domain}`, () => ({ id: `section:${a.domain}`, kind: 'section', title: a.domain, group: a.domain }));
    edges.push({ a: i, b: hub, kind: 'section', relation: `${a.title} — part of — ${a.domain}`, weight: 1 });
  });

  // Links: hyperlinks from one article to another.
  articles.forEach((a, i) => {
    for (const target of new Set(linksOf(a.html))) {
      const j = index.get(`article:${target}`);
      if (j !== undefined && j !== i) {
        edges.push({ a: i, b: j, kind: 'link', relation: `${a.title} — links to — ${articles[j].title}`, weight: 1 });
      }
    }
  });

  // Shared sources: two articles that cite the same publisher.
  const cited = new Map<string, number[]>();
  articles.forEach((a, i) => {
    for (const s of new Set(sourcesOf(a.html))) cited.set(s, [...(cited.get(s) ?? []), i]);
  });
  for (const [publisher, users] of cited) {
    if (users.length < 2) continue;
    const hub = node(`source:${publisher}`, () => ({ id: `source:${publisher}`, kind: 'source', title: publisher, group: 'Sources' }));
    for (const i of users) edges.push({ a: i, b: hub, kind: 'source', relation: `${articles[i].title} — cites — ${publisher}`, weight: 0.6 });
  }

  // Wording: TF-IDF vectors, used for nearness and for the terms a few articles share.
  const counts = articles.map((a) => {
    const tf = new Map<string, number>();
    for (const t of termsOf(`${a.title} ${a.title} ${textOf(a.html.replace(/<h2>Sources<\/h2>[\s\S]*$/i, ''))}`)) tf.set(t, (tf.get(t) ?? 0) + 1);
    return tf;
  });
  const df = new Map<string, number>();
  for (const tf of counts) for (const t of tf.keys()) df.set(t, (df.get(t) ?? 0) + 1);
  const n = articles.length;
  const vectors = counts.map((tf) => {
    const v = new Map<string, number>();
    let norm = 0;
    for (const [t, c] of tf) {
      const w = (1 + Math.log(c)) * Math.log((n + 1) / (df.get(t)! + 0.5));
      v.set(t, w);
      norm += w * w;
    }
    norm = Math.sqrt(norm) || 1;
    for (const [t, w] of v) v.set(t, w / norm);
    return v;
  });
  const nearness = articles.map(() => new Float32Array(n));
  for (let i = 0; i < n; i++) {
    nearness[i][i] = 1;
    for (let j = i + 1; j < n; j++) {
      let dot = 0;
      for (const [t, w] of vectors[i]) dot += w * (vectors[j].get(t) ?? 0);
      nearness[i][j] = nearness[j][i] = dot;
    }
  }

  // Shared terms: a distinctive word that between two and six articles lean on.
  const scored: Array<{ term: string; users: number[]; score: number }> = [];
  for (const [term, d] of df) {
    if (d < 2 || d > Math.max(2, Math.min(6, Math.floor(n / 3)))) continue;
    const users: number[] = [];
    let score = 0;
    vectors.forEach((v, i) => {
      const w = v.get(term) ?? 0;
      if (w > 0.05 && (counts[i].get(term) ?? 0) >= 2) {
        users.push(i);
        score += w;
      }
    });
    if (users.length >= 2) scored.push({ term, users, score });
  }
  scored.sort((x, y) => y.score - x.score);
  for (const { term, users } of scored.slice(0, Math.max(8, Math.round(n * 0.9)))) {
    const hub = node(`term:${term}`, () => ({ id: `term:${term}`, kind: 'term', title: term, group: 'Shared terms' }));
    for (const i of users) edges.push({ a: i, b: hub, kind: 'term', relation: `${articles[i].title} — mentions — ${term}`, weight: 0.5 });
  }

  return { nodes, edges, nearness, articleCount: n, buildMs: performance.now() - started };
}

/** Hops from one node to every other over the edge kinds that are switched on. */
export function hopsFrom(graph: DerivedGraph, start: number, kinds: Set<EdgeKind>): Int16Array {
  const hops = new Int16Array(graph.nodes.length).fill(-1);
  const next: number[][] = graph.nodes.map(() => []);
  for (const e of graph.edges) {
    if (!kinds.has(e.kind)) continue;
    next[e.a].push(e.b);
    next[e.b].push(e.a);
  }
  hops[start] = 0;
  const queue = [start];
  while (queue.length) {
    const at = queue.shift()!;
    for (const to of next[at]) {
      if (hops[to] < 0) {
        hops[to] = hops[at] + 1;
        queue.push(to);
      }
    }
  }
  return hops;
}

export type Vec3 = [number, number, number];

/**
 * Lays the nodes out in three dimensions. Edges pull their ends together; with `byNearness`,
 * every pair of articles is also pulled toward a distance that grows as their wording differs.
 */
export function layout(graph: DerivedGraph, kinds: Set<EdgeKind>, byNearness: boolean): Vec3[] {
  let seed = 20261226;
  const rand = () => ((seed = (seed * 1664525 + 1013904223) >>> 0) / 4294967296 - 0.5);
  const pos: Vec3[] = graph.nodes.map(() => [rand() * 600, rand() * 600, rand() * 600]);
  const count = pos.length;
  const pull = (i: number, j: number, rest: number, strength: number, force: Vec3[]) => {
    const dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1], dz = pos[j][2] - pos[i][2];
    const dist = Math.sqrt(dx * dx + dy * dy + dz * dz) || 1;
    const f = ((dist - rest) / dist) * strength;
    force[i][0] += dx * f; force[i][1] += dy * f; force[i][2] += dz * f;
    force[j][0] -= dx * f; force[j][1] -= dy * f; force[j][2] -= dz * f;
  };
  for (let step = 0; step < 320; step++) {
    const force: Vec3[] = pos.map(() => [0, 0, 0]);
    for (let i = 0; i < count; i++) {
      for (let j = i + 1; j < count; j++) {
        const dx = pos[j][0] - pos[i][0], dy = pos[j][1] - pos[i][1], dz = pos[j][2] - pos[i][2];
        const d2 = dx * dx + dy * dy + dz * dz + 1;
        const push = 26000 / (d2 * Math.sqrt(d2));
        force[i][0] -= dx * push; force[i][1] -= dy * push; force[i][2] -= dz * push;
        force[j][0] += dx * push; force[j][1] += dy * push; force[j][2] += dz * push;
      }
    }
    for (const e of graph.edges) if (kinds.has(e.kind)) pull(e.a, e.b, byNearness ? 150 : 120, (byNearness ? 0.01 : 0.05) * e.weight, force);
    if (byNearness) {
      for (let i = 0; i < graph.articleCount; i++) {
        for (let j = i + 1; j < graph.articleCount; j++) pull(i, j, 90 + 620 * (1 - Math.min(1, graph.nearness[i][j] * 2.2)), 0.03, force);
      }
    }
    const cool = 1 - step / 320;
    for (let i = 0; i < count; i++) {
      for (let k = 0; k < 3; k++) pos[i][k] += Math.max(-30, Math.min(30, force[i][k])) * cool - pos[i][k] * 0.002;
    }
  }
  return pos;
}
