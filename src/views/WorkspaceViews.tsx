import React, { useMemo, useState } from 'react';
import { CATALOG_COLLECTIONS, useEnzime } from '../context/EnzimeContext';

/* R06 · Notes & Highlights */
export const NotesView: React.FC = () => {
  const { notes, navigate, deleteNote, updateNoteContent } = useEnzime();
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
          <span className="font-label text-label-sm text-primary uppercase">Knowledge Workspace</span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Notes &amp; highlights
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Meaning-anchored annotations stay attached to their source passage even when ZIM editions are resized.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('R05')}
          className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold shrink-0"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            menu_book
          </span>
          <span>Open Reader</span>
        </button>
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
            placeholder="Filter anchored notes by passage, article, or text..."
            className="w-full min-h-[44px] pl-[40px] pr-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:outline-none"
          />
        </div>
      </div>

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
          {filtered.map((note) => (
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
                  <div className="flex items-center gap-1">
                    {note.badges.map((b) => (
                      <span
                        key={b}
                        className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-xs py-0.5 rounded-sm"
                      >
                        {b}
                      </span>
                    ))}
                  </div>
                </div>

                <p className="font-mono text-mono-sm text-outline">
                  {note.articleTitle} · {note.zimId}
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
                  <button
                    type="button"
                    onClick={() => navigate('R05', { articleId: note.articleId })}
                    className="min-h-[36px] px-gutter-md rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high font-label text-label-md"
                  >
                    Open passage
                  </button>
                </div>
              </footer>
            </article>
          ))}
        </div>
      )}
    </div>
  );
};

/* R08 · Bookmarks & History */
export const BookmarksView: React.FC = () => {
  const { articles, bookmarkedArticleIds, historyArticleIds, toggleBookmark, navigate } =
    useEnzime();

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
          Saved offline reference entries and recent reading sessions across your local ZIM library.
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
                      {art.zimId} · {art.readProgressPercent}% read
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
                  <span className="block font-mono text-mono-sm text-outline">
                    {art.zimId} · {art.lastReadLabel}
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
  const { articles, archives, navigate } = useEnzime();
  const [query, setQuery] = useState('irrigation');

  const results = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) return articles;
    return articles.filter(
      (a) =>
        a.title.toLowerCase().includes(q) ||
        a.kicker.toLowerCase().includes(q) ||
        a.zimId.toLowerCase().includes(q) ||
        a.blocks.some((b) => b.content.toLowerCase().includes(q))
    );
  }, [articles, query]);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">Full-Text Local Index</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Search all archives
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Instant offline search across {archives.length} mounted ZIM collections.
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
            placeholder="Search medical protocols, aviation instruments, water filtration..."
            className="w-full min-h-[48px] pl-[44px] pr-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:outline-none"
          />
        </div>
        <div className="flex flex-wrap items-center gap-gutter-xs">
          {['irrigation', 'syringe', 'pitot', 'biosand', 'rehydration'].map((term) => (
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

      <div className="flex flex-col gap-gutter-md">
        {results.map((art) => (
          <article
            key={art.id}
            className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col sm:flex-row sm:items-center justify-between gap-gutter-md"
          >
            <div className="flex flex-col gap-gutter-xs min-w-0">
              <span className="font-mono text-mono-sm text-primary">{art.zimId}</span>
              <h2 className="font-title text-title-md text-on-surface">{art.title}</h2>
              <p className="text-body-sm text-on-surface-variant line-clamp-2">
                {art.blocks[0]?.content.replace(/\{\{cite-\d+\}\}/g, '')}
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
            No offline passages matched "{query}". Try searching "irrigation", "pitot", or "biosand".
          </div>
        )}
      </div>
    </div>
  );
};

/* O01 · Multi-ZIM Research Synthesis */
export const ResearchView: React.FC = () => {
  const { archives, articles, navigate } = useEnzime();
  const [selectedZims, setSelectedZims] = useState<string[]>(archives.map((z) => z.id));
  const [question, setQuestion] = useState(
    'Compare water purification and field wound irrigation standards across installed archives.'
  );
  const [submittedPrompt, setSubmittedPrompt] = useState(question);

  const matchingArticles = useMemo(() => {
    const qWords = submittedPrompt
      .toLowerCase()
      .split(/\s+/)
      .filter((w) => w.length > 3);
    return articles.filter(
      (a) =>
        selectedZims.includes(a.zimId) &&
        (qWords.length === 0 ||
          qWords.some(
            (w) =>
              a.title.toLowerCase().includes(w) ||
              a.blocks.some((b) => b.content.toLowerCase().includes(w))
          ))
    );
  }, [articles, selectedZims, submittedPrompt]);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">Cross-Archive Research</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Research synthesis
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Query across multiple mounted ZIM editions simultaneously with direct passage citations.
        </p>
      </section>

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg">
        <div className="flex flex-wrap items-center gap-gutter-sm">
          <span className="font-label text-label-md text-on-surface mr-gutter-sm">Scope ZIMs:</span>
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
        </div>

        <form
          onSubmit={(e) => {
            e.preventDefault();
            setSubmittedPrompt(question);
          }}
          className="flex flex-col sm:flex-row gap-gutter-sm"
        >
          <input
            type="text"
            value={question}
            onChange={(e) => setQuestion(e.target.value)}
            className="flex-1 min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:outline-none"
          />
          <button
            type="submit"
            className="min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold shrink-0"
          >
            Synthesize locally
          </button>
        </form>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        {(matchingArticles.length > 0 ? matchingArticles : articles.slice(0, 2)).map((art) => (
          <article
            key={art.id}
            className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md justify-between"
          >
            <div className="flex flex-col gap-gutter-sm">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-gutter-xs rounded-sm">
                  {art.zimId}
                </span>
                <span className="font-mono text-mono-sm text-outline">
                  {art.synthesis.stations.length} citations
                </span>
              </div>
              <h2 className="font-title text-title-md text-on-surface">{art.title}</h2>
              <p className="text-body-sm text-on-surface-variant">
                {art.synthesis.stations.map((s) => s.aiNoteText).join(' ')}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('R05', { articleId: art.id, scrollToLocalAi: true })}
              className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high font-label text-label-lg text-center"
            >
              Inspect citations in Reader
            </button>
          </article>
        ))}
      </div>
    </div>
  );
};

