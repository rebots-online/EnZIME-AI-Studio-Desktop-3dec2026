import React, { useEffect, useMemo, useRef, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { formatBytes } from '../lib/storageDb';

export const LibraryView: React.FC = () => {
  const {
    navigate,
    archives,
    articles,
    librarySelectedZims,
    toggleLibrarySelectZim,
    setDyndonSourceZims,
    deleteArchive,
    verifyArchiveIntegrity,
    totalZimBytes,
    preferences,
    showToast,
    isProActive,
    entitlement,
    openUpgradeModal,
  } = useEnzime();
  const isLifetimeMember =
    entitlement.productId?.toLowerCase().includes('lifetime') ||
    entitlement.productId?.toLowerCase().includes('field_pass');

  const [filterText, setFilterText] = useState('');
  const [languageFilter, setLanguageFilter] = useState<'all' | 'en' | 'es'>('all');
  const [sortBy, setSortBy] = useState<'recent' | 'size' | 'alpha'>('recent');
  const [openMenuId, setOpenMenuId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [verifyingId, setVerifyingId] = useState<string | null>(null);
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
        a.description.toLowerCase().includes(q) ||
        (a.domains ?? []).some((d) => d.toLowerCase().includes(q));
      return matchesLang && matchesQuery;
    });

    if (sortBy === 'size') {
      return [...list].sort((a, b) => b.sizeBytes - a.sizeBytes);
    }
    if (sortBy === 'alpha') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return [...list].sort((a, b) => a.lastOpenedRank - b.lastOpenedRank);
  }, [archives, filterText, languageFilter, sortBy]);

  const selectedTotalBytes = useMemo(() => {
    return archives
      .filter((a) => librarySelectedZims.includes(a.id))
      .reduce((sum, a) => sum + a.sizeBytes, 0);
  }, [archives, librarySelectedZims]);

  const budgetBytes = preferences.deviceBudgetGib * 1024 * 1024 * 1024;
  const budgetFillPct = Math.min(100, Math.max(2, (totalZimBytes / Math.max(1, budgetBytes)) * 100));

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

  const handleVerifyArchive = async (zimId: string) => {
    setOpenMenuId(null);
    setVerifyingId(zimId);
    const res = await verifyArchiveIntegrity(zimId);
    setVerifyingId(null);
    showToast(res.ok ? `Verified: ${res.detail}` : `Verification failed: ${res.detail}`);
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
            Read your saved offline books, open books already downloaded to your device, or browse
            Kiwix and EnZIME catalogs.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() => navigate('R03')}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              upload_file
            </span>
            <span className="font-label text-label-lg whitespace-nowrap">Open Downloaded Book</span>
          </button>
          <button
            type="button"
            onClick={() => navigate('R02')}
            className="inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              cloud_download
            </span>
            <span className="font-label text-label-lg font-semibold whitespace-nowrap">Browse Library</span>
          </button>
        </div>
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Primary Column: Installed Collection (8 cols) */}
        <div className="lg:col-span-8 min-w-0 flex flex-col gap-gutter-lg">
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
                  placeholder={`Filter ${archives.length} mounted ZIM archive(s)...`}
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
                  ? 'Select 1+ ZIMs to resize, filter by domain/topic, or stitch'
                  : `${librarySelectedZims.length} selected (${formatBytes(selectedTotalBytes)}) · ready for DynDon`}
              </span>
            </div>
            <button
              type="button"
              onClick={handleStitchSelected}
              className={`inline-flex items-center justify-center gap-gutter-xs min-h-[36px] px-gutter-md rounded transition-colors duration-state-change ${
                librarySelectedZims.length >= 1
                  ? 'bg-primary-container text-on-primary-container hover:bg-primary font-semibold'
                  : 'bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high'
              }`}
            >
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                tune
              </span>
              <span className="font-label text-label-md whitespace-nowrap">Open in DynDon</span>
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
                  Import a local .zim file or download a verified archive from Kiwix or EnZIME Library.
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
                  Browse Library
                </button>
              </div>
            </div>
          ) : (
            <div className="flex flex-col gap-gutter-md">
              {filteredArchives.map((archive, idx) => {
                const isSelected = librarySelectedZims.includes(archive.id);
                const isMenuOpen = openMenuId === archive.id;
                const isPrimaryOpen = idx === 0;
                const readableCount = articles.filter((a) => a.zimId === archive.id).length;
                const badgeColors =
                  archive.statusBadge === 'DYNDON SCALED' || archive.statusBadge === '68% SCALED'
                    ? 'text-tertiary bg-tertiary-container'
                    : 'text-primary bg-success-container';

                return (
                  <article
                    key={archive.id}
                    className="min-w-0 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md"
                  >
                    <header className="flex items-start gap-gutter-md min-w-0">
                      <input
                        type="checkbox"
                        checked={isSelected}
                        onChange={() => toggleLibrarySelectZim(archive.id)}
                        aria-label={`Select ${archive.title} for DynDon`}
                        className="rounded border-outline text-primary-container bg-surface-container focus:ring-primary mt-1 shrink-0 cursor-pointer w-4 h-4 accent-[#34E0D4]"
                      />
                      <div className="flex flex-col gap-gutter-xs min-w-0 flex-1">
                        <div className="flex flex-wrap items-center gap-gutter-sm">
                          <h2 className="font-title text-title-md text-on-surface break-words">
                            {archive.title}
                          </h2>
                          <span className={`font-mono text-mono-sm px-gutter-sm py-0.5 rounded-sm ${badgeColors}`}>
                            {archive.statusBadge}
                          </span>
                          {archive.sourceCatalog && (
                            <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-0.5 rounded-sm uppercase">
                              {archive.sourceCatalog}
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 font-mono text-mono-sm tabular-nums">
                          <span className="text-primary font-semibold whitespace-nowrap">
                            {formatBytes(archive.sizeBytes)}
                          </span>
                          <span className="text-outline" aria-hidden="true">·</span>
                          <span className="text-on-surface-variant whitespace-nowrap">
                            {readableCount.toLocaleString()} readable{' '}
                            {readableCount === 1 ? 'article' : 'articles'}
                          </span>
                          {archive.license && (
                            <>
                              <span className="text-outline" aria-hidden="true">·</span>
                              <span className="text-outline whitespace-nowrap" title={archive.attribution || archive.license}>
                                {archive.license}
                              </span>
                            </>
                          )}
                        </div>
                      </div>
                    </header>

                    <p className="text-body-md text-on-surface-variant text-pretty">{archive.description}</p>

                    {archive.domains && archive.domains.length > 0 && (
                      <div className="flex flex-wrap items-center gap-gutter-xs font-mono text-mono-sm text-outline">
                        <span>Domains:</span>
                        {archive.domains.map((dom) => (
                          <span
                            key={dom}
                            className="px-gutter-sm py-0.5 rounded-sm bg-surface-container border border-outline-variant text-on-surface-variant"
                          >
                            {dom}
                          </span>
                        ))}
                      </div>
                    )}

                    <footer className="flex flex-wrap items-center justify-between gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
                      <span className="text-body-sm text-outline">
                        {verifyingId === archive.id
                          ? 'Verifying SHA-256 against IndexedDB blob...'
                          : archive.lastOpenedLabel}
                      </span>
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
                              className="absolute right-0 bottom-full mb-gutter-xs w-56 bg-surface-container-high border border-outline-variant rounded-md py-gutter-xs z-30 shadow-xl"
                            >
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handlePruneArchive(archive.id)}
                                className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm text-body-sm text-on-surface hover:bg-surface-container transition-colors text-left"
                              >
                                <span className="material-symbols-outlined text-[16px] text-primary" aria-hidden="true">
                                  tune
                                </span>
                                <span>Resize / prune topics (DynDon)</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => handleVerifyArchive(archive.id)}
                                className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm text-body-sm text-on-surface hover:bg-surface-container transition-colors text-left"
                              >
                                <span className="material-symbols-outlined text-[16px] text-secondary" aria-hidden="true">
                                  verified_user
                                </span>
                                <span>Verify SHA-256 integrity</span>
                              </button>
                              <button
                                type="button"
                                role="menuitem"
                                onClick={() => {
                                  setOpenMenuId(null);
                                  setConfirmDeleteId(archive.id);
                                }}
                                className="w-full flex items-center gap-gutter-sm px-gutter-md py-gutter-sm text-body-sm text-tertiary hover:bg-surface-container transition-colors text-left"
                              >
                                <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                                  delete
                                </span>
                                <span>Delete ZIM blob</span>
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

        {/* Secondary Column (4 cols) */}
        <div className="lg:col-span-4 min-w-0 flex flex-col gap-gutter-xl">
          <section className="bg-surface-container-low border border-primary rounded-lg p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-sm">
              <div className="inline-flex items-center gap-gutter-xs px-gutter-sm py-0.5 rounded-sm bg-secondary-container border border-outline-variant">
                <span className="w-1.5 h-1.5 rounded-full bg-primary shrink-0" aria-hidden="true" />
                <span className="font-headline text-[13px] font-bold tracking-tight text-on-surface">
                  DynDon <span className="text-primary">Planner</span>
                </span>
              </div>
              <span className="font-mono text-mono-sm text-primary tabular-nums">
                {formatBytes(totalZimBytes)}
              </span>
            </div>
            <div className="flex flex-col gap-gutter-xs">
              <h2 className="font-title text-title-md text-on-surface">Resize or scope domains</h2>
              <p className="text-body-sm text-on-surface-variant text-pretty">
                Keep one domain or a subset of topics, repack a real .zim binary, and inspect exact
                recovered bytes.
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
              <span className="font-label text-label-lg font-semibold">Open DynDon Planner</span>
            </button>
          </section>

          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-on-surface">Add &amp; verify</h2>
            <div className="flex flex-col gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('R02')}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">Get Offline Books</h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Kiwix Library (Wikipedia &amp; more) + EnZIME Library
                  </p>
                </div>
                <span className="material-symbols-outlined text-on-surface-variant group-hover:text-on-surface text-[18px] shrink-0" aria-hidden="true">
                  chevron_right
                </span>
              </button>

              <button
                type="button"
                onClick={() => navigate('R03')}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">Open downloaded book</h3>
                  <p className="text-body-sm text-on-surface-variant">
                    Load an offline book already saved on this device
                  </p>
                </div>
                <span className="material-symbols-outlined text-on-surface-variant group-hover:text-on-surface text-[18px] shrink-0" aria-hidden="true">
                  chevron_right
                </span>
              </button>

              <button
                type="button"
                onClick={() =>
                  openUpgradeModal(
                    'ZIM WYSIWYG Editor & Web/PDF-to-ZIM Studio: edit books visually or ingest websites, PDFs, and documents into new or existing ZIM archives with automatic license remarking.',
                    { placement: 'zim_author_studio' }
                  )
                }
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:border-primary transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">
                    Edit or Ingest Web / PDF to ZIM · Pro
                  </h3>
                  <p className="text-body-sm text-on-surface-variant">
                    WYSIWYG rich editor &amp; convert websites, PDFs, or docs into ZIM
                  </p>
                </div>
                <span className="material-symbols-outlined text-primary text-[18px] shrink-0" aria-hidden="true">
                  draw
                </span>
              </button>
            </div>
          </section>

          {/* Contextual Pro Lite / Lifetime Cross-Sell Card */}
          {!isProActive ? (
            <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <span className="font-mono text-[11px] uppercase text-secondary font-semibold">
                Pro-Prepper Pro Lite
              </span>
              <h2 className="font-title text-title-md text-on-surface">
                Stitch &amp; shrink multi-book vaults
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                Combine multiple ZIM books into a single emergency reference, trim topics to fit
                your drive, and unlock curated disaster packs.
              </p>
              <button
                type="button"
                onClick={() =>
                  openUpgradeModal(
                    'Unlock multi-book stitching, on-device DynDon storage fitting, and curated Pro-Prepper packs.',
                    { placement: 'library_stitch_upsell' }
                  )
                }
                className="min-h-[40px] px-gutter-md rounded bg-secondary-container text-primary border border-primary/40 hover:border-primary font-label text-label-md font-semibold"
              >
                Compare Pro Lite Plans
              </button>
            </section>
          ) : !isLifetimeMember ? (
            <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg flex flex-col gap-gutter-sm">
              <span className="font-mono text-[11px] uppercase text-primary font-semibold">
                Cross-Sell · One-Time Pass
              </span>
              <h2 className="font-title text-title-md text-on-surface">
                Lock in Lifetime Field Pass
              </h2>
              <p className="text-body-sm text-on-surface-variant">
                Own Pro Lite permanently with a single payment — ideal for air-gapped tablets and
                long-term emergency preparedness kits.
              </p>
              <button
                type="button"
                onClick={() =>
                  openUpgradeModal(
                    'Upgrade once to the Lifetime Field Pass with zero recurring subscriptions.',
                    { placement: 'lifetime_cross_sell', focusTab: 'cross_sell' }
                  )
                }
                className="min-h-[40px] px-gutter-md rounded bg-secondary-container text-primary border border-primary/40 hover:border-primary font-label text-label-md font-semibold"
              >
                View Lifetime Field Pass
              </button>
            </section>
          ) : null}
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
                This deletes the binary .zim blob from IndexedDB immediately. Your anchored passage
                notes remain preserved in your workspace.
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
                onClick={async () => {
                  const target = confirmDeleteId;
                  setConfirmDeleteId(null);
                  await deleteArchive(target);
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
