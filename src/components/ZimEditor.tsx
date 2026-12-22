/**
 * The WYSIWYG ZIM editor.
 *
 * It edits the same blocks the reader shows, drawn the same way: section
 * headings, paragraphs and caution boxes. Type straight into a block, change
 * its kind, add, move or remove blocks, and name the article. Saving builds a
 * new ZIM (see `src/lib/zimEdit.ts`); the original ZIM is never changed.
 */
import { useEffect, useRef, useState } from 'react';
import type { ArticleBlock } from '../types/enzime';
import type { EditedArticle } from '../lib/zimEdit';
import { slugify } from '../lib/zimEdit';

type BlockKind = ArticleBlock['type'];
interface DraftBlock {
  key: string;
  type: Exclude<BlockKind, 'diagram'>;
  content: string;
  semanticLabel: string;
}

export interface ZimEditorProps {
  mode: 'edit' | 'new';
  /** Shown above the editor: the ZIM being edited, or "New ZIM". */
  sourceLabel: string;
  initialZimTitle: string;
  initialArticle?: { slug?: string; title: string; domain: string; topic: string; kicker?: string; blocks: ArticleBlock[] };
  initialLicense?: string;
  saving: boolean;
  error: string | null;
  onSave: (result: { zimTitle: string; license?: string; article: EditedArticle }) => void;
  onClose: () => void;
}

const LICENSES = ['All rights reserved', 'CC BY 4.0', 'CC BY-SA 4.0', 'CC0 1.0'];
let keySeq = 0;
const newKey = () => `blk-${Date.now().toString(36)}-${(keySeq += 1)}`;

function toDraft(blocks: ArticleBlock[]): DraftBlock[] {
  const out = blocks
    .filter((b) => b.type !== 'diagram')
    .map((b) => ({ key: newKey(), type: b.type as DraftBlock['type'], content: b.content, semanticLabel: b.semanticLabel }));
  return out.length ? out : [{ key: newKey(), type: 'paragraph', content: '', semanticLabel: '' }];
}