/* R03 · Import & Check Offline Files */
export const ArchiveImportView: React.FC = () => {
  const { archives, importLocalArchiveFile, navigate, showToast } = useEnzime();
  const [customFilename, setCustomFilename] = useState('field_botany_2026.zim');
  const [customSize, setCustomSize] = useState('1.4');
  const [verifiedMap, setVerifiedMap] = useState<Record<string, boolean>>({});

  const runIntegrityCheck = (id: string) => {
    setVerifiedMap((prev) => ({ ...prev, [id]: true }));
    showToast(`SHA-256 header & cluster table verified for ${id}`);
  };

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">Archive Maintenance</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Add &amp; check offline files
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Import local ZIM packages from disk or verify SHA-256 index integrity for installed editions.
        </p>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        <section className="lg:col-span-5 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Import local .zim file</h2>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Archive filename</span>
            <input
              type="text"
              value={customFilename}
              onChange={(e) => setCustomFilename(e.target.value)}
              className="min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md focus:border-primary focus:outline-none"
            />
          </label>
          <label className="flex flex-col gap-gutter-xs">
            <span className="font-label text-label-md text-on-surface">Estimated size (GiB)</span>
            <input
              type="number"
              step="0.1"
              min="0.2"
              max="20"
              value={customSize}
              onChange={(e) => setCustomSize(e.target.value)}
              className="min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-md focus:border-primary focus:outline-none"
            />
          </label>
          <button
            type="button"
            onClick={() => {
              importLocalArchiveFile(customFilename, parseFloat(customSize) || 1.2);
              navigate('R01');
            }}
            className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold"
          >
            Import &amp; verify ZIM
          </button>
        </section>

        <section className="lg:col-span-7 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
          <h2 className="font-title text-title-md text-on-surface">Installed archive verification</h2>
          <div className="flex flex-col gap-gutter-sm">
            {archives.map((z) => (
              <div
                key={z.id}
                className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-wrap items-center justify-between gap-gutter-md"
              >
                <div className="min-w-0">
                  <span className="block font-label text-label-lg text-on-surface">{z.filename}</span>
                  <span className="block font-mono text-mono-sm text-outline truncate">
                    SHA-256: {z.checksumSha256.slice(0, 20)}...
                  </span>
                </div>
                <button
                  type="button"
                  onClick={() => runIntegrityCheck(z.id)}
                  className={`min-h-[36px] px-gutter-md rounded border font-label text-label-md ${
                    verifiedMap[z.id]
                      ? 'bg-success-container text-primary border-primary'
                      : 'bg-secondary-container text-on-secondary-container border-outline-variant'
                  }`}
                >
                  {verifiedMap[z.id] ? 'Checksum OK' : 'Verify checksum'}
                </button>
              </div>
            ))}
          </div>
        </section>
      </div>
    </div>
  );
};

