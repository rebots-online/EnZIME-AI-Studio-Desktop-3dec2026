import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  PreDownloadDynDonConfig,
  PreDownloadDynDonModal,
} from '../components/PreDownloadDynDonModal';
import { SynthesisRunResult, useEnzime } from '../context/EnzimeContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { KOKORO_VOICES, KokoroEngineStatus, kokoroTts } from '../lib/kokoroClient';
import { isValidAppUserId, sanitizeExternalHttpsUrl } from '../lib/revenuecat';
import { formatBytes } from '../lib/storageDb';
import { DE_NOVO_LICENSE_OPTIONS, resolveDerivativeLicense } from '../lib/zimLicense';
import { CatalogCollection } from '../types/enzime';

/* R06 · Notes & Highlights */
export const NotesView: React.FC = () => {
  const {
    notes,
    navigate,
    deleteNote,
    updateNoteContent,
    resolveNoteAnchor,
    exportWorkspaceNotesJson,
    isProActive,
    openUpgradeModal,
  } = useEnzime();
  const [filter, setFilter] = useState('');

  const filtered = useMemo(() => {
    const q = filter.trim().toLowerCase();
    if (!q) return notes;
    return notes.filter(
      (n) =>
        n.htmlContent.toLowerCase().includes(q) ||
        n.semanticLabel.toLowerCase().includes(q) ||
        n.articleTitle.toLowerCase().includes(q)
    );
  }, [notes, filter]);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Notes &amp; highlights
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Each note stays pinned to the passage you marked, even after DynDon shrinks the book.
            Backing them up to a file is free.
          </p>
        </div>
        <div className="grid grid-cols-2 md:flex md:flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={exportWorkspaceNotesJson}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[48px] px-gutter-md md:px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high font-label text-label-lg"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              download
            </span>
            <span>Back up</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('R05')}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              menu_book
            </span>
            <span>Read</span>
          </button>
        </div>
      </section>

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md lg:p-gutter-lg">
        <div className="relative flex items-center">
          <span
            className="material-symbols-outlined text-outline text-[18px] absolute left-gutter-md pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={filter}
            onChange={(e) => setFilter(e.target.value)}
            placeholder="Search your notes"
            className="w-full min-h-[44px] pl-[40px] pr-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:outline-none"
          />
        </div>
      </div>

      {!isProActive && (
        <div className="bg-surface-container-low border border-outline-variant rounded-lg px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <p className="text-body-sm text-on-surface-variant">
            <strong className="text-on-surface">Voice memos, sketches and photos without a limit:</strong>{' '}
            that is Pro-Prepper Pro Lite. Written notes and backups cost nothing.
          </p>
          <button
            type="button"
            onClick={() =>
              openUpgradeModal(
                'Unlock unlimited voice memos, sketches, photos, and videos anchored across every ZIM archive.',
                { placement: 'notes_backup_cross_sell' }
              )
            }
            className="min-h-[36px] px-gutter-md rounded bg-secondary-container text-primary border border-primary/40 hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
          >
            Upgrade to Pro Lite
          </button>
        </div>
      )}

      {filtered.length === 0 ? (
        <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl text-center flex flex-col items-center gap-gutter-md">
          <span className="material-symbols-outlined text-outline text-[32px]" aria-hidden="true">
            edit_note
          </span>
          <p className="text-body-md text-on-surface-variant">
            No anchored notes match your filter. Click any paragraph in the Reader to attach a note.
          </p>
          <button
            type="button"
            onClick={() => navigate('R05')}
            className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
          >
            Go to Reader
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
          {filtered.map((note) => {
            const resolution = resolveNoteAnchor(note);
            return (
              <article
                key={note.id}
                className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md justify-between"
              >
                <div className="flex flex-col gap-gutter-sm">
                  <div className="flex flex-wrap items-center justify-between gap-gutter-xs">
                    <span className="font-mono text-mono-sm text-primary flex items-center gap-1">
                      <span className="material-symbols-outlined text-[14px]" aria-hidden="true">
                        {note.isAiGenerated ? 'smart_toy' : 'link'}
                      </span>
                      <span>{note.semanticLabel}</span>
                    </span>
                    <span
                      className={`font-mono text-mono-sm px-gutter-xs py-0.5 rounded-sm ${
                        resolution.status === 'resolved'
                          ? 'text-primary bg-success-container'
                          : resolution.status === 'relocated'
                          ? 'text-secondary bg-secondary-container'
                          : 'text-tertiary bg-tertiary-container'
                      }`}
                    >
                      {resolution.status === 'resolved'
                        ? 'PINNED TO PASSAGE'
                        : resolution.status === 'relocated'
                        ? 'MOVED WITH THE BOOK'
                        : 'PASSAGE REMOVED'}
                    </span>
                  </div>

                  <p className="font-mono text-mono-sm text-outline">
                    {note.articleTitle} · {resolution.targetZimId ?? note.zimId}
                  </p>

                  <div
                    contentEditable
                    suppressContentEditableWarning
                    onBlur={(e) =>
                      updateNoteContent(note.id, {
                        htmlContent: e.currentTarget.textContent ?? note.htmlContent,
                      })
                    }
                    className="bg-surface-container border border-outline-variant rounded-md p-gutter-md text-body-sm text-on-surface focus:border-primary focus:outline-none"
                  >
                    {note.htmlContent}
                  </div>

                  {note.sketchDataUrl && (
                    <img
                      src={note.sketchDataUrl}
                      alt={`Field sketch for ${note.semanticLabel}`}
                      className="w-full h-24 object-contain rounded border border-outline-variant bg-surface-container-lowest"
                    />
                  )}
                  {note.voiceDataUrl && <audio controls src={note.voiceDataUrl} className="w-full h-8" />}
                  {note.photoDataUrl && (
                    <img
                      src={note.photoDataUrl}
                      alt={`Photo for ${note.semanticLabel}`}
                      className="max-h-36 w-auto object-contain rounded border border-outline-variant bg-surface-container-lowest"
                    />
                  )}

                  {resolution.status === 'excluded' && (
                    <p className="text-body-sm text-tertiary bg-surface-container-lowest border border-tertiary/40 rounded px-gutter-sm py-1.5">
                      Source passage was excluded by a DynDon resize or archive removal. Your note
                      remains safely editable and exportable.
                    </p>
                  )}
                </div>

                <footer className="flex items-center justify-between pt-gutter-sm border-t border-outline-variant">
                  <span className="font-mono text-mono-sm text-outline">{note.updatedAt}</span>
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => deleteNote(note.id)}
                      className="min-h-[36px] px-gutter-md rounded bg-surface-container text-tertiary border border-outline-variant hover:bg-surface-container-high font-label text-label-md"
                    >
                      Delete
                    </button>
                    {resolution.status !== 'excluded' && (
                      <button
                        type="button"
                        onClick={() =>
                          navigate('R05', {
                            articleId: resolution.targetArticleId,
                            semanticAnchor: resolution.targetAnchor,
                            focusNoteId: note.id,
                          })
                        }
                        className="min-h-[36px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold"
                      >
                        Jump to passage
                      </button>
                    )}
                  </div>
                </footer>
              </article>
            );
          })}
        </div>
      )}
    </div>
  );
};

