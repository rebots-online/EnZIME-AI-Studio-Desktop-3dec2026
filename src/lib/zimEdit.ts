/**
 * The ZIM editor's save step: turns edited articles into a new ZIM file.
 *
 * The editor works on the same blocks the reader shows (headings, paragraphs
 * and caution boxes), so what is edited is what is read. Saving never writes
 * over the original ZIM: it builds a new file, which the app keeps in the
 * shared folder like any other ZIM.
 *
 * - `copy`: the whole source ZIM with the edited articles replaced (sources
 *   whose articles are all in the app).
 * - `companion`: only the edited articles, marked as derived from the source
 *   (large ZIMs read from disk one article at a time).
 * - `new`: a new ZIM written from scratch.
 *
 * Pure functions, tested without a device (tests/zimEdit.test.ts).
 */
import type { ArticleBlock } from '../types/enzime';
import { buildZimBinary, type ZimInputArticle } from './zimBinary';

export interface EditedArticle {
  /** Path of the article inside the ZIM; reused when editing, new for a new article. */
  slug: string;
  title: string;
  domain: string;
  topic: string;
  kicker?: string;
  blocks: Pick<ArticleBlock, 'type' | 'content' | 'semanticLabel'>[];
}

export interface EditedZimRequest {
  mode: 'copy' | 'companion' | 'new';
  /** Title shown for the new ZIM. */
  title: string;
  description: string;
  language: string;
  creator: string;
  license?: string;
  attribution?: string;
  /** The source ZIM's file name, recorded as M/DerivedFrom (not for `new`). */
  derivedFrom?: string;
  /** For `copy`: every article of the source; edited ones are replaced by slug. */
  sourceArticles?: ZimInputArticle[];
  edited: EditedArticle[];
  /** Time used in the file name, so two saves never share a name. */
  now: Date;
}

const escapeText = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const escapeAttr = (s: string) => escapeText(s).replace(/"/g, '&quot;');

/** The reader's blocks as ZIM article HTML, in the shape the reader parses back. */
export function blocksToHtml(blocks: EditedArticle['blocks']): string {
  return blocks
    .map((b) => ({ ...b, content: b.content.replace(/\s+/g, ' ').trim() }))
    .filter((b) => b.content.length > 0)
    .map((b) => {
      if (b.type === 'heading') return `<h2>${escapeText(b.content)}</h2>`;
      if (b.type === 'caution') {
        const label = (b.semanticLabel || 'Caution').trim();
        return `<div data-block-type="caution" data-label="${escapeAttr(label)}"><p>${escapeText(b.content)}</p></div>`;
      }
      return `<p>${escapeText(b.content)}</p>`;
    })
    .join('\n');
}

/** A file-name-safe slug from a title. */
export function slugify(title: string): string {
  return (
    title
      .toLowerCase()
      .normalize('NFKD')
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_+|_+$/g, '')
      .slice(0, 48) || 'zim'
  );
}

function stamp(now: Date): string {
  return now.toISOString().slice(0, 16).replace(/[-:T]/g, '');
}

/** The new file's name: never the source's, never one an earlier save used. */
export function editedZimFilename(req: Pick<EditedZimRequest, 'mode' | 'title' | 'derivedFrom' | 'now'>): string {
  const base =
    req.mode === 'new' || !req.derivedFrom
      ? slugify(req.title)
      : `${slugify(req.derivedFrom.replace(/\.zim$/i, ''))}_${req.mode === 'copy' ? 'edited' : 'edits'}`;
  return `${base}_${stamp(req.now)}.zim`;
}

/** Builds the new ZIM. Throws when there is nothing to save. */
export function buildEditedZim(req: EditedZimRequest): { filename: string; bytes: Uint8Array; articleCount: number } {
  const edited: ZimInputArticle[] = req.edited.map((a) => ({
    slug: a.slug,
    title: a.title.trim() || 'Untitled',
    domain: a.domain,
    topic: a.topic,
    kicker: a.kicker,
    html: blocksToHtml(a.blocks),
  }));
  if (edited.some((a) => !a.html)) throw new Error('An article needs at least one passage with text.');

  let articles: ZimInputArticle[];
  if (req.mode === 'copy') {
    const bySlug = new Map(edited.map((a) => [a.slug, a]));
    const kept = (req.sourceArticles ?? []).map((a) => bySlug.get(a.slug) ?? a);
    const added = edited.filter((a) => !(req.sourceArticles ?? []).some((s) => s.slug === a.slug));
    articles = [...kept, ...added];
  } else {
    articles = edited;
  }
  if (articles.length === 0) throw new Error('There is nothing to save yet.');
  const seen = new Set<string>();
  for (const a of articles) {
    if (seen.has(a.slug)) throw new Error(`Two articles share the path "${a.slug}".`);
    seen.add(a.slug);
  }

  const filename = editedZimFilename(req);
  const bytes = buildZimBinary({
    name: filename.replace(/\.zim$/i, ''),
    title: req.title.trim() || 'Untitled ZIM',
    description: req.description,
    language: req.language,
    creator: req.creator,
    license: req.license,
    attribution: req.attribution,
    derivedFrom: req.mode === 'new' ? undefined : req.derivedFrom,
    date: req.now.toISOString().slice(0, 10),
    articles,
  });
  return { filename, bytes, articleCount: articles.length };
}