/* R02 · Browse Offline Catalogs */
export const CatalogsView: React.FC = () => {
  const { archives, installCatalogArchive, navigate } = useEnzime();

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary uppercase">Offline Catalogs</span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Browse wiki collections
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Add pre-indexed ZIM packs directly to your Library or resize them with DynDon before storing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => navigate('R01')}
          className="min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
        >
          Back to Library
        </button>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-lg">
        {CATALOG_COLLECTIONS.map((item) => {
          const installed = archives.some((a) => a.id === item.filename);
          return (
            <article
              key={item.id}
              className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md justify-between"
            >
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-0.5 rounded-sm uppercase">
                    {item.language}
                  </span>
                  <span className="font-mono text-mono-sm text-primary tabular-nums">
                    {item.sizeGib.toFixed(1)} GiB · {item.articleCount.toLocaleString()} articles
                  </span>
                </div>
                <h2 className="font-title text-title-md text-on-surface">{item.title}</h2>
                <p className="font-mono text-mono-sm text-outline">{item.filename}</p>
                <p className="text-body-sm text-on-surface-variant">{item.description}</p>
              </div>
              <button
                type="button"
                disabled={installed}
                onClick={() => installCatalogArchive(item)}
                className={`min-h-[44px] px-gutter-lg rounded font-label text-label-lg font-semibold ${
                  installed
                    ? 'bg-success-container text-primary border border-primary opacity-80 cursor-default'
                    : 'bg-primary-container text-on-primary-container hover:bg-primary'
                }`}
              >
                {installed ? 'Installed in Library' : 'Add to Library'}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
};

/* D07 · Storage Locations */
export const StorageLocationsView: React.FC = () => {
  const { storageLocations, setActiveStorageLocation } = useEnzime();

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-secondary uppercase">DynDon Storage</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Storage locations
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Choose the mounted drive used for offline ZIM editions and DynDon temporary scratch buffers.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        {storageLocations.map((loc) => {
          const free = Math.max(0, loc.totalGib - loc.usedGib);
          const pct = Math.round((loc.usedGib / loc.totalGib) * 100);
          return (
            <article
              key={loc.id}
              className={`bg-surface-container-low border rounded-lg p-gutter-xl flex flex-col gap-gutter-md justify-between ${
                loc.isActive ? 'border-primary' : 'border-outline-variant'
              }`}
            >
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between">
                  <span className="font-mono text-mono-sm text-secondary">{loc.kind}</span>
                  {loc.isActive && (
                    <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-0.5 rounded-sm">
                      ACTIVE
                    </span>
                  )}
                </div>
                <h2 className="font-title text-title-md text-on-surface">{loc.name}</h2>
                <p className="font-mono text-mono-sm text-outline truncate">{loc.mountPath}</p>
                <div className="w-full h-2 rounded-full bg-surface-container-lowest border border-outline-variant overflow-hidden mt-2">
                  <div className="h-full bg-primary-container" style={{ width: `${pct}%` }} />
                </div>
                <p className="font-mono text-mono-sm text-on-surface-variant tabular-nums mt-1">
                  {loc.usedGib.toFixed(1)} / {loc.totalGib.toFixed(1)} GiB · {free.toFixed(1)} GiB free
                </p>
              </div>
              <button
                type="button"
                onClick={() => setActiveStorageLocation(loc.id)}
                className={`min-h-[40px] px-gutter-lg rounded font-label text-label-lg ${
                  loc.isActive
                    ? 'bg-secondary-container text-on-surface border border-outline-variant'
                    : 'bg-primary-container text-on-primary-container font-semibold'
                }`}
              >
                {loc.isActive ? 'Active volume' : 'Set as active volume'}
              </button>
            </article>
          );
        })}
      </div>
    </div>
  );
};

/* D08 · Excerpt & Stitch ZIM Builder */
export const ExcerptBuilderView: React.FC = () => {
  const { archives, dyndonTopics, createExcerptArchive, applyDynDonPlan, navigate } = useEnzime();
  const [title, setTitle] = useState('Field Aviation & Medical Excerpt 2026');
  const [sourceZimId, setSourceZimId] = useState(archives[0]?.id ?? 'en_med_2026-08.zim');
  const [selectedTopicIds, setSelectedTopicIds] = useState<string[]>(
    dyndonTopics.filter((t) => t.checked).map((t) => t.id)
  );

  const estimatedGib = dyndonTopics
    .filter((t) => selectedTopicIds.includes(t.id))
    .reduce((s, t) => s + t.gib, 0);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-secondary uppercase">DynDon Export</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Create excerpt / stitch ZIM
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Package selected topics or stitch multiple installed editions into a single portable .zim archive.
        </p>
      </section>

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg max-w-2xl">
        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">Output edition title</span>
          <input
            type="text"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            className="min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:outline-none"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">Primary source ZIM</span>
          <select
            value={sourceZimId}
            onChange={(e) => setSourceZimId(e.target.value)}
            className="min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:outline-none"
          >
            {archives.map((a) => (
              <option key={a.id} value={a.id}>
                {a.title} ({a.sizeGib.toFixed(1)} GiB)
              </option>
            ))}
          </select>
        </label>

        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-md text-on-surface">Included topics</span>
          <div className="bg-surface-container-lowest border border-outline-variant rounded-md divide-y divide-outline-variant">
            {dyndonTopics.map((t) => {
              const checked = selectedTopicIds.includes(t.id);
              return (
                <label
                  key={t.id}
                  className="flex items-center justify-between px-gutter-md min-h-[44px] cursor-pointer"
                >
                  <span className="flex items-center gap-gutter-sm">
                    <input
                      type="checkbox"
                      checked={checked}
                      onChange={() =>
                        setSelectedTopicIds((prev) =>
                          prev.includes(t.id) ? prev.filter((id) => id !== t.id) : [...prev, t.id]
                        )
                      }
                      className="rounded border-outline text-primary-container bg-surface-container accent-[#34E0D4]"
                    />
                    <span className="text-body-md text-on-surface">{t.name}</span>
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                    {t.gib.toFixed(1)} GiB
                  </span>
                </label>
              );
            })}
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-md pt-gutter-sm border-t border-outline-variant">
          <span className="font-mono text-mono-md text-primary tabular-nums">
            Estimated export: {Math.max(0.5, estimatedGib).toFixed(1)} GiB
          </span>
          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => {
                applyDynDonPlan('stitch', title);
                navigate('R01');
              }}
              className="min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
            >
              Stitch selected ZIMs
            </button>
            <button
              type="button"
              onClick={() => {
                createExcerptArchive(
                  title,
                  sourceZimId,
                  selectedTopicIds,
                  Math.max(0.5, estimatedGib)
                );
                navigate('R01');
              }}
              className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold"
            >
              Build Excerpt ZIM
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

/* X02 · Verify Offline Readiness */
export const ReadinessView: React.FC = () => {
  const { archives, navigate, showToast } = useEnzime();
  const [checkedAt, setCheckedAt] = useState<string>('Verified locally');

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary uppercase">System Verification</span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Offline readiness check
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose">
            Confirm every installed ZIM index, local AI weight shard, and anchored note database operates air-gapped.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            setCheckedAt(`Verified ${new Date().toLocaleTimeString()}`);
            showToast('All offline subsystems passed air-gapped readiness check');
          }}
          className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
        >
          Re-run full check
        </button>
      </section>

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
        <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-md">
          <span className="font-title text-title-md text-on-surface">Subsystem status</span>
          <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-gutter-xs rounded-sm">
            {checkedAt}
          </span>
        </div>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-gutter-md">
          {[
            {
              title: 'ZIM Archive Indexer',
              detail: `${archives.length} archives mounted · Zero missing clusters`,
            },
            {
              title: 'On-Device AI Runtime',
              detail: 'EnZIME-Llama-3.2-3B-Q4_K_M · 4.0 GiB weights locked',
            },
            {
              title: 'Meaning-Anchored Notes DB',
              detail: 'Local persistence active · Reflow-safe semantic anchors',
            },
            {
              title: 'DynDon Scratch Buffer',
              detail: '1.0 GiB headroom reserved for atomic ZIM resizing',
            },
          ].map((item) => (
            <div
              key={item.title}
              className="bg-surface-container border border-outline-variant rounded-md p-gutter-lg flex items-start justify-between gap-gutter-md"
            >
              <div>
                <h2 className="font-label text-label-lg text-on-surface">{item.title}</h2>
                <p className="text-body-sm text-on-surface-variant">{item.detail}</p>
              </div>
              <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
                verified
              </span>
            </div>
          ))}
        </div>
        <div className="pt-gutter-sm">
          <button
            type="button"
            onClick={() => navigate('X01')}
            className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
          >
            Return Home
          </button>
        </div>
      </div>
    </div>
  );
};

