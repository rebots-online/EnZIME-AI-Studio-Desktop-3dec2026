import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';

export const LibraryView: React.FC = () => {
  const {
    navigate,
    archives,
    librarySelectedZims,
    toggleLibrarySelectZim,
    setDyndonSourceZims,
    deleteArchive,
    totalZimUsedGib,
    preferences,
  } = useEnzime();

  const [filterText, setFilterText] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'en' | 'es'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'size' | 'alpha'>('recent');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const containerRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    const onDocClick = (e: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
        setOpenMenuId(null);
      }
    };
    document.addEventListener('click', onDocClick);
    return () => document.removeEventListener('click', onDocClick);
  }, []);

  const filteredArchives = useMemo(() => {
    const q = filterText.trim().toLowerCase();
    const list = archives.filter((a) => {
      const matchesLang = languageFilter === 'all' || a.language === languageFilter;
      const matchesQuery =
        !q ||
        a.title.toLowerCase().includes(q) ||
        a.filename.toLowerCase().includes(q) ||
        a.description.toLowerCase().includes(q);
      return matchesLang && matchesQuery;
    });

    if (sortBy === 'size') {
      return [...list].sort((a, b) => b.sizeGib - a.sizeGib);
    }
    if (sortBy === 'alpha') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return [...list].sort((a, b) => a.lastOpenedRank - b.lastOpenedRank);
  }, [archives, filterText, languageFilter, sortBy]);

  const selectedTotalGib = useMemo(() => {
    return archives
      .filter((a) => librarySelectedZims.includes(a.id))
      .reduce((sum, a) => sum + a.sizeGib, 0);
  }, [archives, librarySelectedZims]);

  const budgetFillPct = Math.min(100, (totalZimUsedGib / preferences.deviceBudgetGib) * 100);

  const handleStitchSelected = () => {
    if (librarySelectedZims.length > 0) {
      setDyndonSourceZims(librarySelectedZims);
    }
    navigate('D01');
  };

  const handlePruneArchive = (zimId: string) => {
    setDyndonSourceZims([zimId]);
    setOpenMenuId(null);
    navigate('D01', { zimId });
  };

  return (
    <div
      ref={containerRef}
      className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl lg:gap-section"
    >
      {/* Screen Heading */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-primary uppercase">Workspace</span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">Library</h1>
          <p className="text-body-md text-on-surface-variant max-w-prose text-pretty">
            Open an offline collection, resume reading, or add new knowledge to this device.
          </p>
        </div>

        <div className="hidden md:flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => navigate('R03')}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              add
            </span>
            <span className="font-label text-label-lg whitespace-nowrap">Add local archive</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('D01')}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              tune
            </span>
            <span className="font-label text-label-lg font-semibold whitespace-nowrap">Get ZIMs</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Primary Column: Installed Collection (8 cols) */}
        <div className="lg:col-span-8 flex flex-col gap-gutter-lg">
          {/* Filter Bar */}
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-md lg:p-gutter-lg grid grid-cols-1 sm:grid-cols-12 gap-gutter-md items-end">
            <label className="sm:col-span-6 flex flex-col gap-gutter-xs">
              <span className="hidden sm:inline font-label text-label-md text-on-surface">Filter library</span>
              <div className="relative flex items-center">
                <span
                  className="material-symbols-outlined text-outline text-[18px] absolute left-gutter-md pointer-events-none"
                  aria-hidden="true"
                >
                  search
                </span>
                <input
                  type="search"
                  value={filterText}
                  onChange={(e) => setFilterText(e.target.value)}
                  placeholder={`Filter ${archives.length} saved collections...`}
                  className="w-full min-h-[44px] pl-[40px] pr-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md placeholder:text-outline focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                />
              </div>
            </label>

            <label className="hidden sm:flex sm:col-span-3 flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Language</span>
              <select
                value={languageFilter}
                onChange={(e) => setLanguageFilter(e.target.value as 'all' | 'en' | 'es')}
                className="w-full min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                <option value="all">All ({archives.length})</option>
                <option value="en">English</option>
                <option value="es">Spanish</option>
              </select>
            </label>

            <label className="hidden sm:flex sm:col-span-3 flex-col gap-gutter-xs">
              <span className="font-label text-label-md text-on-surface">Sort by</span>
              <select
                value={sortBy}
                onChange={(e) => setSortBy(e.target.value as 'recent' | 'size' | 'alpha')}
                className="w-full min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
              >
                <option value="recent">Recently opened</option>
                <option value="size">Size (largest)</option>
                <option value="alpha">Alphabetical</option>
              </select>
            </label>
          </div>

          {/* Multi-ZIM Stitch Bar */}
          <div className="bg-surface-container-low border border-outline-variant rounded-md px-gutter-lg py-gutter-sm flex flex-wrap items-center justify-between gap-gutter-md">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-primary text-[18px]" aria-hidden="true">
                merge
              </span>
              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                {librarySelectedZims.length === 0
                  ? 'Select 2+ ZIMs to stitch into one archive'
                  : librarySelectedZims.length === 1
                  ? `1 ZIM selected (${selectedTotalGib.toFixed(1)} GiB) · select 1+ more to stitch`
                  : `${librarySelectedZims.length} ZIMs selected (${selectedTotalGib.toFixed(1)} GiB) · ready to stitch`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleStitchSelected}
              className={`inline-flex items-center justify-center gap-gutter-xs min-h-[36px] px-gutter-md rounded transition-colors duration-state-change ${
                librarySelectedZims.length >= 2
                  ? 'bg-primary-container text-on-primary-container hover:bg-primary font-semibold'
                  : 'bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                merge_type
              </span>
              <span className="font-label text-label-md whitespace-nowrap">Stitch selected ZIMs</span>
            </button>
          </div>

          {/* Installed Archives List */}
          {filteredArchives.length === 0 ? (
            <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col items-center text-center gap-gutter-md">
              <span className="material-symbols-outlined text-outline text-[32px]" aria-hidden="true">
                folder_off
              </span>
              <div className="flex flex-col gap-gutter-xs">
                <h2 className="font-title text-title-md text-on-surface">No matching ZIM archives</h2>
                <p className="text-body-sm text-on-surface-variant">
                  Adjust your search query or language filter, or browse downloadable offline collections.
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-gutter-sm">
                <button
                  type="button"
                  onClick={() => {
                    setFilterText('');
                    setLanguageFilter('all');
                  }}
                  className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
                >
                  Reset filters
                </button>
                <button
                  type="button"
                  onClick={() => navigate('R02')}
                  className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
                >
                  Browse catalogs
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {filteredArchives.map((archive, idx) => {
                const isSelected = librarySelectedZims.includes(archive.id);
                const isMenuOpen = openMenuId === archive.id;
                const isPrimaryOpen = idx === 0;
                const badgeColors =
                  archive.statusBadge === '68% SCALED'
                    ? 'text-tertiary bg-tertiary-container'
                    : 'text-primary bg-success-container';

                return (
                  <article
                    key={archive.id}
                    className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md"
                  >
                    <header className="flex items-start gap-gutter-md">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleLibrarySelectZim(archive.id)}
                        aria-label={`Select ${archive.title} to stitch`}
                        className="rounded border-outline text-primary-container bg-surface-container focus:ring-primary mt-1 shrink-0 cursor-pointer w-4 h-4 accent-[#34E0D4]"
                      />
                      <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                        <div className="flex flex-wrap items-center justify-between lg:justify-start gap-gutter-sm">
                          <h2 className="font-title text-title-md text-on-surface order-2 lg:order-1">
                            {archive.title}
                          </h2>
                          <span
                            className={`font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-sm order-1 lg:order-2 ${badgeColors}`}
                          >
                            {archive.statusBadge}
                          </span>
                          <span className="lg:hidden font-mono text-mono-sm text-outline tabular-nums order-1 ml-auto">
                            {archive.sizeGib.toFixed(1)} GiB
                          </span>
                        </div>
                        <p className="font-mono text-body-sm text-on-surface-variant tabular-nums">
                          {archive.filename} · {archive.sizeGib.toFixed(1)} GiB ·{' '}
                          {archive.articleCount.toLocaleString()} articles
                        </p>
                      </div>
                    </header>

                    <p className="text-body-md text-on-surface-variant text-pretty">{archive.description}</p>

                    <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                      <span className="text-body-sm text-outline">{archive.lastOpenedLabel}</span>
                      <div className="flex items-center gap-gutter-sm w-full sm:w-auto justify-end">
                        <div className="relative">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setOpenMenuId(isMenuOpen ? null : archive.id);
                            }}
                            aria-expanded={isMenuOpen}
                            aria-haspopup="menu"
                            className="inline-flex items-center justify-center gap-gutter-xs min-h-[40px] px-gutter-md rounded bg-surface-container text-on-surface-variant hover:text-on-surface border border-outline-variant transition-colors duration-state-change"
                          >
                            <span className="font-label text-label-lg whitespace-nowrap">Manage ZIM</span>
                            <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                              expand_more
                            </span>
                          </button>

                          {isMenuOpen && (
                            <div
                              role="menu"
                              className="absolute right-0 bottom-full mb-gutter-xs w-52 bg-surface-container-high border border-outline-variant rounded-md py-gutter-xs z-30 shadow-xl"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handlePruneArchive(archive.id)}
                                className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm text-body-sm text-on-surface hover:bg-surface-container transition-colors duration-state-change text-left"
                              >
                                <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                                  tune
                                </span>
                                <span>Prune / edit topics</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setConfirmDeleteId(archive.id);
                                }}
                                className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm text-body-sm text-tertiary hover:bg-surface-container transition-colors duration-state-change text-left"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  delete
                                </span>
                                <span>Delete ZIM</span>
                              </button>
                            </div>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => navigate('R05', { zimId: archive.id })}
                          className={`inline-flex items-center justify-center min-h-[40px] px-gutter-lg rounded transition-colors duration-state-change ${
                            isPrimaryOpen
                              ? 'bg-primary-container text-on-primary-container hover:bg-primary font-semibold'
                              : 'bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high'
                          }`}
                        >
                          <span className="font-label text-label-lg whitespace-nowrap">Open in Reader</span>
                        </button>
                      </div>
                    </footer>
                  </article>
                );
              })}
            </div>
          )}
        </div>

        {/* Secondary Column: Dynamic Download Spotlight & Add/Manage (4 cols) */}
        <div className="lg:col-span-4 flex flex-col gap-gutter-xl">
          <section className="bg-surface-container-low border border-primary rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-sm bg-secondary-container border border-outline-variant">
                <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                <span
                  style={{ fontFamily: 'var(--font-brand-badge)' }}
                  className="text-[13px] font-bold tracking-tight text-on-surface leading-tight"
                >
                  Get <span className="text-primary">ZIMs</span>
                </span>
              </div>
              <span className="font-mono text-mono-sm text-primary tabular-nums">
                {totalZimUsedGib.toFixed(1)} / {preferences.deviceBudgetGib.toFixed(1)} GiB
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-md text-on-surface">Scale or download ZIMs</h2>
              <p className="text-body-sm text-on-surface-variant text-pretty">
                Download custom ZIM excerpts by topic or compress saved collections to fit your storage.
              </p>
            </div>
            <div className="w-full h-2 rounded-full bg-surface-container-lowest border border-outline-variant overflow-hidden">
              <div
                className="h-full rounded-full bg-primary-container transition-all duration-state-change"
                style={{ width: `${budgetFillPct.toFixed(1)}%` }}
              />
            </div>
            <button
              type="button"
              onClick={() => navigate('D01')}
              className="w-full inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                tune
              </span>
              <span className="font-label text-label-lg font-semibold">Get ZIMs</span>
            </button>
          </section>

          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-on-surface">Add &amp; manage</h2>
            <div className="flex flex-col gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('R03')}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">Check offline files</h3>
                  <p className="text-body-sm text-on-surface-variant">Confirm saved collections are complete</p>
                </div>
                <span
                  className="material-symbols-outlined text-on-surface-variant group-hover:text-on-surface text-[18px] shrink-0"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('R02')}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">Browse offline wiki collections</h3>
                  <p className="text-body-sm text-on-surface-variant">Medical, repair &amp; engineering packs</p>
                </div>
                <span
                  className="material-symbols-outlined text-on-surface-variant group-hover:text-on-surface text-[18px] shrink-0"
                  aria-hidden="true"
                >
                  chevron_right
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>

      {/* Delete Confirmation Dialog */}
      {confirmDeleteId && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg bg-black/70 backdrop-blur-xs">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl max-w-md w-full flex flex-col gap-gutter-lg">
            <div className="flex flex-col gap-gutter-xs">
              <span className="font-label text-label-sm text-tertiary uppercase">Remove local archive</span>
              <h2 className="font-headline text-headline-sm text-on-surface">Delete {confirmDeleteId}?</h2>
              <p className="text-body-sm text-on-surface-variant">
                This frees local disk storage immediately. Your anchored passage notes remain preserved in your workspace.
              </p>
            </div>
            <div className="flex items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setConfirmDeleteId(null)}
                className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                onClick={() => {
                  deleteArchive(confirmDeleteId);
                  setConfirmDeleteId(null);
                }}
                className="min-h-[40px] px-gutter-lg rounded bg-error-container text-on-error-container font-label text-label-lg font-semibold"
              >
                Delete ZIM
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