/* R08 · Bookmarks & History */
export const BookmarksView: React.FC = () => {
  const { articles, archives, bookmarkedArticleIds, historyArticleIds, toggleBookmark, navigate } =
    useEnzime();
  const bookTitleFor = (zimId: string) =>
    archives.find((a) => a.id === zimId)?.title ?? 'Offline Book';

  const bookmarkedArticles = articles.filter((a) => bookmarkedArticleIds.includes(a.id));
  const historyArticles = historyArticleIds
    .map((id) => articles.find((a) => a.id === id))
    .filter((a): a is NonNullable<typeof a> => Boolean(a));

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">Knowledge Workspace</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Bookmarks &amp; history
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Saved offline reference entries and recent reading sessions persisted in IndexedDB.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <section className="lg:col-span-7 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">
            Saved bookmarks ({bookmarkedArticles.length})
          </h2>
          {bookmarkedArticles.length === 0 ? (
            <p className="text-body-sm text-on-surface-variant">
              No bookmarked articles yet. Tap the bookmark icon inside the Reader toolbar to save an entry.
            </p>
          ) : (
            <div className="flex flex-col gap-gutter-sm">
              {bookmarkedArticles.map((art) => (
                <div
                  key={art.id}
                  className="bg-surface-container border border-outline-variant rounded-md p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md"
                >
                  <div className="min-w-0">
                    <h3 className="font-label text-label-lg text-on-surface">{art.title}</h3>
                    <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                      {bookTitleFor(art.zimId)} · {art.domain} · {art.topic}
                    </p>
                  </div>
                  <div className="flex items-center gap-gutter-sm">
                    <button
                      type="button"
                      onClick={() => toggleBookmark(art.id)}
                      className="min-h-[36px] px-gutter-md rounded bg-surface-container-low text-outline border border-outline-variant hover:text-tertiary font-label text-label-md"
                    >
                      Remove
                    </button>
                    <button
                      type="button"
                      onClick={() => navigate('R05', { articleId: art.id })}
                      className="min-h-[36px] px-gutter-md rounded bg-primary-container text-on-primary-container font-label text-label-md font-semibold"
                    >
                      Open
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </section>

        <section className="lg:col-span-5 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Recent reading history</h2>
          <div className="flex flex-col gap-gutter-sm">
            {historyArticles.map((art) => (
              <button
                key={art.id}
                type="button"
                onClick={() => navigate('R05', { articleId: art.id })}
                className="flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-md py-gutter-md hover:bg-surface-container-high text-left"
              >
                <div className="min-w-0">
                  <span className="block font-label text-label-lg text-on-surface truncate">
                    {art.title}
                  </span>
                  <span className="block font-mono text-mono-sm text-outline truncate">
                    {bookTitleFor(art.zimId)} · {art.topic}
                  </span>
                </div>
                <span className="material-symbols-outlined text-on-surface-variant text-[18px] shrink-0">
                  chevron_right
                </span>
              </button>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

/* R04 · Full-Text Local Search */
export const SearchView: React.FC = () => {
  const { articles, archives, notes, navigate } = useEnzime();
  const [query, setQuery] = useState('');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.domain.toLowerCase().includes(q) ||
        a.topic.toLowerCase().includes(q) ||
        a.zimId.toLowerCase().includes(q) ||
        a.blocks.some((b) => b.content.toLowerCase().includes(q))
    );
  }, [articles, query]);

  const matchingNotes = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return [];
    return notes.filter(
      (n) =>
        n.htmlContent.toLowerCase().includes(q) || n.semanticLabel.toLowerCase().includes(q)
    );
  }, [notes, query]);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">Full-Text Local Index</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Search all archives
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Instant offline search across {archives.length} mounted ZIM archive(s) ({articles.length}{' '}
          articles) and {notes.length} personal anchored notes.
        </p>
      </section>

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
        <div className="relative flex items-center">
          <span
            className="material-symbols-outlined text-primary text-[20px] absolute left-gutter-md pointer-events-none"
            aria-hidden="true"
          >
            search
          </span>
          <input
            type="search"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Search medical protocols, aviation instruments, solar MPPT, biosand..."
            className="w-full min-h-[48px] pl-[44px] pr-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-gutter-xs">
          {['irrigation', 'syringe', 'pitot', 'biosand', 'LiFePO4', 'rehydration'].map((term) => (
            <button
              key={term}
              type="button"
              onClick={() => setQuery(term)}
              className="px-gutter-sm py-gutter-xs rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:border-primary font-mono text-mono-sm"
            >
              {term}
            </button>
          ))}
        </div>
      </div>

      {matchingNotes.length > 0 && (
        <div className="flex flex-col gap-gutter-sm">
          <h2 className="font-title text-title-md text-secondary">
            Matching Personal Notes ({matchingNotes.length})
          </h2>
          {matchingNotes.map((n) => (
            <div
              key={n.id}
              className="bg-surface-container border border-secondary/50 rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
            >
              <div className="min-w-0">
                <span className="font-mono text-mono-sm text-secondary">
                  Personal Note · {n.articleTitle}
                </span>
                <p className="text-body-sm text-on-surface">{n.htmlContent}</p>
              </div>
              <button
                type="button"
                onClick={() =>
                  navigate('R05', {
                    articleId: n.articleId,
                    semanticAnchor: n.semanticAnchor,
                    focusNoteId: n.id,
                  })
                }
                className="min-h-[36px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-md"
              >
                Open note
              </button>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-col gap-gutter-md">
        {results.map((art) => (
          <article
            key={art.id}
            className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <span className="font-mono text-mono-sm text-primary">
                {archives.find((a) => a.id === art.zimId)?.title ?? 'Offline Book'} · {art.domain} ·{' '}
                {art.topic}
              </span>
              <h2 className="font-title text-title-md text-on-surface">{art.title}</h2>
              <p className="text-body-sm text-on-surface-variant line-clamp-2">
                {art.blocks[0]?.content}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('R05', { articleId: art.id })}
              className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold shrink-0"
            >
              Open in Reader
            </button>
          </article>
        ))}
        {results.length === 0 && (
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl text-center text-body-md text-on-surface-variant">
            No mounted offline passages matched "{query}". (If a topic was excluded via DynDon, it is
            no longer present in the local archive.)
          </div>
        )}
      </div>
    </div>
  );
};

/* O01 · Offline Cross-Archive Search & Research */
export const ResearchView: React.FC = () => {
  const {
    archives,
    notes,
    runSynthesis,
    navigate,
  } = useEnzime();
  const [selectedZims, setSelectedZims] = useState<string[]>(() => archives.map((z) => z.id));
  const [question, setQuestion] = useState('');
  const [loading, setLoading] = useState(false);
  const [result, setResult] = useState<SynthesisRunResult | null>(null);

  useEffect(() => {
    setSelectedZims(archives.map((z) => z.id));
  }, [archives.length]);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!question.trim()) return;
    setLoading(true);
    const res = await runSynthesis({
      question,
      scopeZimIds: selectedZims,
    });
    setLoading(false);
    setResult(res);
  };

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary uppercase">
            Offline Cross-Archive Research
          </span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Search Books &amp; Personal Notes
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Search across your downloaded offline books and your {notes.length} personal anchored
            notes with clickable links back to every exact passage.
          </p>
        </div>
      </section>

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="font-label text-label-md text-on-surface mr-gutter-sm">Books included:</span>
          {archives.map((z) => {
            const active = selectedZims.includes(z.id);
            return (
              <button
                key={z.id}
                type="button"
                onClick={() =>
                  setSelectedZims((prev) =>
                    prev.includes(z.id) ? prev.filter((id) => id !== z.id) : [...prev, z.id]
                  )
                }
                className={`min-h-[36px] px-gutter-md rounded border font-mono text-mono-sm transition-colors ${
                  active
                    ? 'bg-secondary-container text-primary border-primary'
                    : 'bg-surface-container text-on-surface-variant border-outline-variant'
                }`}
              >
                {z.shortLabel}
              </button>
            );
          })}
          <span className="font-mono text-mono-sm text-tertiary bg-tertiary-container px-gutter-sm py-1 rounded-sm">
            + {notes.length} Personal Notes included
          </span>
        </div>

        <form onSubmit={handleSubmit} className="flex flex-col sm:flex-row gap-gutter-sm">
          <input
            type="text"
            value={question}
            placeholder="Ask or search across your offline library and notes..."
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1 min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            disabled={loading || !question.trim()}
            className="min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold shrink-0 disabled:opacity-40"
          >
            {loading ? 'Searching...' : 'Search Offline'}
          </button>
        </form>
      </div>

      {result && (
        <section className="bg-surface-container-low border border-primary rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <span className="font-label text-label-sm text-primary uppercase">
                {result.ok ? 'Offline Research Summary' : 'Notice'}
              </span>
            </div>
            <span className="font-mono text-mono-sm text-outline tabular-nums">
              {(result.latencyMs / 1000).toFixed(2)}s
            </span>
          </div>

          {!result.ok ? (
            <p className="text-body-md text-tertiary">{result.error}</p>
          ) : (
            <>
              <p className="text-body-md text-on-surface leading-relaxed">{result.answer}</p>

              <div className="flex flex-col gap-gutter-sm">
                <h2 className="font-title text-title-md text-on-surface">
                  Cited Sources ({result.stations.length}) — click to reopen source
                </h2>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
                  {result.stations.map((st, i) => {
                    const isNote = st.sourceKind === 'personal_note';
                    return (
                      <button
                        key={`${st.citeId}-${i}`}
                        type="button"
                        onClick={() =>
                          isNote
                            ? navigate('R05', {
                                articleId: st.articleId,
                                semanticAnchor: st.semanticAnchor,
                                focusNoteId: st.sourceId,
                              })
                            : navigate('R05', {
                                articleId: st.articleId,
                                semanticAnchor: st.semanticAnchor,
                              })
                        }
                        className="bg-surface-container border border-outline-variant hover:border-primary rounded-md p-gutter-md text-left flex flex-col gap-1 transition-colors"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className={`font-mono text-mono-sm px-gutter-xs py-0.5 rounded-sm ${
                              isNote
                                ? 'text-tertiary bg-tertiary-container'
                                : 'text-primary bg-success-container'
                            }`}
                          >
                            [{i + 1}] {isNote ? 'PERSONAL NOTE' : 'ZIM PASSAGE'}
                          </span>
                          <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                            open_in_new
                          </span>
                        </div>
                        <span className="font-label text-label-lg text-on-surface">{st.title}</span>
                        <span className="font-mono text-mono-sm text-outline">{st.sourceRef}</span>
                        <span className="text-body-sm text-on-surface-variant line-clamp-2">
                          {st.aiNoteText}
                        </span>
                      </button>
                    );
                  })}
                </div>
              </div>
            </>
          )}
        </section>
      )}
    </div>
  );
};

/* R03 · Import Real Local .zim & Verify SHA-256 */
export const ArchiveImportView: React.FC = () => {
  const { archives, importLocalZimFile, verifyArchiveIntegrity, navigate } = useEnzime();
  const [importing, setImporting] = useState(false);
  const [importError, setImportError] = useState<string | null>(null);
  const [verifyResults, setVerifyResults] = useState<
    Record<string, { ok: boolean; detail: string }>
  >({});

  const handleFileSelect = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setImporting(true);
    setImportError(null);
    const res = await importLocalZimFile(file);
    setImporting(false);
    if (res.ok && res.zimId) {
      navigate('R05', { zimId: res.zimId });
    } else if (res.error) {
      setImportError(res.error);
    }
    e.target.value = '';
  };

  const runIntegrityCheck = async (id: string) => {
    const res = await verifyArchiveIntegrity(id);
    setVerifyResults((prev) => ({ ...prev, [id]: { ok: res.ok, detail: res.detail } }));
  };

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">
          Open Local Books
        </span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Open a downloaded book
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Pick any offline book already saved on your computer or phone (supports multi-GB
          Wikipedia archives with zero-copy reading). EnZIME verifies that the file is intact and
          adds it to your offline library.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <section className="lg:col-span-5 min-w-0 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Open downloaded book</h2>
          <p className="text-body-sm text-on-surface-variant">
            Works with Wikipedia, WikiMed, Project Gutenberg, and any standard Kiwix or EnZIME
            offline book file. Large multi-GB files open directly without loading the whole file
            into memory.
          </p>
          <label className="flex flex-col items-center justify-center gap-gutter-sm border-2 border-dashed border-outline-variant hover:border-primary rounded-md p-gutter-xl cursor-pointer bg-surface-container-lowest transition-colors text-center">
            <span className="material-symbols-outlined text-primary text-[32px]" aria-hidden="true">
              upload_file
            </span>
            <span className="font-label text-label-lg text-on-surface">
              {importing ? 'Checking & mounting book...' : 'Choose an offline book from this device'}
            </span>
            <span className="font-mono text-mono-sm text-outline">
              Standard offline book archives (ZIM format)
            </span>
            <input
              type="file"
              accept=".zim,application/octet-stream"
              onChange={handleFileSelect}
              disabled={importing}
              className="hidden"
            />
          </label>
          {importError && (
            <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-tertiary">
              {importError}
            </div>
          )}
        </section>

        <section className="lg:col-span-7 min-w-0 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">
            Saved offline books ({archives.length})
          </h2>
          <div className="flex flex-col gap-gutter-sm">
            {archives.map((z) => {
              const res = verifyResults[z.id];
              return (
                <div
                  key={z.id}
                  className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs min-w-0"
                >
                  <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                    <div className="min-w-0 flex-1">
                      <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5">
                        <span className="font-label text-label-lg text-on-surface break-words">
                          {z.title}
                        </span>
                        <span className="font-mono text-mono-sm text-primary tabular-nums whitespace-nowrap">
                          {formatBytes(z.sizeBytes)}
                        </span>
                      </div>
                      <span className="block text-[12px] text-on-surface-variant">
                        {z.articleCount.toLocaleString()} entries · {z.lastOpenedLabel}
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => runIntegrityCheck(z.id)}
                      className={`min-h-[36px] px-gutter-md rounded border font-label text-label-md shrink-0 ${
                        res?.ok
                          ? 'bg-success-container text-primary border-primary'
                          : 'bg-secondary-container text-on-secondary-container border-outline-variant'
                      }`}
                    >
                      {res?.ok ? 'Integrity OK' : 'Check Integrity'}
                    </button>
                  </div>
                  {res && (
                    <span
                      className={`font-mono text-mono-sm ${
                        res.ok ? 'text-primary' : 'text-tertiary'
                      }`}
                    >
                      {res.detail}
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
};

const SplitDownloadButton: React.FC<{
  primaryLabel: string;
  busy: boolean;
  browserDownloadHref: string;
  filename: string;
  minHeightClass?: string;
  onDirectDownload: () => void;
  onTailorDynDon?: () => void;
  onOpenLocalZim: () => void;
  onInspectDetails?: () => void;
}> = ({
  primaryLabel,
  busy,
  browserDownloadHref,
  filename,
  minHeightClass = 'min-h-[40px]',
  onDirectDownload,
  onTailorDynDon,
  onOpenLocalZim,
  onInspectDetails,
}) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const wrapRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onDocDown = (e: MouseEvent) => {
      if (wrapRef.current && !wrapRef.current.contains(e.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('mousedown', onDocDown);
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('mousedown', onDocDown);
      window.removeEventListener('keydown', onKey);
    };
  }, [menuOpen]);

  return (
    <div ref={wrapRef} className="relative flex-1 min-w-[180px]">
      <div className="flex items-stretch w-full">
        <button
          type="button"
          disabled={busy}
          onClick={onDirectDownload}
          className={`flex-1 ${minHeightClass} px-gutter-md rounded-l bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold disabled:opacity-50 truncate`}
        >
          {primaryLabel}
        </button>
        <button
          type="button"
          aria-haspopup="menu"
          aria-expanded={menuOpen}
          aria-label="Download and DynDon options"
          title="Tailor with DynDon or use browser fallback"
          onClick={() => setMenuOpen((prev) => !prev)}
          className={`inline-flex items-center justify-center w-[38px] ${minHeightClass} rounded-r bg-primary-container text-on-primary-container hover:bg-primary border-l border-on-primary-container/25 shrink-0`}
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            {menuOpen ? 'expand_less' : 'expand_more'}
          </span>
        </button>
      </div>

      {menuOpen && (
        <div
          role="menu"
          className="absolute right-0 bottom-full mb-1.5 w-[284px] max-w-[calc(100vw-32px)] bg-surface-container-high border border-outline-variant rounded-md shadow-2xl p-2 z-40 flex flex-col gap-1.5"
        >
          {onTailorDynDon && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onTailorDynDon();
              }}
              className="w-full flex items-start gap-2 px-2.5 py-2 rounded text-left bg-secondary-container/70 hover:bg-secondary-container border border-primary/40 transition-colors"
            >
              <span
                className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5"
                aria-hidden="true"
              >
                tune
              </span>
              <div className="min-w-0">
                <span className="block font-label text-label-sm font-semibold text-on-surface">
                  Tailor Depth with DynDon
                </span>
                <span className="block text-[11px] leading-snug text-on-surface-variant">
                  Fit depth &amp; size to your available storage before downloading
                </span>
              </div>
            </button>
          )}
          <div className="px-2 py-1.5 rounded bg-surface-container border border-outline-variant/80">
            <span className="block font-label text-[11px] font-semibold uppercase tracking-wide text-tertiary">
              Fallback Only · No DynDon
            </span>
            <span className="block text-[11px] leading-snug text-on-surface-variant mt-0.5">
              Use the main in-app button or <strong className="text-on-surface">DynDon</strong> to
              fit your storage. Browser downloads fetch the full unresized file without DynDon.
            </span>
          </div>
          <a
            href={browserDownloadHref}
            download={filename}
            target="_blank"
            rel="noopener noreferrer"
            role="menuitem"
            onClick={() => setMenuOpen(false)}
            className="w-full flex items-start gap-2 px-2.5 py-2 rounded text-left hover:bg-secondary-container transition-colors"
          >
            <span
              className="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0 mt-0.5"
              aria-hidden="true"
            >
              open_in_new
            </span>
            <div className="min-w-0">
              <span className="block font-label text-label-sm font-semibold text-on-surface">
                Fallback: Download Full File via Browser
              </span>
              <span className="block text-[11px] leading-snug text-on-surface-variant">
                Use only if direct download fails. Skips DynDon sizing.
              </span>
            </div>
          </a>
          <button
            type="button"
            role="menuitem"
            onClick={() => {
              setMenuOpen(false);
              onOpenLocalZim();
            }}
            className="w-full flex items-start gap-2 px-2.5 py-2 rounded text-left hover:bg-secondary-container transition-colors"
          >
            <span
              className="material-symbols-outlined text-[18px] text-primary shrink-0 mt-0.5"
              aria-hidden="true"
            >
              upload_file
            </span>
            <div className="min-w-0">
              <span className="block font-label text-label-sm font-semibold text-on-surface">
                Then Open Downloaded Book
              </span>
              <span className="block text-[11px] leading-snug text-on-surface-variant">
                Open a book you saved manually via your browser
              </span>
            </div>
          </button>
          {onInspectDetails && (
            <button
              type="button"
              role="menuitem"
              onClick={() => {
                setMenuOpen(false);
                onInspectDetails();
              }}
              className="w-full flex items-start gap-2 px-2.5 py-2 rounded text-left hover:bg-secondary-container transition-colors border-t border-outline-variant/60 mt-0.5 pt-2"
            >
              <span
                className="material-symbols-outlined text-[18px] text-on-surface-variant shrink-0 mt-0.5"
                aria-hidden="true"
              >
                verified_user
              </span>
              <div className="min-w-0">
                <span className="block font-label text-label-sm font-semibold text-on-surface">
                  Preview Exact Size &amp; Checksum
                </span>
                <span className="block text-[11px] leading-snug text-on-surface-variant">
                  Inspect verified byte size, mirror count, and integrity digest
                </span>
              </div>
            </button>
          )}
        </div>
      )}
    </div>
  );
};

/* R02 / K01 · Get ZIM Content (Kiwix Library + EnZIME Library) */
export const CatalogsView: React.FC = () => {
  const { archives, downloadCatalogZim, navigate, isProActive, openUpgradeModal } = useEnzime();
  const isOnline = useOnlineStatus();

  const [activeTab, setActiveTab] = useState<'kiwix' | 'enzime'>('kiwix');
  const [enzimeItems, setEnzimeItems] = useState<CatalogCollection[]>([]);
  const [enzimeLoading, setEnzimeLoading] = useState(false);
  const [enzimeError, setEnzimeError] = useState<string | null>(null);

  const [kiwixQuery, setKiwixQuery] = useState('');
  const [kiwixCategory, setKiwixCategory] = useState<
    'default' | 'prepper' | 'family' | 'entertainment' | 'homestead'
  >('default');
  const [kiwixLang, setKiwixLang] = useState<'en' | 'es' | 'all'>('en');
  const [kiwixMedia, setKiwixMedia] = useState<'all' | 'text' | 'images'>('all');
  const [kiwixItems, setKiwixItems] = useState<CatalogCollection[]>([]);
  const [kiwixLoading, setKiwixLoading] = useState(false);
  const [kiwixError, setKiwixError] = useState<string | null>(null);
  const [metalinkInfo, setMetalinkInfo] = useState<
    Record<
      string,
      { fileName: string; sizeBytes: number; mirrors: string[]; digests: Array<{ algorithm: string; hex: string }> }
    >
  >({});

  const [downloadingId, setDownloadingId] = useState<string | null>(null);
  const [downloadingTitle, setDownloadingTitle] = useState<string | null>(null);
  const [downloadProgress, setDownloadProgress] = useState<{
    receivedBytes: number;
    totalBytes: number;
    pct: number;
  } | null>(null);
  const [downloadErrors, setDownloadErrors] = useState<Record<string, string>>({});
  const [deviceFreeBytes, setDeviceFreeBytes] = useState<number | null>(null);
  const [preDynDonEnabled, setPreDynDonEnabled] = useState<boolean>(true);
  const [preDynDonConfig, setPreDynDonConfig] = useState<PreDownloadDynDonConfig>({
    budgetGib: 0, // 0 = auto-fit device free space
    safetyReservePct: 10,
    mode: 'uniform',
    media: 'auto',
  });
  const [tailoringItem, setTailoringItem] = useState<CatalogCollection | null>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          const free = Math.max(0, (est.quota ?? 0) - (est.usage ?? 0));
          if (free > 0) setDeviceFreeBytes(free);
        })
        .catch(() => {});
    }
  }, [archives.length]);

  const rawPreDynDonBytes =
    preDynDonConfig.budgetGib > 0
      ? Math.round(preDynDonConfig.budgetGib * 1024 * 1024 * 1024)
      : deviceFreeBytes ?? 16 * 1024 * 1024 * 1024;
  const usablePreDynDonBytes = Math.round(
    rawPreDynDonBytes * (1 - preDynDonConfig.safetyReservePct / 100)
  );

  // Load EnZIME Library catalog
  useEffect(() => {
    let cancelled = false;
    setEnzimeLoading(true);
    setEnzimeError(null);
    fetch('/api/catalog/enzime')
      .then((r) => r.json())
      .then((data: { items?: Array<Record<string, unknown>> }) => {
        if (cancelled) return;
        const mapped: CatalogCollection[] = (data.items ?? []).map((it) => {
          const sizeBytes = Number(it.sizeBytes ?? 0);
          return {
            id: String(it.id),
            source: 'enzime',
            filename: String(it.filename),
            title: String(it.title),
            language: String(it.language ?? 'en'),
            tier: it.tier === 'pro_lite' ? 'pro_lite' : 'free',
            publisher: String(it.publisher ?? 'EnZIME Library'),
            sizeBytes,
            sizeGib: Number((sizeBytes / (1024 * 1024 * 1024)).toFixed(4)),
            articleCount: Number(it.articleCount ?? 0),
            description: String(it.description ?? ''),
            domains: Array.isArray(it.domains) ? (it.domains as string[]) : [],
            sha256: String(it.sha256 ?? ''),
            downloadUrl: String(it.downloadUrl ?? ''),
          };
        });
        setEnzimeItems(mapped);
      })
      .catch((err) => {
        if (!cancelled) setEnzimeError(err instanceof Error ? err.message : 'Failed to load EnZIME catalog');
      })
      .finally(() => {
        if (!cancelled) setEnzimeLoading(false);
      });
    return () => {
      cancelled = true;
    };
  }, []);

  const fetchKiwixCatalog = async (
    q = kiwixQuery,
    lang = kiwixLang,
    media: 'all' | 'text' | 'images' = kiwixMedia,
    category: 'default' | 'prepper' | 'family' | 'entertainment' | 'homestead' = kiwixCategory
  ) => {
    setKiwixLoading(true);
    setKiwixError(null);
    try {
      const url = `/api/catalog/kiwix?q=${encodeURIComponent(q)}&lang=${encodeURIComponent(
        lang
      )}&media=${encodeURIComponent(media)}&category=${encodeURIComponent(category)}&count=18`;
      const resp = await fetch(url);
      const data = (await resp.json()) as {
        error?: string;
        entries?: Array<{
          id: string;
          title: string;
          filename: string;
          description: string;
          language: string;
          publisher: string;
          acquisitionUrl: string;
          advertisedSizeBytes: number;
          articleCount?: number;
          flavour?: string;
          mediaBadge?: string;
          featured?: boolean;
        }>;
      };
      if (!resp.ok || data.error) {
        setKiwixError(data.error || `Kiwix Library returned HTTP ${resp.status}`);
        setKiwixItems([]);
        return;
      }
      const mapped: CatalogCollection[] = (data.entries ?? []).map((entry) => ({
        id: entry.id,
        source: 'kiwix',
        filename: entry.filename,
        title: entry.title,
        language: entry.language,
        tier: 'free',
        publisher: entry.publisher,
        sizeBytes: entry.advertisedSizeBytes,
        sizeGib: Number((entry.advertisedSizeBytes / (1024 * 1024 * 1024)).toFixed(4)),
        articleCount: entry.articleCount ?? 0,
        description: entry.description,
        acquisitionUrl: entry.acquisitionUrl,
        flavour: entry.flavour,
        mediaBadge: entry.mediaBadge,
        featured: entry.featured,
      }));
      setKiwixItems(mapped);
    } catch (err) {
      setKiwixError(err instanceof Error ? err.message : 'Unable to reach Kiwix Library right now');
    } finally {
      setKiwixLoading(false);
    }
  };

  useEffect(() => {
    if (activeTab === 'kiwix') {
      fetchKiwixCatalog(kiwixQuery, kiwixLang, kiwixMedia, kiwixCategory);
    }
  }, [activeTab, kiwixLang, kiwixMedia, kiwixCategory]);

  const handleResolveMetalink = async (item: CatalogCollection) => {
    if (!item.acquisitionUrl) return;
    try {
      const resp = await fetch(
        `/api/catalog/kiwix/resolve?url=${encodeURIComponent(item.acquisitionUrl)}`
      );
      const data = await resp.json();
      if (resp.ok) {
        setMetalinkInfo((prev) => ({ ...prev, [item.id]: data }));
      }
    } catch {
      // ignore transient error
    }
  };

  const handleDownload = async (item: CatalogCollection) => {
    setDownloadingId(item.id);
    setDownloadingTitle(item.title);
    setDownloadProgress({ receivedBytes: 0, totalBytes: item.sizeBytes, pct: 0 });
    setDownloadErrors((prev) => {
      const next = { ...prev };
      delete next[item.id];
      return next;
    });
    const res = await downloadCatalogZim(item, (prog) => {
      setDownloadProgress(prog);
    });
    setDownloadingId(null);
    setDownloadingTitle(null);
    setDownloadProgress(null);
    if (!res.ok && res.error) {
      setDownloadErrors((prev) => ({ ...prev, [item.id]: res.error! }));
    }
  };

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary uppercase">
            Offline Book Catalog
          </span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Get Offline Books
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Download verified offline encyclopedias, medical references, and field manuals from the{' '}
            <strong>Kiwix Library</strong> (including English Wikipedia) or curated{' '}
            <strong>EnZIME Library</strong> packs — with <strong>Pre-Download DynDon</strong> to
            tailor depth to your available space before downloading.
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => navigate('R03')}
            className="min-h-[44px] px-gutter-lg rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-lg"
          >
            Open Downloaded Book
          </button>
          <button
            type="button"
            onClick={() => navigate('R01')}
            className="min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
          >
            My Library ({archives.length})
          </button>
        </div>
      </section>

      {/* Pre-Download DynDon Space Budget Bar (Applies to Wikipedia, Kiwix & EnZIME Downloads) */}
      <section className="bg-surface-container-low border border-primary/50 rounded-lg p-gutter-md sm:p-gutter-lg flex flex-col gap-gutter-sm">
        <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
          <div className="flex items-center gap-2 min-w-0">
            <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">
              tune
            </span>
            <div className="min-w-0">
              <span className="block font-label text-label-md font-semibold text-on-surface">
                Pre-Download DynDon · Fit Depth to Your Space
              </span>
              <span className="block text-[12px] text-on-surface-variant">
                Tailor Wikipedia &amp; large books to your available storage{' '}
                <strong className="text-on-surface">before</strong> downloading.
              </span>
            </div>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={preDynDonEnabled}
            onClick={() => setPreDynDonEnabled((prev) => !prev)}
            className={`min-h-[34px] px-gutter-md rounded border font-label text-label-sm font-semibold shrink-0 transition-colors ${
              preDynDonEnabled
                ? 'bg-primary-container text-on-primary-container border-primary'
                : 'bg-surface-container text-on-surface-variant border-outline-variant'
            }`}
          >
            {preDynDonEnabled ? 'DynDon Fit: ON' : 'DynDon Fit: OFF'}
          </button>
        </div>

        {preDynDonEnabled && (
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-2 border-t border-outline-variant">
            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-label text-[11px] uppercase text-outline mr-1">Target Space:</span>
              {(
                [
                  { label: deviceFreeBytes ? `Auto (${formatBytes(usablePreDynDonBytes)})` : 'Auto Free Space', gib: 0 },
                  { label: '500 MiB', gib: 0.5 },
                  { label: '2 GiB', gib: 2 },
                  { label: '8 GiB', gib: 8 },
                  { label: '16 GiB', gib: 16 },
                  { label: '64 GiB', gib: 64 },
                ] as const
              ).map((preset) => (
                <button
                  key={preset.gib}
                  type="button"
                  onClick={() => setPreDynDonConfig((prev) => ({ ...prev, budgetGib: preset.gib }))}
                  className={`min-h-[30px] px-2 rounded border font-mono text-[11px] transition-colors ${
                    preDynDonConfig.budgetGib === preset.gib
                      ? 'bg-secondary-container text-primary border-primary font-semibold'
                      : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                  }`}
                >
                  {preset.label}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap items-center gap-1.5">
              <span className="font-label text-[11px] uppercase text-outline">Mode:</span>
              <button
                type="button"
                onClick={() => setPreDynDonConfig((prev) => ({ ...prev, mode: 'uniform' }))}
                className={`min-h-[30px] px-2 rounded border font-label text-[11px] ${
                  preDynDonConfig.mode === 'uniform'
                    ? 'bg-secondary-container text-primary border-primary font-semibold'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                }`}
              >
                Uniform
              </button>
              <button
                type="button"
                onClick={() => setPreDynDonConfig((prev) => ({ ...prev, mode: 'weighted' }))}
                className={`min-h-[30px] px-2 rounded border font-label text-[11px] ${
                  preDynDonConfig.mode === 'weighted'
                    ? 'bg-secondary-container text-primary border-primary font-semibold'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                }`}
              >
                Weighted
              </button>
            </div>
          </div>
        )}
      </section>

      {downloadingId && downloadProgress && (
        <section className="bg-secondary-container/70 border border-primary rounded-lg p-gutter-md flex flex-col gap-1.5">
          <div className="flex flex-wrap items-center justify-between gap-2 font-mono text-mono-sm text-primary tabular-nums">
            <span className="font-semibold">
              {downloadProgress.pct >= 100
                ? `Mounting & verifying ${downloadingTitle || 'offline book'}...`
                : `Remapping & streaming ${downloadingTitle || 'offline book'}: ${formatBytes(
                    downloadProgress.receivedBytes
                  )}${
                    downloadProgress.totalBytes > 0
                      ? ` / ${formatBytes(downloadProgress.totalBytes)}`
                      : ''
                  }`}
            </span>
            <span>{downloadProgress.pct}%</span>
          </div>
          <div className="w-full h-2 rounded-full bg-surface-container overflow-hidden">
            <div
              className="h-full bg-primary transition-all duration-150"
              style={{ width: `${Math.max(4, downloadProgress.pct)}%` }}
            />
          </div>
        </section>
      )}

      {!isOnline && (
        <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-on-surface">
          You are currently offline. Previously downloaded books remain saved in your Library and
          open in Reader without internet access.
        </div>
      )}

      {/* Dual Source Switcher */}
      <div
        role="tablist"
        aria-label="ZIM library source"
        className="grid grid-cols-2 gap-gutter-xs bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xs max-w-lg"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'kiwix'}
          onClick={() => setActiveTab('kiwix')}
          className={`min-h-[44px] px-gutter-md rounded font-label text-label-lg transition-colors ${
            activeTab === 'kiwix'
              ? 'bg-primary-container text-on-primary-container font-semibold'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          Kiwix Library (Wikipedia &amp; Public)
        </button>
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'enzime'}
          onClick={() => setActiveTab('enzime')}
          className={`min-h-[44px] px-gutter-md rounded font-label text-label-lg transition-colors ${
            activeTab === 'enzime'
              ? 'bg-primary-container text-on-primary-container font-semibold'
              : 'text-on-surface-variant hover:text-on-surface'
          }`}
        >
          EnZIME Library ({enzimeItems.length})
        </button>
      </div>

      {/* Kiwix Library Tab (Default — Wikipedia English Text-only, With Images & Media at Top) */}
      {activeTab === 'kiwix' && (
        <div className="flex flex-col gap-gutter-lg">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-md">
            <form
              onSubmit={(e) => {
                e.preventDefault();
                setKiwixCategory('default');
                fetchKiwixCatalog(kiwixQuery, kiwixLang, kiwixMedia, 'default');
              }}
              className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-end"
            >
              <label className="sm:col-span-7 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">
                  Search Kiwix Library (Wikipedia, Prepper, Family &amp; Kids, Entertainment, Cooking)
                </span>
                <input
                  type="search"
                  value={kiwixQuery}
                  onChange={(e) => setKiwixQuery(e.target.value)}
                  placeholder="Leave blank for English Wikipedia, or search recipes, chess, kids, survival..."
                  className="w-full min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:outline-none"
                />
              </label>
              <label className="sm:col-span-2 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Language</span>
                <select
                  value={kiwixLang}
                  onChange={(e) => setKiwixLang(e.target.value as 'en' | 'es' | 'all')}
                  className="w-full min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md"
                >
                  <option value="en">English</option>
                  <option value="es">Spanish</option>
                  <option value="all">All languages</option>
                </select>
              </label>
              <button
                type="submit"
                disabled={kiwixLoading}
                className="sm:col-span-3 min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold"
              >
                {kiwixLoading ? 'Searching...' : 'Search Library'}
              </button>
            </form>

            {/* Quick Edition & Category Filters */}
            <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="font-label text-label-sm text-outline uppercase mr-1">Edition:</span>
                {(
                  [
                    ['all', 'All editions'],
                    ['text', 'Text-only'],
                    ['images', 'With images & media'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setKiwixMedia(key)}
                    className={`min-h-[34px] px-gutter-md rounded border font-label text-label-sm transition-colors ${
                      kiwixMedia === key
                        ? 'bg-secondary-container text-primary border-primary font-semibold'
                        : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>

              <div className="flex flex-wrap items-center gap-gutter-xs">
                <span className="font-label text-label-sm text-outline uppercase mr-1">Category:</span>
                {(
                  [
                    { label: 'Wikipedia (Default)', q: '', cat: 'default' as const },
                    { label: 'Prepper & Survival', q: '', cat: 'prepper' as const },
                    { label: 'Family & Kids', q: '', cat: 'family' as const },
                    { label: 'Entertainment & Games', q: '', cat: 'entertainment' as const },
                    { label: 'Cooking & Homestead', q: '', cat: 'homestead' as const },
                    { label: 'Medical', q: 'medicine', cat: 'default' as const },
                  ]
                ).map((preset) => {
                  const isActive = kiwixCategory === preset.cat && kiwixQuery === preset.q;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => {
                        setKiwixQuery(preset.q);
                        setKiwixCategory(preset.cat);
                        fetchKiwixCatalog(preset.q, kiwixLang, kiwixMedia, preset.cat);
                      }}
                      className={`min-h-[34px] px-gutter-sm rounded border font-label text-label-sm transition-colors ${
                        isActive
                          ? 'bg-surface-container-high text-primary border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          {kiwixCategory === 'prepper' && !isProActive && (
            <div className="bg-surface-container border border-primary/50 rounded-lg p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
              <div className="flex flex-col gap-1 max-w-2xl">
                <span className="font-label text-label-sm text-primary uppercase font-semibold">
                  Pro-Prepper Curated Packs &amp; DynDon Resizing
                </span>
                <p className="text-body-sm text-on-surface-variant">
                  Download public disaster, medical &amp; survival ZIMs below for free — or unlock
                  curated EnZIME off-grid power/radio packs and DynDon storage shrinking with
                  Pro-Prepper Pro Lite.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => setActiveTab('enzime')}
                  className="min-h-[38px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-sm"
                >
                  View EnZIME Packs
                </button>
                <button
                  type="button"
                  onClick={() =>
                    openUpgradeModal(
                      'Unlock curated Pro-Prepper off-grid packs and DynDon resizing.',
                      { placement: 'catalog_pro_pack' }
                    )
                  }
                  className="min-h-[38px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold"
                >
                  Upgrade · $4.99/mo
                </button>
              </div>
            </div>
          )}

          {kiwixError && (
            <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-tertiary">
              {kiwixError}
            </div>
          )}

          {kiwixLoading && kiwixItems.length === 0 && (
            <p className="font-mono text-mono-md text-on-surface-variant">
              Loading English Wikipedia &amp; Kiwix Library archives...
            </p>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            {kiwixItems.map((item) => {
              const installed = archives.some((a) => a.id === item.filename);
              const busy = downloadingId === item.id;
              const err = downloadErrors[item.id];
              const meta = metalinkInfo[item.id];
              const exceedsBudget =
                preDynDonEnabled && item.sizeBytes > 0 && item.sizeBytes > usablePreDynDonBytes;
              return (
                <article
                  key={item.id}
                  className={`min-w-0 bg-surface-container-low border rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md justify-between ${
                    item.featured ? 'border-primary/50' : 'border-outline-variant'
                  }`}
                >
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-1">
                      <div className="flex flex-wrap items-center gap-gutter-xs">
                        <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-0.5 rounded-sm uppercase">
                          {item.language === 'en' ? 'ENGLISH' : item.language.toUpperCase()}
                        </span>
                        {item.mediaBadge && (
                          <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-0.5 rounded-sm">
                            {item.mediaBadge}
                          </span>
                        )}
                      </div>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-mono-sm tabular-nums">
                      <span className="text-primary font-semibold whitespace-nowrap">
                        {item.sizeBytes > 0 ? formatBytes(item.sizeBytes) : 'Check size'}
                      </span>
                      {item.articleCount > 0 && (
                        <>
                          <span className="text-outline" aria-hidden="true">·</span>
                          <span className="text-on-surface-variant whitespace-nowrap">
                            {item.articleCount.toLocaleString()} articles
                          </span>
                        </>
                      )}
                    </div>
                    {preDynDonEnabled && item.sizeBytes > 0 && (
                      <p
                        className={`text-[12px] font-label ${
                          exceedsBudget ? 'text-tertiary' : 'text-primary'
                        }`}
                      >
                        {exceedsBudget
                          ? `Exceeds ${formatBytes(usablePreDynDonBytes)} budget · DynDon will tailor depth before download`
                          : `Fits inside your ${formatBytes(usablePreDynDonBytes)} space budget`}
                      </p>
                    )}
                    <h2 className="font-title text-title-md text-on-surface break-words">
                      {item.title}
                    </h2>
                    <p className="text-body-sm text-on-surface-variant line-clamp-3">
                      {item.description}
                    </p>
                    {meta && (
                      <div className="bg-surface-container-lowest border border-outline-variant rounded p-gutter-sm font-mono text-mono-sm text-on-surface-variant flex flex-col gap-0.5">
                        <span>Exact size: {formatBytes(meta.sizeBytes)}</span>
                        <span>Servers: {meta.mirrors.length} HTTPS mirror(s)</span>
                        {meta.digests[0] && (
                          <span className="truncate">
                            {meta.digests[0].algorithm}: {meta.digests[0].hex.slice(0, 20)}...
                          </span>
                        )}
                      </div>
                    )}
                    {busy && downloadProgress && (
                      <div className="flex flex-col gap-1">
                        <div className="flex items-center justify-between font-mono text-[11px] text-primary tabular-nums">
                          <span>
                            {downloadProgress.pct >= 100
                              ? 'Verifying & indexing book...'
                              : `Downloading ${formatBytes(downloadProgress.receivedBytes)}${
                                  downloadProgress.totalBytes > 0
                                    ? ` / ${formatBytes(downloadProgress.totalBytes)}`
                                    : ''
                                }`}
                          </span>
                          <span>{downloadProgress.pct}%</span>
                        </div>
                        <div className="w-full h-1.5 rounded-full bg-surface-container overflow-hidden">
                          <div
                            className="h-full bg-primary transition-all duration-150"
                            style={{ width: `${Math.max(4, downloadProgress.pct)}%` }}
                          />
                        </div>
                      </div>
                    )}
                    {err && (
                      <div className="bg-surface-container border border-tertiary/60 rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                        <p className="text-body-sm text-tertiary">{err}</p>
                        <p className="text-[12px] text-on-surface-variant">
                          Fallback option (DynDon unavailable): if direct in-app download fails on
                          your network, save the full unresized file through your browser, then open
                          it with <strong>Open Downloaded Book</strong>.
                        </p>
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <a
                            href={
                              meta?.mirrors?.[0] ||
                              `/api/catalog/download?source=kiwix&url=${encodeURIComponent(
                                item.acquisitionUrl || ''
                              )}&redirect=1`
                            }
                            download={item.filename}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-gutter-md rounded bg-surface-container-high text-on-surface border border-outline-variant hover:border-primary font-label text-label-sm font-semibold"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              open_in_new
                            </span>
                            <span>Fallback: Download Full File via Browser</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => navigate('R03')}
                            className="inline-flex items-center gap-1 min-h-[36px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-sm font-semibold"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              upload_file
                            </span>
                            <span>Open Downloaded Book</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    {installed ? (
                      <button
                        type="button"
                        onClick={() => navigate('R05', { zimId: item.filename })}
                        className="flex-1 min-h-[40px] px-gutter-md rounded bg-success-container text-primary border border-primary font-label text-label-md font-semibold"
                      >
                        Open Offline
                      </button>
                    ) : (
                      <SplitDownloadButton
                        primaryLabel={
                          busy
                            ? downloadProgress && downloadProgress.pct > 0 && downloadProgress.pct < 100
                              ? `Streaming (${downloadProgress.pct}%)...`
                              : 'Remapping & Verifying...'
                            : preDynDonEnabled
                            ? exceedsBudget
                              ? 'Tailor & Download (DynDon)'
                              : 'Download with DynDon'
                            : 'Download Full Archive'
                        }
                        busy={busy}
                        browserDownloadHref={
                          meta?.mirrors?.[0] ||
                          `/api/catalog/download?source=kiwix&url=${encodeURIComponent(
                            item.acquisitionUrl || ''
                          )}&redirect=1`
                        }
                        filename={item.filename}
                        onDirectDownload={() =>
                          preDynDonEnabled ? setTailoringItem(item) : handleDownload(item)
                        }
                        onTailorDynDon={() => setTailoringItem(item)}
                        onOpenLocalZim={() => navigate('R03')}
                        onInspectDetails={() => handleResolveMetalink(item)}
                      />
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        </div>
      )}

      {/* EnZIME Library Tab */}
      {activeTab === 'enzime' && (
        <div className="flex flex-col gap-gutter-lg">
          {enzimeLoading && (
            <p className="font-mono text-mono-md text-on-surface-variant">
              Loading EnZIME Library catalog &amp; SHA-256 digests...
            </p>
          )}
          {enzimeError && (
            <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-tertiary">
              {enzimeError}
            </div>
          )}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
            {enzimeItems.map((item) => {
              const installed = archives.some((a) => a.id === item.filename);
              const busy = downloadingId === item.id;
              const err = downloadErrors[item.id];
              return (
                <article
                  key={item.id}
                  className="min-w-0 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-md justify-between"
                >
                  <div className="flex flex-col gap-gutter-xs min-w-0">
                    <div className="flex flex-wrap items-center gap-gutter-xs">
                      <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-0.5 rounded-sm uppercase">
                        {item.language === 'en' ? 'ENGLISH' : item.language.toUpperCase()}
                      </span>
                      <span
                        className={`font-mono text-mono-sm px-gutter-sm py-0.5 rounded-sm uppercase ${
                          item.tier === 'pro_lite'
                            ? 'text-tertiary bg-tertiary-container'
                            : 'text-primary bg-success-container'
                        }`}
                      >
                        {item.tier === 'pro_lite' ? 'PRO LITE' : 'FREE'}
                      </span>
                    </div>
                    <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-mono-sm tabular-nums">
                      <span className="text-primary font-semibold whitespace-nowrap">
                        {formatBytes(item.sizeBytes)}
                      </span>
                      <span className="text-outline" aria-hidden="true">·</span>
                      <span className="text-on-surface-variant whitespace-nowrap">
                        {item.articleCount.toLocaleString()} articles
                      </span>
                    </div>
                    <h2 className="font-title text-title-md text-on-surface break-words">
                      {item.title}
                    </h2>
                    <p className="text-body-sm text-on-surface-variant">{item.description}</p>
                    {err && (
                      <div className="bg-surface-container border border-tertiary/60 rounded-md p-gutter-md flex flex-col gap-gutter-sm">
                        <p className="text-body-sm text-tertiary">{err}</p>
                        <p className="text-[12px] text-on-surface-variant">
                          Fallback option (DynDon unavailable): if direct in-app download fails on
                          your network, save the full unresized file through your browser, then open
                          it via <strong>Open Downloaded Book</strong>.
                        </p>
                        <div className="flex flex-wrap items-center gap-gutter-xs">
                          <a
                            href={
                              item.downloadUrl ||
                              `/api/catalog/download?source=enzime&id=${encodeURIComponent(item.id)}`
                            }
                            download={item.filename}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1.5 min-h-[36px] px-gutter-md rounded bg-surface-container-high text-on-surface border border-outline-variant hover:border-primary font-label text-label-sm font-semibold"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              open_in_new
                            </span>
                            <span>Fallback: Download Full File via Browser</span>
                          </a>
                          <button
                            type="button"
                            onClick={() => navigate('R03')}
                            className="inline-flex items-center gap-1 min-h-[36px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-sm font-semibold"
                          >
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              upload_file
                            </span>
                            <span>Open Downloaded Book</span>
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-gutter-sm">
                    {installed ? (
                      <button
                        type="button"
                        onClick={() => navigate('R05', { zimId: item.filename })}
                        className="w-full min-h-[44px] px-gutter-lg rounded bg-success-container text-primary border border-primary font-label text-label-lg font-semibold"
                      >
                        Verified Offline · Open in Reader
                      </button>
                    ) : (
                      <SplitDownloadButton
                        primaryLabel={
                          busy
                            ? 'Downloading & Verifying...'
                            : preDynDonEnabled
                            ? 'Download with DynDon'
                            : 'Download & Verify Offline'
                        }
                        busy={busy}
                        browserDownloadHref={
                          item.downloadUrl ||
                          `/api/catalog/download?source=enzime&id=${encodeURIComponent(item.id)}`
                        }
                        filename={item.filename}
                        minHeightClass="min-h-[44px]"
                        onDirectDownload={() =>
                          preDynDonEnabled ? setTailoringItem(item) : handleDownload(item)
                        }
                        onTailorDynDon={() => setTailoringItem(item)}
                        onOpenLocalZim={() => navigate('R03')}
                      />
                    )}
                  </div>
                </article>
              );
            })}
          </div>

          {/* Creator-Authored ZIM Distribution Integrated Directly into EnZIME Library */}
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg mt-2">
            <div className="flex flex-col gap-1.5 max-w-2xl">
              <span className="font-mono text-[11px] uppercase text-primary font-semibold">
                EnZIME Creator Distribution · Integrated into EnZIME Library
              </span>
              <h2 className="font-title text-title-md text-on-surface">
                Author, publish &amp; monetize your own offline ZIM guides here
              </h2>
              <p className="text-body-sm text-on-surface-variant leading-relaxed">
                Regional rapid-response manuals (earthquake, wildfire, coastal storm), clinical
                field handbooks, and homesteading guides built as cleanly-licensed de novo ZIMs
                publish directly alongside EnZIME&apos;s curated books — verified with SHA-256,
                DynDon-compatible, and monetized via RevenueCat creator revenue share.
              </p>
            </div>
            <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
              <button
                type="button"
                onClick={() => navigate('D08')}
                className="min-h-[40px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap"
              >
                Prepare Licensed ZIM
              </button>
              <button
                type="button"
                onClick={() =>
                  openUpgradeModal(
                    'Author de novo ZIM books with our WYSIWYG & PDF/Web ingestion studio and publish directly into the EnZIME Library catalog with creator revenue share.',
                    { placement: 'zim_author_studio' }
                  )
                }
                className="min-h-[40px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold whitespace-nowrap"
              >
                Author &amp; Publish · Pro
              </button>
            </div>
          </section>
        </div>
      )}

      {tailoringItem && (
        <PreDownloadDynDonModal
          item={tailoringItem}
          deviceFreeBytes={deviceFreeBytes}
          config={preDynDonConfig}
          onConfigChange={setPreDynDonConfig}
          onClose={() => setTailoringItem(null)}
          onStartDownload={(chosen) => handleDownload(chosen)}
        />
      )}
    </div>
  );
};

/* D07 · Storage Locations (Live Browser Storage Telemetry) */
export const StorageLocationsView: React.FC = () => {
  const { storageLocations, setActiveStorageLocation, totalZimBytes, isProActive, openUpgradeModal } =
    useEnzime();
  const [quotaInfo, setQuotaInfo] = useState<{ usage: number; quota: number } | null>(null);

  useEffect(() => {
    if (navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          setQuotaInfo({ usage: est.usage ?? 0, quota: est.quota ?? 0 });
        })
        .catch(() => {});
    }
  }, [totalZimBytes]);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-secondary uppercase">DynDon Storage</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Storage locations
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Choose where EnZIME stores your downloaded offline books and check how much space your
          library is using on this device.
        </p>
      </section>

      {quotaInfo && (
        <div className="bg-surface-container-low border border-primary rounded-lg p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md font-mono text-mono-sm tabular-nums">
          <span>
            Live Browser Vault Usage: <strong className="text-primary">{formatBytes(quotaInfo.usage)}</strong>{' '}
            (ZIM binaries: {formatBytes(totalZimBytes)})
          </span>
          <span className="text-on-surface-variant">
            Origin Quota: {formatBytes(quotaInfo.quota)}
          </span>
        </div>
      )}

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        {storageLocations.map((loc) => {
          const isBrowserSupported = loc.id === 'loc-idb';
          return (
            <article
              key={loc.id}
              className={`bg-surface-container-low border rounded-lg p-gutter-xl flex flex-col gap-gutter-md justify-between ${
                loc.isActive ? 'border-primary' : 'border-outline-variant'
              }`}
            >
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-mono-sm text-secondary">{loc.kind}</span>
                  {loc.isActive ? (
                    <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-0.5 rounded-sm">
                      ACTIVE
                    </span>
                  ) : (
                    <span className="font-mono text-mono-sm text-outline bg-surface-container px-gutter-sm py-0.5 rounded-sm">
                      NATIVE APP ONLY
                    </span>
                  )}
                </div>
                <h2 className="font-title text-title-md text-on-surface">{loc.name}</h2>
                <p className="text-body-sm text-on-surface-variant leading-relaxed">
                  {loc.mountPath}
                </p>
              </div>
              {isBrowserSupported ? (
                <button
                  type="button"
                  onClick={() => setActiveStorageLocation(loc.id)}
                  className="min-h-[40px] px-gutter-lg rounded font-label text-label-lg bg-secondary-container text-on-surface border border-outline-variant"
                >
                  Active on this device
                </button>
              ) : (
                <div className="min-h-[40px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant flex items-center justify-center font-label text-label-sm text-outline text-center">
                  Available in native Android / Desktop build
                </div>
              )}
            </article>
          );
        })}
      </div>

      <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-lg flex items-start gap-gutter-md">
        <span className="material-symbols-outlined text-tertiary text-[20px] shrink-0 mt-0.5" aria-hidden="true">
          info
        </span>
        <p className="text-body-sm text-on-surface-variant leading-relaxed">
          <strong className="text-on-surface">Android SD Card &amp; Scoped Storage Notice:</strong>{' '}
          Writable removable microSD card access cannot be guaranteed across all Android versions
          and OEM devices under Google Play Scoped Storage rules. In the native Android app,
          choosing a shared folder or SD card uses Android&apos;s user-granted Folder Picker (SAF)
          on a best-effort basis and automatically falls back to internal app storage whenever
          removable media writes are restricted.
        </p>
      </div>

      {!isProActive && (
        <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="min-w-0">
            <h2 className="font-title text-title-sm text-on-surface">
              Tight on phone or SD card space?
            </h2>
            <p className="text-body-sm text-on-surface-variant">
              Pro-Prepper Pro Lite includes on-device DynDon storage fitting so multi-GB archives
              automatically resize to fit whatever free space remains.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openUpgradeModal(
                'Fit large offline libraries to tight internal storage or microSD cards with DynDon.',
                { placement: 'storage_sd_cross_sell' }
              )
            }
            className="min-h-[38px] px-gutter-md rounded bg-secondary-container text-primary border border-primary/40 hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
          >
            Unlock DynDon Fitting
          </button>
        </div>
      )}
    </div>
  );
};

/* D08 · Excerpt & Stitch ZIM Builder with Derivative License Remarking & De Novo Redistribution Clarifier */
export const ExcerptBuilderView: React.FC = () => {
  const { archives, articles, applyDynDonSelection, navigate, isProActive, openUpgradeModal } =
    useEnzime();
  const [title, setTitle] = useState('Regional Earthquake & Medical Field Excerpt 2026');
  const [selectedZimIds, setSelectedZimIds] = useState<string[]>(() =>
    archives.slice(0, 1).map((a) => a.id)
  );
  const [workOrigin, setWorkOrigin] = useState<'derivative' | 'de_novo'>('derivative');
  const [deNovoLicense, setDeNovoLicense] = useState<string>('CC-BY-SA-4.0');
  const [authorAttribution, setAuthorAttribution] = useState<string>('');
  const [busy, setBusy] = useState(false);

  const selectedSourceArchives = useMemo(
    () => archives.filter((a) => selectedZimIds.includes(a.id)),
    [archives, selectedZimIds]
  );

  const licenseResolution = useMemo(
    () =>
      resolveDerivativeLicense(
        workOrigin === 'de_novo'
          ? []
          : selectedSourceArchives.map((a) => ({
              id: a.id,
              title: a.title,
              filename: a.filename,
              license: a.license,
            }))
      ),
    [selectedSourceArchives, workOrigin]
  );

  const candidateArticles = useMemo(
    () => articles.filter((a) => selectedZimIds.includes(a.zimId)),
    [articles, selectedZimIds]
  );

  const topicEntries = useMemo(() => {
    const map = new Map<string, { key: string; domain: string; topic: string; bytes: number; count: number }>();
    for (const a of candidateArticles) {
      const key = `${a.domain}::${a.topic}`;
      const existing = map.get(key);
      if (existing) {
        existing.bytes += a.byteLength ?? 2048;
        existing.count += 1;
      } else {
        map.set(key, { key, domain: a.domain, topic: a.topic, bytes: a.byteLength ?? 2048, count: 1 });
      }
    }
    return [...map.values()];
  }, [candidateArticles]);

  const [selectedTopicKeys, setSelectedTopicKeys] = useState<string[]>([]);

  useEffect(() => {
    setSelectedTopicKeys(topicEntries.map((t) => t.key));
  }, [topicEntries.map((t) => t.key).join('|')]);

  const estimatedBytes = topicEntries
    .filter((t) => selectedTopicKeys.includes(t.key))
    .reduce((s, t) => s + t.bytes, 0);

  const handleBuild = async (mode: 'excerpt' | 'stitch') => {
    setBusy(true);
    const domains = [
      ...new Set(
        topicEntries
          .filter((t) => selectedTopicKeys.includes(t.key))
          .map((t) => t.domain)
      ),
    ];
    const report = await applyDynDonSelection({
      mode,
      targetZimIds: selectedZimIds,
      keepDomains: domains,
      keepTopicKeys: selectedTopicKeys,
      customName: title,
      replaceSources: false,
      desiredLicense: workOrigin === 'de_novo' ? deNovoLicense : undefined,
      desiredAttribution: authorAttribution.trim() || undefined,
      isDeNovo: workOrigin === 'de_novo',
    });
    setBusy(false);
    if (report) {
      navigate('R01');
    }
  };

  const selectedDeNovoOption =
    DE_NOVO_LICENSE_OPTIONS.find((opt) => opt.id === deNovoLicense) ?? DE_NOVO_LICENSE_OPTIONS[0];

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-secondary uppercase">DynDon Export &amp; Licensing</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Create excerpt / stitch ZIM
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Package selected topics into a standalone ZIM v6 binary with automatic source license
          remarking — or declare a redistribution license for original de novo editions destined
          for community sharing or the EnZIME Library.
        </p>
      </section>

      {!isProActive && (
        <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md max-w-3xl">
          <p className="text-body-sm text-on-surface-variant">
            <strong className="text-on-surface">Pro-Prepper Pro Lite</strong> unlocks writing
            custom excerpt and stitched ZIM binaries to your offline Library.
          </p>
          <button
            type="button"
            onClick={() =>
              openUpgradeModal(
                'Creating standalone excerpt and stitched ZIM binaries is included in Pro-Prepper Pro Lite.',
                { placement: 'excerpt_studio_upsell' }
              )
            }
            className="min-h-[38px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
          >
            Unlock Pro Lite
          </button>
        </div>
      )}

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg max-w-3xl">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">Output edition title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:outline-none"
          />
        </label>

        {/* Provenance & Redistribution Licensing Mode */}
        <div className="flex flex-col gap-gutter-sm border border-outline-variant rounded-md p-gutter-md bg-surface-container">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-md font-semibold text-on-surface">
              License Provenance &amp; Redistribution Rights
            </span>
            <span className="font-mono text-[11px] font-semibold text-primary">
              Writes M/License:{' '}
              {workOrigin === 'de_novo' ? selectedDeNovoOption.spdx : licenseResolution.resolvedSpdx}
            </span>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            <button
              type="button"
              onClick={() => setWorkOrigin('derivative')}
              className={`p-2.5 rounded border text-left transition-colors ${
                workOrigin === 'derivative'
                  ? 'bg-secondary-container border-primary text-on-surface'
                  : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="block font-label text-label-sm font-semibold">
                Derivative of Mounted ZIM(s)
              </span>
              <span className="block text-[11px] opacity-85 mt-0.5">
                Auto-remarks source licenses &amp; writes a compatible derivative M/License
              </span>
            </button>
            <button
              type="button"
              onClick={() => setWorkOrigin('de_novo')}
              className={`p-2.5 rounded border text-left transition-colors ${
                workOrigin === 'de_novo'
                  ? 'bg-secondary-container border-primary text-on-surface'
                  : 'bg-surface-container-lowest border-outline-variant text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="block font-label text-label-sm font-semibold">
                De Novo Original Work (Redistribution)
              </span>
              <span className="block text-[11px] opacity-85 mt-0.5">
                Clarify your desired license for sharing or monetizing inside EnZIME Library
              </span>
            </button>
          </div>

          {workOrigin === 'derivative' ? (
            <div
              className={`rounded border p-gutter-sm flex flex-col gap-1 ${
                !licenseResolution.compatible
                  ? 'bg-tertiary-container/30 border-tertiary'
                  : 'bg-surface-container-lowest border-outline-variant'
              }`}
            >
              <p className="text-[12px] text-on-surface-variant leading-snug">
                {licenseResolution.explanation}
              </p>
              {licenseResolution.sourceLicenses.length > 0 && (
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-outline">
                  {licenseResolution.sourceLicenses.map((src) => (
                    <span key={src.zimId}>
                      {src.title}: <strong className="text-on-surface-variant">{src.rawLicense}</strong>
                    </span>
                  ))}
                </div>
              )}
              {!licenseResolution.compatible && licenseResolution.warning && (
                <p className="text-[12px] text-tertiary font-medium pt-0.5">
                  {licenseResolution.warning}
                </p>
              )}
            </div>
          ) : (
            <div className="flex flex-col gap-2.5 bg-surface-container-lowest border border-outline-variant rounded p-gutter-sm">
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Desired redistribution license for this de novo ZIM
                </span>
                <select
                  value={deNovoLicense}
                  onChange={(e) => setDeNovoLicense(e.target.value)}
                  className="min-h-[40px] px-gutter-sm rounded bg-surface-container border border-outline-variant text-on-surface text-body-sm focus:border-primary focus:outline-none"
                >
                  {DE_NOVO_LICENSE_OPTIONS.map((opt) => (
                    <option key={opt.id} value={opt.id}>
                      {opt.label} ({opt.id})
                    </option>
                  ))}
                </select>
              </label>
              <p className="text-[12px] text-on-surface-variant">
                {selectedDeNovoOption.redistributionNote}{' '}
                <strong className={!selectedDeNovoOption.nonCommercial ? 'text-primary' : 'text-tertiary'}>
                  {!selectedDeNovoOption.nonCommercial
                    ? 'Eligible for paid distribution inside EnZIME Library.'
                    : 'Free/non-commercial sharing only (not eligible for paid EnZIME packs).'}
                </strong>
              </p>
              <label className="flex flex-col gap-1">
                <span className="font-label text-label-sm text-on-surface">
                  Author / Publisher attribution (written to M/Attribution)
                </span>
                <input
                  type="text"
                  value={authorAttribution}
                  onChange={(e) => setAuthorAttribution(e.target.value)}
                  placeholder="e.g., Jane Doe · SoCal CERT Field Team (2026)"
                  className="min-h-[38px] px-gutter-sm rounded bg-surface-container border border-outline-variant text-on-surface text-body-sm placeholder:text-outline focus:border-primary focus:outline-none"
                />
              </label>
            </div>
          )}
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">Source ZIM archive(s)</span>
          <div className="flex flex-wrap gap-gutter-xs">
            {archives.map((a) => {
              const checked = selectedZimIds.includes(a.id);
              return (
                <button
                  key={a.id}
                  type="button"
                  onClick={() =>
                    setSelectedZimIds((prev) =>
                      prev.includes(a.id) ? prev.filter((id) => id !== a.id) : [...prev, a.id]
                    )
                  }
                  className={`min-h-[38px] px-gutter-md rounded border font-mono text-mono-sm ${
                    checked
                      ? 'bg-secondary-container text-primary border-primary'
                      : 'bg-surface-container text-on-surface-variant border-outline-variant'
                  }`}
                >
                  {a.shortLabel} ({formatBytes(a.sizeBytes)}){a.license ? ` · ${a.license}` : ''}
                </button>
              );
            })}
          </div>
        </div>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">Included topics</span>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md divide-y divide-outline-variant">
            {topicEntries.map((t) => {
              const checked = selectedTopicKeys.includes(t.key);
              return (
                <label
                  key={t.key}
                  className="flex flex-wrap items-center justify-between gap-x-gutter-sm gap-y-1 px-gutter-md py-2 min-h-[44px] cursor-pointer"
                >
                  <span className="flex items-center gap-gutter-sm min-w-0">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedTopicKeys((prev) =>
                          prev.includes(t.key) ? prev.filter((id) => id !== t.key) : [...prev, t.key]
                        )
                      }
                      className="rounded border-outline accent-[#34E0D4] shrink-0"
                    />
                    <span className="text-body-md text-on-surface break-words">
                      {t.domain} · {t.topic}
                    </span>
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums whitespace-nowrap shrink-0">
                    {t.count} art · {formatBytes(t.bytes)}
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-outline-variant">
          <span className="font-mono text-mono-md text-primary tabular-nums">
            Selected content: {formatBytes(estimatedBytes)}
          </span>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              disabled={busy || selectedTopicKeys.length === 0}
              onClick={() => handleBuild('stitch')}
              className="min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg disabled:opacity-40"
            >
              Combine into Book
            </button>
            <button
              type="button"
              disabled={busy || selectedTopicKeys.length === 0}
              onClick={() => handleBuild('excerpt')}
              className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold disabled:opacity-40"
            >
              {busy ? 'Saving offline book...' : 'Save Custom Excerpt'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* X02 · Offline Readiness Check */
export const ReadinessView: React.FC = () => {
  const { archives, notes, verifyArchiveIntegrity, isProActive, navigate } = useEnzime();
  const isOnline = useOnlineStatus();
  const [swActive, setSwActive] = useState<boolean>(false);
  const [kokoroCached, setKokoroCached] = useState<boolean>(false);
  const [verifiedBlobCount, setVerifiedBlobCount] = useState<number | null>(null);
  const [running, setRunning] = useState(false);

  const runLiveChecks = async () => {
    setRunning(true);
    if ('serviceWorker' in navigator) {
      setSwActive(Boolean(navigator.serviceWorker.controller));
    }
    try {
      if ('caches' in window) {
        const cacheNames = await caches.keys();
        let foundKokoro = kokoroTts.getStatus().state === 'ready';
        if (!foundKokoro) {
          for (const name of cacheNames) {
            if (name.includes('transformers')) {
              const cache = await caches.open(name);
              const keys = await cache.keys();
              if (keys.some((req) => req.url.toLowerCase().includes('kokoro'))) {
                foundKokoro = true;
                break;
              }
            }
          }
        }
        setKokoroCached(foundKokoro);
      }
    } catch {
      setKokoroCached(kokoroTts.getStatus().state === 'ready');
    }
    let okCount = 0;
    for (const z of archives) {
      const res = await verifyArchiveIntegrity(z.id);
      if (res.ok) okCount += 1;
    }
    setVerifiedBlobCount(okCount);
    setRunning(false);
  };

  useEffect(() => {
    runLiveChecks();
  }, [archives.length]);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary uppercase">Offline Check</span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Offline readiness check
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Live verification of your local SHA-256 book archives, bundled self-hosted fonts/icons,
            service worker control, notes storage, and Kokoro-82M voice cache.
          </p>
        </div>
        <button
          type="button"
          disabled={running}
          onClick={runLiveChecks}
          className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold shrink-0"
        >
          {running ? 'Checking...' : 'Run check again'}
        </button>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
        {[
          {
            title: 'Saved Offline Books (SHA-256 Verified)',
            ok: verifiedBlobCount === archives.length && archives.length > 0,
            detail:
              verifiedBlobCount === null
                ? 'Checking...'
                : `${verifiedBlobCount} of ${archives.length} downloaded book(s) verified intact in IndexedDB`,
          },
          {
            title: 'Offline App Shell & Self-Hosted Fonts/Icons',
            ok: swActive,
            detail: swActive
              ? 'Service worker is actively controlling this page with locally bundled fonts and icons (zero CDN dependency)'
              : 'Service worker is not yet controlling this session — install the PWA or reload once in production build to activate offline shell caching',
          },
          {
            title: 'Kokoro-82M Neural Voice Model Cache',
            ok: kokoroCached,
            detail: kokoroCached
              ? 'Kokoro-82M ONNX voice weights are cached locally on this device for offline read-aloud'
              : 'Not cached yet — open Preferences → Voice & Audio and click Preload before going offline',
          },
          {
            title: 'Your Notes & Highlights',
            ok: true,
            detail: `${notes.length} note(s) and highlight(s) persisted locally in IndexedDB`,
          },
          {
            title: 'Connection & Membership',
            ok: true,
            detail: `${isOnline ? 'Connected' : 'Offline Mode'} · ${
              isProActive
                ? 'Pro-Prepper Pro Lite active'
                : 'Free Plan active (Offline Reader, Highlights & Notes)'
            }`,
          },
        ].map((item) => (
          <div
            key={item.title}
            className="bg-surface-container-low border border-outline-variant rounded-md p-gutter-lg flex items-start justify-between gap-gutter-md"
          >
            <div>
              <h2 className="font-label text-label-lg text-on-surface">{item.title}</h2>
              <p className="text-body-sm text-on-surface-variant">{item.detail}</p>
            </div>
            <span
              className={`material-symbols-outlined text-[20px] ${
                item.ok ? 'text-primary' : 'text-tertiary'
              }`}
              aria-hidden="true"
            >
              {item.ok ? 'verified' : 'warning'}
            </span>
          </div>
        ))}
      </div>

      <div>
        <button
          type="button"
          onClick={() => navigate('X01')}
          className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
        >
          Return Home
        </button>
      </div>
    </div>
  );
};

/* S01 · Account, Billing & Live Workspace Preferences */
export const PreferencesView: React.FC = () => {
  // Below the desktop breakpoint each group folds; one is open at a time.
  type PrefGroup = 'look' | 'text' | 'storage' | 'voice';
  const [openGroup, setOpenGroup] = useState<PrefGroup | null>('look');
  const fold = (group: PrefGroup) => (openGroup === group ? '' : 'max-lg:hidden');
  const foldHead = (group: PrefGroup, label: string, icon: string) => (
    <button
      type="button"
      aria-expanded={openGroup === group}
      onClick={() => setOpenGroup(openGroup === group ? null : group)}
      className="lg:hidden w-full flex items-center justify-between gap-gutter-sm min-h-[52px] px-gutter-md rounded-md bg-surface-container border border-outline-variant text-left"
    >
      <span className="flex items-center gap-gutter-sm">
        <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
          {icon}
        </span>
        <span className="font-title text-title-sm text-on-surface">{label}</span>
      </span>
      <span className="material-symbols-outlined text-on-surface-variant text-[20px]" aria-hidden="true">
        {openGroup === group ? 'expand_less' : 'expand_more'}
      </span>
    </button>
  );
  const {
    preferences,
    updatePreferences,
    activeTheme,
    allThemes,
    selectTheme,
    navigate,
    entitlement,
    billingConfig,
    billingLoading,
    isProActive,
    isGraceExpired,
    richTasteTestUsed,
    downgradeToFree,
    restorePurchases,
    refreshGraceLeaseOnline,
    linkBillingAccountId,
    openUpgradeModal,
    showToast,
  } = useEnzime();

  const [editingAccountId, setEditingAccountId] = useState(false);
  const [accountIdDraft, setAccountIdDraft] = useState(entitlement.appUserId);
  const [accountIdError, setAccountIdError] = useState<string | null>(null);
  const [kokoroStatus, setKokoroStatus] = useState<KokoroEngineStatus>(() => kokoroTts.getStatus());
  const [testingVoice, setTestingVoice] = useState(false);
  const [voiceTestError, setVoiceTestError] = useState<string | null>(null);

  useEffect(() => {
    return kokoroTts.subscribe(setKokoroStatus);
  }, []);

  useEffect(() => {
    if (!editingAccountId) {
      setAccountIdDraft(entitlement.appUserId);
    }
  }, [entitlement.appUserId, editingAccountId]);

  const selectedKokoroVoice = preferences.ttsKokoroVoice || 'af_heart';
  const selectedTtsVolume = preferences.ttsVolume ?? 1.0;
  const selectedTtsRate = preferences.ttsRate ?? 1.0;
  const selectedTtsContinuous = preferences.ttsContinuous ?? true;

  const handleTestVoice = async () => {
    setVoiceTestError(null);
    setTestingVoice(true);
    try {
      await kokoroTts.playTestSample(selectedKokoroVoice, selectedTtsRate, selectedTtsVolume);
    } catch (err) {
      setVoiceTestError(
        err instanceof Error
          ? err.message
          : 'Unable to play Kokoro-82M sample right now. Check connection on first load so the voice model can cache offline.'
      );
    } finally {
      setTestingVoice(false);
    }
  };

  const safeManagementUrl = sanitizeExternalHttpsUrl(entitlement.managementUrl);

  const handleSaveAccountId = async (e: React.FormEvent) => {
    e.preventDefault();
    setAccountIdError(null);
    const trimmed = accountIdDraft.trim();
    if (!isValidAppUserId(trimmed)) {
      setAccountIdError('Use 3–128 characters (letters, numbers, email symbols, ., _, -, :).');
      return;
    }
    const res = await linkBillingAccountId(trimmed);
    if (!res.ok && res.error) {
      setAccountIdError(res.error);
      return;
    }
    setEditingAccountId(false);
  };

  const handleCopyAccountId = () => {
    if (navigator.clipboard?.writeText) {
      navigator.clipboard
        .writeText(entitlement.appUserId)
        .then(() => showToast('Copied Account ID to clipboard'))
        .catch(() => showToast('Could not copy automatically — select and copy the ID.'));
    }
  };

  const budgetDisplay = preferences.budgetUnlimited
    ? 'Unlimited (No cap)'
    : preferences.deviceBudgetGib >= 1024
    ? `${(preferences.deviceBudgetGib / 1024).toFixed(2).replace(/\.00$/, '')} TiB (${preferences.deviceBudgetGib} GiB)`
    : `${preferences.deviceBudgetGib} GiB`;

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Preferences
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Every change here takes effect as you make it and is kept.
          </p>
        </div>
        <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-md py-gutter-xs rounded-sm shrink-0">
          Saved as you go
        </span>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left: Live Appearance, Typography & Storage Budget (7 cols) */}
        <div className="lg:col-span-7 lg:bg-surface-container-low lg:border lg:border-outline-variant lg:rounded-lg lg:p-gutter-xl flex flex-col gap-gutter-sm lg:gap-gutter-lg">
          <div className="flex items-center justify-between gap-2">
            <h2 className="font-title text-title-md text-on-surface">
              How it looks, reads and stores
            </h2>
            <button
              type="button"
              onClick={() =>
                updatePreferences({
                  readerFontSizePx: 17,
                  colorTheme: 'daybreak',
                  accentColor: 'teal',
                  deviceBudgetGib: 256,
                  budgetUnlimited: false,
                })
              }
              className="font-label text-label-sm text-outline hover:text-primary"
            >
              Reset defaults
            </button>
          </div>

          {/* Instant Built-In & Custom Theme Selector */}
          {foldHead('look', 'Look', 'palette')}
          <div className={`flex flex-col gap-gutter-sm ${fold('look')}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-md text-on-surface">
                Active theme: <strong className="text-primary">{activeTheme.name}</strong>
              </span>
              <button
                type="button"
                onClick={() => navigate('T01')}
                className="inline-flex items-center gap-1 min-h-[34px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold"
              >
                <span className="material-symbols-outlined text-[15px]" aria-hidden="true">
                  palette
                </span>
                <span>Open Theme Studio (Customize, Share &amp; Export)</span>
              </button>
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-3 gap-gutter-sm">
              {allThemes.slice(0, 9).map((t) => {
                const active = activeTheme.id === t.id;
                return (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => selectTheme(t.id)}
                    className={`flex flex-col items-start gap-2 p-gutter-sm rounded-md border text-left transition-all ${
                      active
                        ? 'border-primary ring-2 ring-primary/40 bg-secondary-container'
                        : 'border-outline-variant bg-surface-container hover:border-primary/60'
                    }`}
                  >
                    <div
                      className="w-full h-7 rounded flex items-center justify-between px-2 border border-black/20"
                      style={{ backgroundColor: t.colors.background, color: t.colors.text }}
                    >
                      <span className="font-mono text-[11px] font-semibold">Aa</span>
                      <div className="flex items-center gap-1">
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: t.colors.primary }}
                        />
                        <span
                          className="w-2.5 h-2.5 rounded-full"
                          style={{ backgroundColor: t.colors.secondary }}
                        />
                      </div>
                    </div>
                    <span className="font-label text-label-sm text-on-surface font-medium truncate w-full">
                      {t.name}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => navigate('T01')}
              className="text-left font-label text-label-sm text-primary hover:underline"
            >
              Browse all {allThemes.length} built-in &amp; custom themes (Christmas, Easter, Halloween, Glassmorphic, Acrylic, Brutalist &amp; more) →
            </button>
          </div>

          {/* Instant Font Size Slider + Live Reader Preview */}
          {foldHead('text', 'Text size', 'format_size')}
          <div className={`flex flex-col gap-gutter-sm ${fold('text')}`}>
            <label className="flex flex-col gap-gutter-xs">
              <div className="flex justify-between items-center">
                <span className="font-label text-label-md text-on-surface">
                  Reader &amp; interface font size
                </span>
                <span className="font-mono text-mono-md text-primary tabular-nums font-semibold">
                  {preferences.readerFontSizePx}px
                </span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <span className="font-mono text-mono-sm text-outline">14px</span>
                <input
                  type="range"
                  min={14}
                  max={24}
                  step={1}
                  value={preferences.readerFontSizePx}
                  onInput={(e) =>
                    updatePreferences({ readerFontSizePx: Number(e.currentTarget.value) })
                  }
                  onChange={(e) => updatePreferences({ readerFontSizePx: Number(e.target.value) })}
                  className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
                <span className="font-mono text-mono-sm text-outline">24px</span>
              </div>
            </label>

            {/* Instant Live Reader Preview */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-1">
              <span className="font-mono text-mono-sm text-primary uppercase">
                Live Reader Preview
              </span>
              <p
                className="font-editorial text-on-surface"
                style={{ fontSize: `${preferences.readerFontSizePx}px`, lineHeight: 1.6 }}
              >
                Potable drinking water is clinically equivalent to sterile saline for initial wound
                irrigation when sterile supplies are unavailable.
              </p>
            </div>
          </div>

          {/* DynDon Storage Budget Cap (Full Wikipedia & Multi-ZIM Ready) */}
          {foldHead('storage', 'Space for books', 'sd_storage')}
          <div className={`flex flex-col gap-gutter-sm lg:pt-gutter-sm lg:border-t border-outline-variant ${fold('storage')}`}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <span className="block font-label text-label-md text-on-surface">
                  DynDon storage budget cap
                </span>
                <span className="text-body-sm text-on-surface-variant">
                  Full English Wikipedia with images needs ~115 GiB; text-only needs ~55 GiB.
                </span>
              </div>
              <span className="font-mono text-mono-md text-primary tabular-nums font-semibold">
                {budgetDisplay}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-gutter-xs">
              {[
                { label: '64 GiB', gib: 64, unlimited: false },
                { label: '128 GiB (Full Wiki)', gib: 128, unlimited: false },
                { label: '256 GiB', gib: 256, unlimited: false },
                { label: '512 GiB', gib: 512, unlimited: false },
                { label: '1 TiB', gib: 1024, unlimited: false },
                { label: '2 TiB', gib: 2048, unlimited: false },
                { label: 'Unlimited', gib: preferences.deviceBudgetGib, unlimited: true },
              ].map((preset) => {
                const active = preset.unlimited
                  ? preferences.budgetUnlimited
                  : !preferences.budgetUnlimited && preferences.deviceBudgetGib === preset.gib;
                return (
                  <button
                    key={preset.label}
                    type="button"
                    onClick={() =>
                      updatePreferences({
                        deviceBudgetGib: preset.gib,
                        budgetUnlimited: preset.unlimited,
                      })
                    }
                    className={`min-h-[34px] px-gutter-sm rounded border font-mono text-mono-sm transition-colors ${
                      active
                        ? 'bg-secondary-container text-primary border-primary font-semibold'
                        : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                    }`}
                  >
                    {preset.label}
                  </button>
                );
              })}
            </div>

            {!preferences.budgetUnlimited && (
              <div className="flex items-center gap-gutter-md">
                <input
                  type="range"
                  min={16}
                  max={2048}
                  step={16}
                  value={Math.min(2048, Math.max(16, preferences.deviceBudgetGib))}
                  onInput={(e) =>
                    updatePreferences({
                      deviceBudgetGib: Number(e.currentTarget.value),
                      budgetUnlimited: false,
                    })
                  }
                  onChange={(e) =>
                    updatePreferences({
                      deviceBudgetGib: Number(e.target.value),
                      budgetUnlimited: false,
                    })
                  }
                  className="flex-1 h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
                <input
                  type="number"
                  min={16}
                  max={16384}
                  step={16}
                  aria-label="Custom storage budget in GiB"
                  value={preferences.deviceBudgetGib}
                  onChange={(e) => {
                    const v = Math.max(16, Math.min(16384, Number(e.target.value) || 128));
                    updatePreferences({ deviceBudgetGib: v, budgetUnlimited: false });
                  }}
                  className="w-24 min-h-[36px] px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-sm text-right"
                />
                <span className="font-mono text-mono-sm text-outline">GiB</span>
              </div>
            )}
          </div>

          {/* Voice & Audio Settings — Kokoro-82M Neural TTS */}
          {foldHead('voice', 'Reading aloud', 'volume_up')}
          <div
            id="voice-audio-settings"
            className={`flex flex-col gap-gutter-md lg:pt-gutter-md lg:border-t border-outline-variant ${fold('voice')}`}
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
                  record_voice_over
                </span>
                <div>
                  <h3 className="font-title text-title-md text-on-surface">
                    Voice &amp; Audio (Kokoro-82M Neural TTS)
                  </h3>
                  <p className="text-body-sm text-on-surface-variant">
                    On-device neural voice synthesis via WebGPU/WASM — caches offline after first load.
                  </p>
                </div>
              </div>
              <span
                className={`font-mono text-mono-sm px-gutter-sm py-0.5 rounded-sm ${
                  kokoroStatus.state === 'ready'
                    ? 'text-primary bg-success-container'
                    : kokoroStatus.state === 'loading'
                    ? 'text-secondary bg-secondary-container'
                    : kokoroStatus.state === 'error'
                    ? 'text-tertiary bg-tertiary-container'
                    : 'text-outline bg-surface-container'
                }`}
              >
                {kokoroStatus.state === 'ready'
                  ? `READY · ${(kokoroStatus.device || 'WASM').toUpperCase()}`
                  : kokoroStatus.state === 'loading'
                  ? `LOADING ${kokoroStatus.progress}%`
                  : kokoroStatus.state === 'error'
                  ? 'LOAD ERROR'
                  : 'CACHES ON FIRST PLAY'}
              </span>
            </div>

            {kokoroStatus.state === 'loading' && (
              <div className="flex flex-col gap-1">
                <div className="flex items-center justify-between font-mono text-[12px] text-primary">
                  <span>{kokoroStatus.detail}</span>
                  <span className="tabular-nums">{kokoroStatus.progress}%</span>
                </div>
                <div className="w-full h-2 rounded-full bg-surface-container-lowest overflow-hidden">
                  <div
                    className="h-full bg-primary transition-all duration-200"
                    style={{ width: `${Math.max(4, kokoroStatus.progress)}%` }}
                  />
                </div>
              </div>
            )}

            {/* Voice selector + Test Voice & Preload buttons */}
            <div className="grid grid-cols-1 sm:grid-cols-12 gap-gutter-sm items-end">
              <label className="sm:col-span-7 flex flex-col gap-gutter-xs">
                <span className="font-label text-label-md text-on-surface">Kokoro-82M Voice</span>
                <select
                  aria-label="Kokoro neural voice"
                  value={selectedKokoroVoice}
                  onChange={(e) =>
                    updatePreferences({ ttsKokoroVoice: e.target.value, ttsEngine: 'kokoro' })
                  }
                  className="w-full min-h-[42px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-sm focus:border-primary focus:outline-none"
                >
                  {KOKORO_VOICES.map((v) => (
                    <option key={v.id} value={v.id}>
                      {v.label} ({v.accent} {v.gender}) — {v.note}
                    </option>
                  ))}
                </select>
              </label>

              <div className="sm:col-span-5 flex items-center gap-gutter-xs">
                <button
                  type="button"
                  disabled={testingVoice}
                  onClick={handleTestVoice}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 min-h-[42px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold disabled:opacity-60"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    {testingVoice ? 'graphic_eq' : 'play_circle'}
                  </span>
                  <span>{testingVoice ? 'Playing…' : 'Test Voice'}</span>
                </button>
                {kokoroStatus.state !== 'ready' && (
                  <button
                    type="button"
                    disabled={kokoroStatus.state === 'loading'}
                    onClick={() => kokoroTts.preload()}
                    title="Download and cache Kokoro-82M weights now for offline use"
                    className="inline-flex items-center justify-center gap-1 min-h-[42px] px-gutter-sm rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-sm disabled:opacity-60 shrink-0"
                  >
                    <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                      download
                    </span>
                    <span>Preload</span>
                  </button>
                )}
              </div>
            </div>

            {voiceTestError && (
              <p className="text-body-sm text-tertiary bg-surface-container-lowest border border-tertiary/40 rounded px-gutter-sm py-1.5">
                {voiceTestError}
              </p>
            )}

            {/* Volume slider */}
            <label className="flex flex-col gap-gutter-xs">
              <div className="flex justify-between items-center">
                <span className="font-label text-label-md text-on-surface">Audio Volume</span>
                <span className="font-mono text-mono-sm text-primary tabular-nums font-semibold">
                  {Math.round(selectedTtsVolume * 100)}%
                </span>
              </div>
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-[18px] text-outline" aria-hidden="true">
                  volume_mute
                </span>
                <input
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={Math.round(selectedTtsVolume * 100)}
                  onChange={(e) => updatePreferences({ ttsVolume: Number(e.target.value) / 100 })}
                  className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
                />
                <span className="material-symbols-outlined text-[18px] text-primary" aria-hidden="true">
                  volume_up
                </span>
              </div>
            </label>

            {/* Reading speed presets */}
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Reading Speed</span>
              <div className="flex flex-wrap items-center gap-gutter-xs">
                {[0.75, 1.0, 1.25, 1.5, 1.75, 2.0].map((spd) => {
                  const active = Math.abs(selectedTtsRate - spd) < 0.01;
                  return (
                    <button
                      key={spd}
                      type="button"
                      onClick={() => updatePreferences({ ttsRate: spd })}
                      className={`min-h-[34px] px-gutter-md rounded border font-mono text-mono-sm transition-colors ${
                        active
                          ? 'bg-secondary-container text-primary border-primary font-semibold'
                          : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      {spd}×
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Playback Behavior Toggles */}
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm">
              <button
                type="button"
                aria-pressed={selectedTtsContinuous}
                onClick={() => updatePreferences({ ttsContinuous: !selectedTtsContinuous })}
                className={`flex flex-col items-start gap-1 p-gutter-sm rounded-md border text-left transition-colors ${
                  selectedTtsContinuous
                    ? 'bg-secondary-container border-primary text-on-surface'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant'
                }`}
              >
                <span className="inline-flex items-center gap-1 font-label text-label-sm font-semibold text-primary">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    playlist_play
                  </span>
                  <span>Continuous Play</span>
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  {selectedTtsContinuous
                    ? 'On — auto-advances across passages & into the next article'
                    : 'Off — stops at the end of the current article'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={preferences.ttsKaraokeGlow}
                onClick={() => updatePreferences({ ttsKaraokeGlow: !preferences.ttsKaraokeGlow })}
                className={`flex flex-col items-start gap-1 p-gutter-sm rounded-md border text-left transition-colors ${
                  preferences.ttsKaraokeGlow
                    ? 'bg-secondary-container border-primary text-on-surface'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant'
                }`}
              >
                <span className="inline-flex items-center gap-1 font-label text-label-sm font-semibold text-primary">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    flare
                  </span>
                  <span>Karaoke Glow</span>
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  {preferences.ttsKaraokeGlow
                    ? 'On — luminous beam highlights each spoken word'
                    : 'Off — subtle active-word underline only'}
                </span>
              </button>

              <button
                type="button"
                aria-pressed={preferences.ttsAutoScroll}
                onClick={() => updatePreferences({ ttsAutoScroll: !preferences.ttsAutoScroll })}
                className={`flex flex-col items-start gap-1 p-gutter-sm rounded-md border text-left transition-colors ${
                  preferences.ttsAutoScroll
                    ? 'bg-secondary-container border-primary text-on-surface'
                    : 'bg-surface-container border-outline-variant text-on-surface-variant'
                }`}
              >
                <span className="inline-flex items-center gap-1 font-label text-label-sm font-semibold text-primary">
                  <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                    vertical_align_center
                  </span>
                  <span>Auto-Scroll</span>
                </span>
                <span className="text-[12px] text-on-surface-variant">
                  {preferences.ttsAutoScroll
                    ? 'On — keeps the spoken passage centered'
                    : 'Off — scroll manually while listening'}
                </span>
              </button>
            </div>
          </div>

        </div>

        {/* Right: Account, Subscription & Billing Center (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-lg">
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-gutter-sm">
                <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">
                  account_circle
                </span>
                <h2 className="font-title text-title-md text-on-surface">
                  Account &amp; Billing
                </h2>
              </div>
              <span
                className={`font-mono text-mono-sm px-gutter-sm py-0.5 rounded-sm font-semibold ${
                  isProActive
                    ? 'text-primary bg-success-container'
                    : 'text-secondary bg-secondary-container'
                }`}
              >
                {isProActive ? 'PRO LITE' : 'FREE PLAN'}
              </span>
            </div>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md font-mono text-mono-sm flex flex-col gap-1.5 tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-outline">Current Plan</span>
                <span className="text-on-surface font-semibold">
                  {isProActive
                    ? entitlement.productId?.includes('annual')
                      ? 'Pro-Prepper Pro Lite (Annual)'
                      : 'Pro-Prepper Pro Lite ($4.99/mo)'
                    : 'Free Offline Library'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-outline">Billing Provider</span>
                <span className="text-on-surface">
                  {entitlement.provider === 'free'
                    ? billingConfig?.webBillingEnabled
                      ? 'RevenueCat (Free)'
                      : 'Free Plan'
                    : entitlement.provider === 'revenuecat_play'
                    ? 'Google Play · RevenueCat'
                    : 'RevenueCat Web Billing'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-outline">Offline Library</span>
                <span className="text-primary">Always readable offline</span>
              </div>
              {isProActive && (
                <>
                  <div className="flex justify-between gap-2 pt-1 border-t border-outline-variant">
                    <span className="text-outline">Offline Grace Lease</span>
                    <span className="text-primary">
                      Valid through{' '}
                      {new Date(entitlement.graceExpiresAtIso).toLocaleDateString(undefined, {
                        month: 'short',
                        day: 'numeric',
                        year: 'numeric',
                      })}
                    </span>
                  </div>
                  {entitlement.offlineLease?.verifiedByServer && (
                    <div className="flex justify-between gap-2">
                      <span className="text-outline">Lease Signature</span>
                      <span className="text-secondary">Ed25519 Verified</span>
                    </div>
                  )}
                </>
              )}
              {isGraceExpired && (
                <div className="flex justify-between gap-2 pt-1 border-t border-outline-variant text-tertiary">
                  <span>Offline Lease</span>
                  <span>Reconnect to refresh</span>
                </div>
              )}
              {!isProActive && (
                <div className="flex justify-between gap-2 pt-1 border-t border-outline-variant">
                  <span className="text-outline">Rich Notes Trial</span>
                  <span className="text-primary">
                    {richTasteTestUsed}/{entitlement.richTasteTestLimit} used on added books
                  </span>
                </div>
              )}
            </div>

            {/* Cross-Device RevenueCat Account ID */}
            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-2">
                <span className="font-label text-label-sm text-outline uppercase">
                  Cross-Device Account ID
                </span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={handleCopyAccountId}
                    className="font-label text-[12px] text-primary hover:underline"
                  >
                    Copy
                  </button>
                  <span className="text-outline">·</span>
                  <button
                    type="button"
                    onClick={() => {
                      setAccountIdError(null);
                      setEditingAccountId((v) => !v);
                    }}
                    className="font-label text-[12px] text-primary hover:underline"
                  >
                    {editingAccountId ? 'Cancel' : 'Link / Switch'}
                  </button>
                </div>
              </div>

              {!editingAccountId ? (
                <p
                  className="font-mono text-[12px] text-on-surface truncate"
                  title={entitlement.appUserId}
                >
                  {entitlement.appUserId}
                </p>
              ) : (
                <form onSubmit={handleSaveAccountId} className="flex flex-col gap-gutter-xs mt-1">
                  <input
                    type="text"
                    value={accountIdDraft}
                    onChange={(e) => setAccountIdDraft(e.target.value)}
                    placeholder="e.g. your email or Android EnZIME ID"
                    className="min-h-[38px] px-gutter-sm rounded bg-surface-container border border-outline-variant font-mono text-[12px] text-on-surface focus:outline-none focus:border-primary"
                  />
                  {accountIdError && (
                    <span className="text-[12px] text-tertiary">{accountIdError}</span>
                  )}
                  <button
                    type="submit"
                    disabled={billingLoading}
                    className="min-h-[36px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-sm font-semibold disabled:opacity-60"
                  >
                    {billingLoading ? 'Syncing Account…' : 'Link & Sync Subscription'}
                  </button>
                </form>
              )}
              <p className="text-[12px] text-on-surface-variant">
                Use the same Account ID across Android and Web to share one Pro-Prepper membership.
              </p>
            </div>

            {!isProActive && (
              <div className="bg-surface-container border border-primary/50 rounded-md p-gutter-md flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-primary uppercase font-semibold">
                  Why Upgrade to Pro-Prepper Pro Lite
                </span>
                <ul className="text-body-sm text-on-surface-variant flex flex-col gap-1">
                  <li>• Shrink huge books like Wikipedia to fit your phone or SD card</li>
                  <li>• Unlimited sketches, voice memos &amp; photos on any book</li>
                  <li>• Curated off-grid power, radio &amp; emergency reference packs</li>
                  <li>• Portable note backups you can move between devices</li>
                </ul>
              </div>
            )}

            <div className="flex flex-col gap-gutter-sm">
              {!isProActive ? (
                <button
                  type="button"
                  onClick={() => openUpgradeModal()}
                  className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    workspace_premium
                  </span>
                  <span>Upgrade to Pro-Prepper Pro Lite</span>
                </button>
              ) : (
                <>
                  {safeManagementUrl ? (
                    <a
                      href={safeManagementUrl}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-primary/50 hover:border-primary font-label text-label-lg font-semibold"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        open_in_new
                      </span>
                      <span>Manage Subscription in Customer Portal</span>
                    </a>
                  ) : (
                    <button
                      type="button"
                      onClick={() => openUpgradeModal()}
                      className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-primary/50 hover:border-primary font-label text-label-lg font-semibold"
                    >
                      <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                        credit_card
                      </span>
                      <span>Manage Billing &amp; Subscription</span>
                    </button>
                  )}

                  <button
                    type="button"
                    disabled={billingLoading}
                    onClick={() => refreshGraceLeaseOnline()}
                    className="min-h-[40px] px-gutter-lg rounded bg-surface-container text-on-surface border border-outline-variant hover:border-primary font-label text-label-md disabled:opacity-60"
                  >
                    {billingLoading ? 'Syncing…' : 'Refresh 30-Day Offline Lease'}
                  </button>

                  {!billingConfig?.webBillingEnabled && (
                    <button
                      type="button"
                      onClick={downgradeToFree}
                      className="min-h-[40px] px-gutter-lg rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-md"
                    >
                      Switch back to Free plan (Preview)
                    </button>
                  )}
                </>
              )}

              <button
                type="button"
                disabled={billingLoading}
                onClick={() => restorePurchases()}
                className="min-h-[40px] px-gutter-lg rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-md disabled:opacity-60"
              >
                {billingLoading ? 'Checking RevenueCat…' : 'Restore Purchases'}
              </button>
            </div>

            {/* Quiet copyright note */}
            <p className="pt-gutter-sm border-t border-outline-variant font-mono text-[11px] text-outline">
              Copyright &copy; 2026 Robin L. M. Cheung, MBA. All rights reserved.
            </p>
          </section>
        </div>
      </div>
    </div>
  );
};

/* S03 · Help, Copyright, Open-Source Attributions & Field Disclaimers */
export const HelpView: React.FC = () => {
  const { navigate } = useEnzime();

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">
          Guide &amp; Legal Notices
        </span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Help &amp; About EnZIME
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          EnZIME is an offline-first knowledge library and personal notebook built for reliable
          access to Wikipedia, medical manuals, and preparedness guides even with zero internet
          connection.
        </p>
      </section>

      {/* Proprietary Copyright Notice */}
      <section className="bg-surface-container-low border border-primary/50 rounded-lg p-gutter-xl flex flex-col gap-gutter-xs">
        <div className="flex items-center gap-gutter-sm">
          <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">
            copyright
          </span>
          <h2 className="font-title text-title-md text-on-surface">
            Copyright &copy; 2026 Robin L. M. Cheung, MBA. All rights reserved.
          </h2>
        </div>
        <p className="text-body-sm text-on-surface-variant max-w-3xl">
          EnZIME, its software, storage planner, user interface, and original EnZIME-authored
          content are Copyright &copy; 2026 Robin L. M. Cheung, MBA. All rights reserved.
          Third-party archives downloaded from public libraries remain subject to their respective
          open content licenses.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-sm">
          <span className="material-symbols-outlined text-primary text-[24px]" aria-hidden="true">
            medical_services
          </span>
          <h2 className="font-title text-title-md text-on-surface">
            Medical &amp; Aviation Disclaimer
          </h2>
          <p className="text-body-sm text-on-surface-variant">
            Offline reference articles are informational study aids only. They do not replace
            licensed clinical judgment, emergency medical dispatch, or certified flight manuals
            (POH/AFM).
          </p>
        </article>

        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-sm">
          <span className="material-symbols-outlined text-secondary text-[24px]" aria-hidden="true">
            library_books
          </span>
          <h2 className="font-title text-title-md text-on-surface">
            Open Content Attributions
          </h2>
          <p className="text-body-sm text-on-surface-variant">
            Public archives available through the Kiwix Library include Wikipedia (CC BY-SA 4.0),
            WikiMed, Ready.gov, Project Gutenberg, Appropedia, and public-domain emergency
            handbooks.
          </p>
        </article>

        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-sm">
          <span className="material-symbols-outlined text-tertiary text-[24px]" aria-hidden="true">
            shield_lock
          </span>
          <h2 className="font-title text-title-md text-on-surface">Offline-First Privacy Policy</h2>
          <p className="text-body-sm text-on-surface-variant">
            Your downloaded books, highlights, sketches, voice memos, photos, and personal notes
            stay saved privately on your own device and work completely offline.
          </p>
        </article>
      </div>

      <div>
        <button
          type="button"
          onClick={() => navigate('X02')}
          className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
        >
          Check Offline Readiness
        </button>
      </div>
    </div>
  );
};