/* S01 · Preferences */
export const PreferencesView: React.FC = () => {
  const { preferences, updatePreferences, showToast } = useEnzime();

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">Workspace Settings</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Preferences
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Configure reader typography, DynDon storage ceilings, and on-device AI behavior.
        </p>
      </section>

      <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-lg max-w-2xl">
        <label className="flex flex-col gap-gutter-xs">
          <div className="flex justify-between">
            <span className="font-label text-label-md text-on-surface">Reader base font size</span>
            <span className="font-mono text-mono-md text-primary tabular-nums">
              {preferences.readerFontSizePx}px
            </span>
          </div>
          <input
            type="range"
            min={14}
            max={22}
            value={preferences.readerFontSizePx}
            onChange={(e) => updatePreferences({ readerFontSizePx: Number(e.target.value) })}
            className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
          />
        </label>

        <label className="flex flex-col gap-gutter-xs">
          <div className="flex justify-between">
            <span className="font-label text-label-md text-on-surface">DynDon shared storage budget</span>
            <span className="font-mono text-mono-md text-primary tabular-nums">
              {preferences.deviceBudgetGib.toFixed(1)} GiB
            </span>
          </div>
          <input
            type="range"
            min={10}
            max={30}
            step={0.5}
            value={preferences.deviceBudgetGib}
            onChange={(e) => updatePreferences({ deviceBudgetGib: Number(e.target.value) })}
            className="w-full h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
          />
        </label>

        <label className="flex items-center justify-between gap-gutter-md py-gutter-sm border-t border-outline-variant cursor-pointer">
          <div>
            <span className="block font-label text-label-lg text-on-surface">
              Auto-verify ZIM checksums on mount
            </span>
            <span className="block text-body-sm text-on-surface-variant">
              Validate cluster tables before opening archives in Reader
            </span>
          </div>
          <input
            type="checkbox"
            checked={preferences.autoVerifyChecksums}
            onChange={(e) => updatePreferences({ autoVerifyChecksums: e.target.checked })}
            className="w-5 h-5 rounded border-outline bg-surface-container accent-[#34E0D4]"
          />
        </label>

        <div className="pt-gutter-sm border-t border-outline-variant flex justify-end">
          <button
            type="button"
            onClick={() => showToast('Preferences saved locally')}
            className="min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
          >
            Save preferences
          </button>
        </div>
      </div>
    </div>
  );
};