/** One editable block, drawn like the reader draws it. */
function EditableBlock({
  block,
  autoFocus,
  onChange,
  onEnter,
}: {
  block: DraftBlock;
  autoFocus: boolean;
  onChange: (text: string) => void;
  onEnter: () => void;
}) {
  const ref = useRef<HTMLDivElement | null>(null);
  // The DOM owns the text while typing; set it only when the block changes.
  useEffect(() => {
    if (ref.current && ref.current.textContent !== block.content) ref.current.textContent = block.content;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [block.key]);
  useEffect(() => {
    if (autoFocus) ref.current?.focus();
  }, [autoFocus]);
  const style =
    block.type === 'heading'
      ? 'font-editorial text-headline-sm text-on-surface'
      : block.type === 'caution'
      ? 'font-editorial text-body-lg text-on-surface border-l-4 border-tertiary bg-tertiary-container/30 px-gutter-sm py-gutter-xs rounded'
      : 'font-editorial text-body-lg text-on-surface-variant';
  return (
    <div
      ref={ref}
      role="textbox"
      aria-multiline="true"
      aria-label={block.type === 'heading' ? 'Section heading' : block.type === 'caution' ? 'Caution' : 'Paragraph'}
      contentEditable
      suppressContentEditableWarning
      data-placeholder={block.type === 'heading' ? 'Section heading' : block.type === 'caution' ? 'What to watch out for' : 'Write here'}
      className={`${style} outline-none min-h-[1.6em] whitespace-pre-wrap focus:ring-2 focus:ring-primary/40 rounded empty:before:content-[attr(data-placeholder)] empty:before:text-outline`}
      onInput={(e) => onChange((e.currentTarget.textContent ?? '').replace(/\u00a0/g, ' '))}
      onPaste={(e) => {
        // Paste as plain text, so what is saved is what is shown.
        e.preventDefault();
        document.execCommand('insertText', false, e.clipboardData.getData('text/plain'));
      }}
      onKeyDown={(e) => {
        if (e.key === 'Enter' && !e.shiftKey) {
          e.preventDefault();
          onEnter();
        }
      }}
    />
  );
}

export default function ZimEditor(props: ZimEditorProps) {
  const { mode, initialArticle } = props;
  const [zimTitle, setZimTitle] = useState(props.initialZimTitle);
  const [articleTitle, setArticleTitle] = useState(initialArticle?.title ?? '');
  const [license, setLicense] = useState(props.initialLicense ?? LICENSES[0]);
  const [blocks, setBlocks] = useState<DraftBlock[]>(() => toDraft(initialArticle?.blocks ?? []));
  const [focusKey, setFocusKey] = useState<string | null>(null);
  const [selected, setSelected] = useState(0);

  const update = (i: number, patch: Partial<DraftBlock>) =>
    setBlocks((prev) => prev.map((b, j) => (j === i ? { ...b, ...patch } : b)));
  const insertAfter = (i: number, type: DraftBlock['type'] = 'paragraph') => {
    const b: DraftBlock = { key: newKey(), type, content: '', semanticLabel: '' };
    setBlocks((prev) => [...prev.slice(0, i + 1), b, ...prev.slice(i + 1)]);
    setSelected(i + 1);
    setFocusKey(b.key);
  };
  const move = (i: number, by: -1 | 1) => {
    const j = i + by;
    if (j < 0 || j >= blocks.length) return;
    setBlocks((prev) => {
      const next = [...prev];
      [next[i], next[j]] = [next[j], next[i]];
      return next;
    });
    setSelected(j);
  };
  const remove = (i: number) =>
    setBlocks((prev) => (prev.length === 1 ? [{ ...prev[0], content: '', key: newKey() }] : prev.filter((_, j) => j !== i)));

  const hasText = blocks.some((b) => b.content.trim());
  const canSave = !props.saving && hasText && articleTitle.trim() && (mode === 'edit' || zimTitle.trim());

  const save = () => {
    if (!canSave) return;
    props.onSave({
      zimTitle: zimTitle.trim(),
      license: mode === 'new' ? license : undefined,
      article: {
        slug: initialArticle?.slug || slugify(articleTitle),
        title: articleTitle.trim(),
        domain: initialArticle?.domain || zimTitle.trim() || 'Notes',
        topic: initialArticle?.topic || articleTitle.trim(),
        kicker: initialArticle?.kicker,
        blocks: blocks.map((b) => ({ type: b.type, content: b.content, semanticLabel: b.semanticLabel })),
      },
    });
  };

  const sel = blocks[selected] ?? blocks[0];
  const toolButton = 'px-gutter-sm py-gutter-xs rounded-lg font-label text-label-md border border-outline-variant hover:bg-surface-container-high disabled:opacity-40';

  return (
    <div role="dialog" aria-modal="true" aria-label={mode === 'new' ? 'Write a new ZIM' : 'Edit this article'} className="fixed inset-0 z-50 flex flex-col bg-surface">
      <header className="flex flex-wrap items-center gap-gutter-sm border-b border-outline-variant px-gutter-md py-gutter-sm">
        <div className="flex flex-col mr-auto min-w-0">
          <span className="font-label text-label-sm text-outline uppercase truncate">{props.sourceLabel}</span>
          <span className="font-title text-title-md text-on-surface">{mode === 'new' ? 'Write a new ZIM' : 'Edit this article'}</span>
        </div>
        <button type="button" className={toolButton} onClick={props.onClose} disabled={props.saving}>
          Cancel
        </button>
        <button
          type="button"
          onClick={save}
          disabled={!canSave}
          className="px-gutter-md py-gutter-xs rounded-lg font-label text-label-lg bg-primary text-on-primary disabled:opacity-40"
        >
          {props.saving ? 'Saving...' : 'Save as a new ZIM'}
        </button>
      </header>

      <div className="flex flex-wrap items-center gap-gutter-xs border-b border-outline-variant px-gutter-md py-gutter-xs" role="toolbar" aria-label="Block tools">
        <label className="font-label text-label-md text-on-surface-variant flex items-center gap-gutter-xs">
          Block
          <select
            className="bg-surface-container rounded-lg px-gutter-xs py-1 text-on-surface"
            value={sel?.type ?? 'paragraph'}
            onChange={(e) => update(selected, { type: e.target.value as DraftBlock['type'] })}
          >
            <option value="paragraph">Paragraph</option>
            <option value="heading">Section heading</option>
            <option value="caution">Caution box</option>
          </select>
        </label>
        <button type="button" className={toolButton} onClick={() => insertAfter(selected)}>Add paragraph</button>
        <button type="button" className={toolButton} onClick={() => insertAfter(selected, 'heading')}>Add heading</button>
        <button type="button" className={toolButton} onClick={() => insertAfter(selected, 'caution')}>Add caution</button>
        <button type="button" className={toolButton} onClick={() => move(selected, -1)} disabled={selected === 0}>Move up</button>
        <button type="button" className={toolButton} onClick={() => move(selected, 1)} disabled={selected >= blocks.length - 1}>Move down</button>
        <button type="button" className={toolButton} onClick={() => remove(selected)}>Remove block</button>
      </div>

      <main className="flex-1 overflow-y-auto">
        <div className="mx-auto max-w-prose flex flex-col gap-gutter-md px-gutter-md py-gutter-lg">
          {props.error && (
            <p role="alert" className="font-label text-label-lg text-error">
              {props.error}
            </p>
          )}
          {mode === 'new' && (
            <div className="flex flex-col gap-gutter-xs">
              <label className="font-label text-label-md text-on-surface-variant" htmlFor="zim-editor-zim-title">Name of the new ZIM</label>
              <input
                id="zim-editor-zim-title"
                className="bg-surface-container rounded-lg px-gutter-sm py-gutter-xs text-on-surface"
                value={zimTitle}
                onChange={(e) => setZimTitle(e.target.value)}
                placeholder="For example: Street plan, water shut-offs"
              />
              <label className="font-label text-label-md text-on-surface-variant" htmlFor="zim-editor-license">Licence</label>
              <select id="zim-editor-license" className="bg-surface-container rounded-lg px-gutter-sm py-gutter-xs text-on-surface" value={license} onChange={(e) => setLicense(e.target.value)}>
                {LICENSES.map((l) => (
                  <option key={l} value={l}>{l}</option>
                ))}
              </select>
            </div>
          )}
          <input
            aria-label="Article title"
            className="bg-transparent font-editorial text-headline-lg-mobile lg:text-editorial-lg text-on-surface outline-none border-b border-outline-variant focus:border-primary"
            value={articleTitle}
            onChange={(e) => setArticleTitle(e.target.value)}
            placeholder="Article title"
          />
          {blocks.map((b, i) => (
            <div key={b.key} onFocusCapture={() => setSelected(i)} className={selected === i ? 'rounded ring-1 ring-outline-variant' : ''}>
              <EditableBlock
                block={b}
                autoFocus={focusKey === b.key}
                onChange={(text) => update(i, { content: text })}
                onEnter={() => insertAfter(i)}
              />
            </div>
          ))}
          <p className="font-label text-label-sm text-outline">
            {mode === 'new'
              ? 'Saving makes a new ZIM file in the shared folder, next to your other ZIMs.'
              : 'Saving makes a new ZIM file next to the original. The original stays as it was.'}
          </p>
        </div>
      </main>
    </div>
  );
}
