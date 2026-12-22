/**
 * Finds what the assistant may answer from: passages anywhere in the ZIMs in
 * scope, whether or not their articles were ever opened, and the person's own
 * notes. ZIMs the shell keeps are searched through its word index; the rest are
 * already in memory.
 */
import { htmlToArticleBlocks } from '../lib/storageDb';
import type { LibraryPort } from '../platform/ports';
import type { AnchoredNote, ArticleBlock, ZimArchive, ZimArticle } from '../types/enzime';
import type { ChatSource } from './types';

const STOP_WORDS = new Set(
  ('a an and any are as at be been but by can could did do does for from had has have how i if in into is it its ' +
    'may me my need no not of on or our should so than that the their them then there these they this to use used ' +
    'using was we were what when where which who why will with would you your tell about explain much many')
    .split(' ')
);
const ARTICLES_PER_ZIM = 4;
const ARTICLES_IN_ALL = 8;

export interface RetrievalScope {
  zimIds: string[];
  currentArticleId?: string;
}

export interface Found {
  sources: ChatSource[];
  /** ZIMs whose word index is still being built, so more may turn up later. */
  stillReading: string[];
}

/** Meaningful words, shortened to a stem so "irrigate" meets "irrigation". */
export function searchTerms(question: string): string[] {
  const words = question.toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u);
  const stems = words
    .filter((w) => w && !STOP_WORDS.has(w) && (w.length > 2 || /\d/.test(w)))
    .map((w) => (w.length > 5 ? w.replace(/(?:ations?|ating|ated|ates?|ings?|ed|ies|es|s)$/u, '') : w.replace(/s$/u, '')));
  return [...new Set(stems.filter(Boolean))].slice(0, 10);
}

interface Candidate {
  key: string;
  words: string[];
  source: Omit<ChatSource, 'n'>;
  boost: number;
}

const wordsOf = (text: string): string[] => text.toLowerCase().normalize('NFKC').split(/[^\p{L}\p{N}]+/u).filter(Boolean);

/** BM25 over the candidates, with words matched from their start. */
function rank(candidates: Candidate[], terms: string[]): Array<{ candidate: Candidate; score: number }> {
  const count = Math.max(1, candidates.length);
  const average = candidates.reduce((sum, c) => sum + c.words.length, 0) / count || 1;
  const counts = candidates.map((c) => terms.map((t) => c.words.filter((w) => w.startsWith(t)).length));
  const idf = terms.map((_, i) => {
    const holding = counts.filter((row) => row[i] > 0).length;
    return Math.log(1 + (count - holding + 0.5) / (holding + 0.5));
  });
  return candidates
    .map((candidate, at) => {
      const matched = counts[at].filter((n) => n > 0).length;
      const base = counts[at].reduce((sum, n, i) => {
        if (n === 0) return sum;
        const length = 1.2 * (0.25 + (0.75 * candidate.words.length) / average);
        return sum + idf[i] * ((n * 2.2) / (n + length));
      }, 0);
      return { candidate, score: matched === 0 ? 0 : base * (0.4 + (0.6 * matched) / terms.length) + candidate.boost };
    })
    .filter((r) => r.score > 0)
    .sort((a, b) => b.score - a.score);
}

function passages(article: Pick<ZimArticle, 'id' | 'zimId' | 'title' | 'blocks'>, current: boolean): Candidate[] {
  let heading = '';
  const out: Candidate[] = [];
  for (const block of article.blocks as ArticleBlock[]) {
    if (block.type === 'heading') {
      heading = block.content;
      continue;
    }
    out.push({
      key: `${article.id}#${block.semanticAnchor}`,
      words: wordsOf(`${article.title} ${heading} ${block.content}`),
      boost: current ? 0.4 : 0,
      source: {
        kind: 'passage',
        id: block.semanticAnchor,
        zimId: article.zimId,
        articleId: article.id,
        articleTitle: article.title,
        semanticAnchor: block.semanticAnchor,
        label: heading || block.semanticLabel,
        text: block.content,
      },
    });
  }
  return out;
}

