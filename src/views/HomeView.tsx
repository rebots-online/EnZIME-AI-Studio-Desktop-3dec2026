import React from 'react';
import { useEnzime } from '../context/EnzimeContext';

export const HomeView: React.FC = () => {
  const {
    navigate,
    archives,
    articles,
    notes,
    bookmarkedArticleIds,
    activeArticleId,
    totalZimUsedGib,
    preferences,
    storageLocations,
  } = useEnzime();

  const currentArticle = articles.find((a) => a.id === activeArticleId) ?? articles[0];
  const currentArchive = archives.find((z) => z.id === currentArticle?.zimId) ?? archives[0];
  const activeStorage = storageLocations.find((l) => l.isActive) ?? storageLocations[0];
  const freeGib = Math.max(0, preferences.totalDriveGib - totalZimUsedGib);

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl lg:gap-section">
      {/* Screen Heading */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <div className="flex items-center justify-between gap-gutter-sm lg:justify-start">
            <span className="font-label text-label-sm text-primary uppercase">Start</span>
            <span className="lg:hidden font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-gutter-xs rounded-sm tabular-nums">
              OFFLINE READY
            </span>
          </div>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
            Home
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose text-pretty">
            Resume your last reading session, open an installed ZIM archive, or resize your offline collection.
          </p>
        </div>

        <button
          type="button"
          onClick={() => navigate('D07')}
          className="hidden md:flex items-center gap-gutter-md bg-surface-container-low border border-outline-variant hover:border-primary rounded-md px-gutter-lg py-gutter-md shrink-0 text-left transition-colors duration-state-change"
        >
          <div className="flex flex-col">
            <span className="font-label text-label-sm text-outline uppercase">Device storage</span>
            <span className="font-mono text-mono-md text-on-surface tabular-nums">
              {totalZimUsedGib.toFixed(1)} / {preferences.totalDriveGib.toFixed(1)} GiB used
            </span>
          </div>
          <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-gutter-xs rounded-sm tabular-nums">
            {freeGib.toFixed(1)} GiB free
          </span>
        </button>
      </section>

      {/* Primary 12-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Primary Column (7 cols) */}
        <div className="lg:col-span-7 flex flex-col gap-gutter-xl">
          {/* Reading Desk Card */}
          <article className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md lg:gap-gutter-lg">
            <header className="flex flex-col lg:flex-row lg:items-start lg:justify-between gap-gutter-xs lg:gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <div className="flex items-center justify-between gap-gutter-sm">
                  <span className="font-label text-label-sm text-primary uppercase">Reading desk</span>
                  <span className="lg:hidden font-mono text-mono-sm text-on-secondary-container bg-secondary-container px-gutter-sm py-gutter-xs rounded-sm shrink-0 tabular-nums">
                    {currentArticle?.readProgressPercent ?? 64}% read
                  </span>
                </div>
                <h2 className="font-headline text-headline-sm lg:text-headline-md text-on-surface">
                  {currentArticle?.title ?? 'Field wound irrigation & dressing'}
                </h2>
                <p className="font-mono text-body-sm text-on-surface-variant tabular-nums">
                  {currentArchive?.title ?? 'Wikipedia · Medical & First Aid'} ·{' '}
                  {currentArticle?.lastReadLabel ?? '14m ago'}
                </p>
              </div>
              <span className="hidden lg:inline-block font-mono text-mono-sm text-on-secondary-container bg-secondary-container px-gutter-sm py-gutter-xs rounded-sm shrink-0 tabular-nums">
                {currentArticle?.readProgressPercent ?? 64}% read
              </span>
            </header>

            <p className="hidden lg:block text-body-md text-on-surface-variant text-pretty">
              Your reading position, zoomed diagrams, and anchored passage notes stay saved locally with this edition.
            </p>

            <footer className="flex flex-wrap items-center gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button
                type="button"
                onClick={() =>
                  navigate('R05', {
                    zimId: currentArchive?.id,
                    articleId: currentArticle?.id,
                  })
                }
                className="w-full lg:w-auto inline-flex items-center justify-center gap-gutter-sm min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors duration-state-change"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  menu_book
                </span>
                <span className="font-label text-label-lg font-semibold">Resume reading</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('R01')}
                className="hidden lg:inline-flex items-center justify-center min-h-[44px] px-gutter-lg py-gutter-sm rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high transition-colors duration-state-change"
              >
                <span className="font-label text-label-lg">Open Library</span>
              </button>
            </footer>
          </article>

          {/* Knowledge Workspace */}
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex items-center justify-between gap-gutter-md">
              <div>
                <h2 className="font-title text-title-md text-on-surface">Knowledge workspace</h2>
                <p className="hidden lg:block text-body-sm text-on-surface-variant">
                  Jump directly to saved annotations, bookmarks, or offline search.
                </p>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm lg:gap-gutter-md">
              <button
                type="button"
                onClick={() => navigate('R06')}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-md lg:px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">
                    edit_note
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-label text-label-lg text-on-surface">Notes &amp; highlights</h3>
                    <p className="text-body-sm text-on-surface-variant tabular-nums">
                      {notes.length} anchored {notes.length === 1 ? 'passage' : 'passages'}
                    </p>
                  </div>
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
                onClick={() => navigate('R08')}
                className="hidden sm:flex group items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <span className="material-symbols-outlined text-secondary text-[20px] shrink-0" aria-hidden="true">
                    bookmarks
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-label text-label-lg text-on-surface">Bookmarks &amp; history</h3>
                    <p className="text-body-sm text-on-surface-variant tabular-nums">
                      {bookmarkedArticleIds.length} saved {bookmarkedArticleIds.length === 1 ? 'article' : 'articles'}
                    </p>
                  </div>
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
                onClick={() => navigate('R04')}
                className="hidden sm:flex group items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">
                    search
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-label text-label-lg text-on-surface">Search all archives</h3>
                    <p className="text-body-sm text-on-surface-variant">Full-text local index</p>
                  </div>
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
                onClick={() => navigate('R05', { scrollToLocalAi: true })}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-md lg:px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="flex items-center gap-gutter-md min-w-0">
                  <span className="material-symbols-outlined text-secondary text-[20px] shrink-0" aria-hidden="true">
                    auto_awesome
                  </span>
                  <div className="min-w-0">
                    <h3 className="font-label text-label-lg text-on-surface">Local AI synthesis</h3>
                    <p className="text-body-sm text-on-surface-variant">Cite across installed ZIMs</p>
                  </div>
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

        {/* Secondary Column (5 cols) */}
        <div className="lg:col-span-5 flex flex-col gap-gutter-xl">
          {/* Shape an Offline Edition (DynDon) */}
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md">
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between gap-gutter-sm">
                <span className="hidden lg:inline font-label text-label-sm text-secondary uppercase">DynDon Planner</span>
                <span className="lg:hidden font-title text-title-md text-on-surface">Shape offline edition</span>
                <span className="lg:hidden font-mono text-mono-sm text-outline tabular-nums">
                  {totalZimUsedGib.toFixed(1)} / {preferences.totalDriveGib.toFixed(1)} GiB
                </span>
              </div>
              <h2 className="hidden lg:block font-title text-title-md text-on-surface">Shape an offline edition</h2>
              <p className="hidden lg:block text-body-sm text-on-surface-variant text-pretty">
                Set one storage budget for your whole collection, or select specific domains and topics to keep.
              </p>
            </div>

            <div className="flex flex-col gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('D01')}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-md lg:px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">Resize collection</h3>
                  <p className="text-body-sm text-on-surface-variant">Scale ZIMs to fit device space</p>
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
                onClick={() => navigate('D08')}
                className="group flex items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-md lg:px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">Create excerpt ZIM</h3>
                  <p className="text-body-sm text-on-surface-variant">Export a standalone topic archive</p>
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
                onClick={() => navigate('D07')}
                className="hidden lg:flex group items-center justify-between gap-gutter-md bg-surface-container border border-outline-variant rounded-md px-gutter-lg py-gutter-md hover:bg-surface-container-high transition-colors duration-state-change text-left"
              >
                <div className="min-w-0">
                  <h3 className="font-label text-label-lg text-on-surface">Storage locations</h3>
                  <p className="text-body-sm text-on-surface-variant tabular-nums">
                    {activeStorage?.kind ?? 'Internal SSD'} · {freeGib.toFixed(1)} GiB available
                  </p>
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

          {/* First Steps / Setup */}
          <section className="hidden lg:flex bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex-col gap-gutter-md">
            <h2 className="font-title text-title-md text-on-surface">Device setup &amp; guidance</h2>
            <div className="flex flex-col gap-gutter-sm">
              <button
                type="button"
                onClick={() => navigate('X02')}
                className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm min-h-[44px] rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant transition-colors duration-state-change text-left"
              >
                <span className="font-label text-label-lg text-on-surface">Verify offline readiness</span>
                <span className="material-symbols-outlined text-primary text-[18px]" aria-hidden="true">
                  verified
                </span>
              </button>
              <button
                type="button"
                onClick={() => navigate('S03')}
                className="flex items-center justify-between gap-gutter-md px-gutter-md py-gutter-sm min-h-[44px] rounded bg-surface-container hover:bg-surface-container-high border border-outline-variant transition-colors duration-state-change text-left"
              >
                <span className="font-label text-label-lg text-on-surface">Open offline field guide</span>
                <span className="material-symbols-outlined text-on-surface-variant text-[18px]" aria-hidden="true">
                  chevron_right
                </span>
              </button>
            </div>
          </section>
        </div>
      </div>
    </div>
  );
};