/* S03 · Help & About */
export const HelpView: React.FC = () => {
  const { navigate } = useEnzime();

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      <section className="flex flex-col gap-gutter-xs">
        <span className="font-label text-label-sm text-primary uppercase">Offline Field Guide</span>
        <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
          Help &amp; About EnZIME
        </h1>
        <p className="text-body-md text-on-surface-variant max-w-prose">
          Air-gapped knowledge reader, meaning-anchored annotation workspace, and DynDon collection planner.
        </p>
      </section>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-gutter-lg">
        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-sm">
          <span className="material-symbols-outlined text-primary text-[24px]" aria-hidden="true">
            menu_book
          </span>
          <h2 className="font-title text-title-md text-on-surface">Reader &amp; Citation Tether</h2>
          <p className="text-body-sm text-on-surface-variant">
            Click any paragraph in the Reader to attach a reflow-safe note. Use the Subway Map to step through cited passages with visual tethers.
          </p>
        </article>

        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-sm">
          <span className="material-symbols-outlined text-secondary text-[24px]" aria-hidden="true">
            tune
          </span>
          <h2 className="font-title text-title-md text-on-surface">DynDon Collection Planner</h2>
          <p className="text-body-sm text-on-surface-variant">
            Scale archives to fit tight device storage while protecting your local AI model weights and personal notes.
          </p>
        </article>

        <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col gap-gutter-sm">
          <span className="material-symbols-outlined text-tertiary text-[24px]" aria-hidden="true">
            merge_type
          </span>
          <h2 className="font-title text-title-md text-on-surface">Multi-ZIM Stitching</h2>
          <p className="text-body-sm text-on-surface-variant">
            Select 2+ ZIM archives in the Library to stitch them into a single unified field edition or topic excerpt.
          </p>
        </article>
      </div>

      <div>
        <button
          type="button"
          onClick={() => navigate('X01')}
          className="min-h-[44px] px-gutter-xl rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
        >
          Back to Home
        </button>
      </div>
    </div>
  );
};