/** Article keys in one shell-kept ZIM, best first: all words together, then fewer, until there are enough. */
async function articleKeys(library: LibraryPort, zimId: string, terms: string[]) {
  const scores = new Map<string, number>();
  let complete = true;
  const look = async (query: string, weight: number) => {
    const [text, titles] = await Promise.all([
      library.searchText(zimId, query.slice(0, 120), 0, ARTICLES_PER_ZIM),
      library.searchTitles(zimId, query.slice(0, 120), 0, ARTICLES_PER_ZIM),
    ]);
    complete = complete && text.complete;
    [...titles.items, ...text.items].forEach((hit, at) => {
      scores.set(hit.articleKey, (scores.get(hit.articleKey) ?? 0) + weight / (1 + at));
    });
  };
  await look(terms.join(' '), 3);
  if (scores.size < ARTICLES_PER_ZIM && terms.length > 2) {
    for (let i = 0; i < terms.length - 1 && i < 4; i += 1) await look(`${terms[i]} ${terms[i + 1]}`, 1.5);
  }
  if (scores.size < ARTICLES_PER_ZIM && terms.length > 1) {
    for (const term of terms.slice(0, 5)) await look(term, 0.6);
  }
  return { keys: [...scores].sort((a, b) => b[1] - a[1]).slice(0, ARTICLES_PER_ZIM), complete };
}

export async function gatherSources(params: {
  question: string;
  scope: RetrievalScope;
  library: LibraryPort;
  archives: ZimArchive[];
  articles: ZimArticle[];
  notes: AnchoredNote[];
  limit: { passages: number; notes: number };
}): Promise<Found> {
  const { scope, library, articles, notes } = params;
  const terms = searchTerms(params.question);
  if (terms.length === 0) return { sources: [], stillReading: [] };
  const inScope = params.archives.filter((a) => scope.zimIds.includes(a.id));
  const shellIds = new Set(library.keepsBooks ? inScope.filter((a) => a.keptBy === 'shell').map((a) => a.id) : []);

  const candidates = new Map<string, Candidate>();
  const add = (list: Candidate[]) => list.forEach((c) => candidates.set(c.key, c));
  for (const article of articles) {
    if (scope.zimIds.includes(article.zimId)) add(passages(article, article.id === scope.currentArticleId));
  }

  const stillReading: string[] = [];
  const wanted: Array<{ zimId: string; key: string; score: number }> = [];
  await Promise.all(
    [...shellIds].map(async (zimId) => {
      const found = await articleKeys(library, zimId, terms).catch(() => null);
      if (!found) return;
      if (!found.complete) stillReading.push(inScope.find((a) => a.id === zimId)?.title ?? zimId);
      wanted.push(...found.keys.map(([key, score]) => ({ zimId, key, score })));
    })
  );
  wanted.sort((a, b) => b.score - a.score);
  await Promise.all(
    wanted.slice(0, ARTICLES_IN_ALL).map(async ({ zimId, key }) => {
      const loaded = (id: string) => articles.some((a) => a.id === id && a.blocks.length > 0);
      if (loaded(`${zimId}::${key}`)) return;
      const got = await library.article(zimId, key).catch(() => null);
      if (!got) return;
      // A redirect answers with the article it leads to.
      const id = `${zimId}::${got.articleKey}`;
      if (!loaded(id)) add(passages({ id, zimId, title: got.title, blocks: htmlToArticleBlocks(got.articleKey, got.html) }, false));
    })
  );

  const bestPassages = rank([...candidates.values()], terms).slice(0, params.limit.passages);
  const near = new Set([scope.currentArticleId, ...bestPassages.map((p) => p.candidate.source.articleId)]);
  const bestNotes = rank(
    notes
      .filter((n) => n.htmlContent.trim())
      .map((n) => ({
        key: n.id,
        words: wordsOf(`${n.articleTitle} ${n.semanticLabel} ${n.quoteText ?? ''} ${n.htmlContent}`),
        boost: near.has(n.articleId) ? 0.8 : 0,
        source: {
          kind: 'note' as const,
          id: n.id,
          zimId: n.zimId,
          articleId: n.articleId,
          articleTitle: n.articleTitle,
          semanticAnchor: n.semanticAnchor,
          label: n.semanticLabel,
          text: n.htmlContent,
        },
      })),
    terms
  ).slice(0, params.limit.notes);

  return {
    sources: [...bestPassages, ...bestNotes].map((r, i) => ({ ...r.candidate.source, n: i + 1 })),
    stillReading,
  };
}
