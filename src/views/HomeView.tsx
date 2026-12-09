import React, { useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { useOnlineStatus } from '../hooks/usePWAInstall';
import { useDeviceFreeBytes } from '../hooks/useDeviceFreeBytes';
import { formatBytes } from '../lib/storageDb';

export const HomeView: React.FC = () => {
  const {
    navigate,
    archives,
    articles,
    notes,
    bookmarkedArticleIds,
    activeArticleId,
    activeTheme,
    totalZimBytes,
    preferences,
    isProActive,
    entitlement,
    openUpgradeModal,
    communityPortalEnabled,
    communityPortalUrl,
  } = useEnzime();

  const isOnline = useOnlineStatus();
  const deviceFreeBytes = useDeviceFreeBytes(archives.length);
  const [moreToolsOpen, setMoreToolsOpen] = useState(false);

  const isLifetimeMember =
    entitlement.productId?.toLowerCase().includes('lifetime') ||
    entitlement.productId?.toLowerCase().includes('field_pass');

  const currentArticle = articles.find((a) => a.id === activeArticleId) ?? articles[0];
  const currentArchive = archives.find((z) => z.id === currentArticle?.zimId) ?? archives[0];

  const storageMeta =
    deviceFreeBytes !== null
      ? `${formatBytes(deviceFreeBytes)} free on this device`
      : 'Make books fit the space you have';

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1040px] w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Calm Header & Quick Search Bar */}
      <section className="flex flex-col gap-gutter-md">
        <div className="flex flex-wrap items-end justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface text-balance">
              Your Offline Library
            </h1>
            <div className="flex flex-wrap items-center gap-2 text-body-sm text-on-surface-variant tabular-nums">
              <span>{archives.length} {archives.length === 1 ? 'book' : 'books'} saved</span>
              <span aria-hidden="true">·</span>
              <span>{formatBytes(totalZimBytes)} used</span>
              <span aria-hidden="true">·</span>
              <span>{notes.length} {notes.length === 1 ? 'note' : 'notes'}</span>
              <span aria-hidden="true">·</span>
              <span className={isOnline ? 'text-primary' : 'text-tertiary'}>
                {isOnline ? 'Ready offline' : 'Offline mode'}
              </span>
            </div>
          </div>

          <button
            type="button"
            onClick={() => navigate('R02')}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold transition-colors whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
              cloud_download
            </span>
            <span>Get offline books</span>
          </button>
        </div>

        {/* One-Click Search Trigger */}
        <button
          type="button"
          onClick={() => navigate('R04')}
          className="w-full min-h-[48px] px-gutter-lg rounded-md bg-surface-container-low border border-outline-variant hover:border-primary flex items-center justify-between gap-gutter-md text-left transition-colors"
        >
          <span className="flex items-center gap-gutter-sm text-on-surface-variant">
            <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
              search
            </span>
            <span className="text-body-md">
              Search {articles.length} offline articles and {notes.length} personal notes...
            </span>
          </span>
          <span className="hidden sm:inline font-mono text-mono-sm text-outline">Search</span>
        </button>
      </section>

      {/* Primary Focal Anchor: Continue Reading */}
      <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl flex flex-col md:flex-row md:items-center justify-between gap-gutter-lg">
        <div className="flex items-start gap-gutter-lg min-w-0">
          <div className="hidden sm:flex w-14 h-16 rounded-md bg-surface-container border border-outline-variant items-center justify-center shrink-0">
            <span className="material-symbols-outlined text-primary text-[28px]" aria-hidden="true">
              menu_book
            </span>
          </div>
          <div className="flex flex-col gap-1 min-w-0">
            <span className="font-label text-label-sm text-primary font-semibold">
              Continue Reading
            </span>
            <h2 className="font-headline text-headline-sm lg:text-headline-md text-on-surface truncate">
              {currentArticle?.title ?? 'Open a book to start reading'}
            </h2>
            <div className="flex flex-wrap items-center gap-2 text-body-sm text-on-surface-variant">
              <span>{currentArchive?.title ?? 'Offline Library'}</span>
              {currentArticle?.topic && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{currentArticle.topic}</span>
                </>
              )}
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-gutter-sm shrink-0">
          <button
            type="button"
            onClick={() =>
              navigate('R05', {
                zimId: currentArchive?.id,
                articleId: currentArticle?.id,
              })
            }
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold whitespace-nowrap shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              play_arrow
            </span>
            <span>Open downloaded book</span>
          </button>
        </div>
      </section>

      {/* Clean Visual 4-Tile Navigation Grid */}
      <section aria-label="Main destinations" className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-gutter-md">
        {(
          [
            {
              route: 'R01' as const,
              icon: 'local_library',
              title: 'My Library',
              meta: `${archives.length} saved · ${formatBytes(totalZimBytes)}`,
              tone: 'text-primary',
            },
            {
              route: 'R02' as const,
              icon: 'public',
              title: 'Browse Catalogs',
              meta: 'Wikipedia, Medical, Family & More',
              tone: 'text-secondary',
            },
            {
              route: 'D01' as const,
              icon: 'sd_storage',
              title: 'Fit to storage',
              meta: storageMeta,
              tone: 'text-primary',
            },
            {
              route: 'R06' as const,
              icon: 'edit_note',
              title: 'Notes & Highlights',
              meta: `${notes.length} notes · ${bookmarkedArticleIds.length} bookmarks`,
              tone: 'text-tertiary',
            },
          ] as const
        ).map((tile) => (
          <button
            key={tile.route}
            type="button"
            onClick={() => navigate(tile.route)}
            className="group bg-surface-container-low border border-outline-variant hover:border-primary rounded-lg p-gutter-lg flex flex-col justify-between gap-gutter-lg text-left transition-all"
          >
            <div className="flex items-center justify-between w-full">
              <div className="w-10 h-10 rounded-md bg-surface-container flex items-center justify-center">
                <span className={`material-symbols-outlined text-[22px] ${tile.tone}`} aria-hidden="true">
                  {tile.icon}
                </span>
              </div>
              <span
                className="material-symbols-outlined text-outline group-hover:text-primary text-[18px] transition-colors"
                aria-hidden="true"
              >
                arrow_forward
              </span>
            </div>
            <div className="flex flex-col gap-0.5">
              <h3 className="font-title text-title-md text-on-surface">{tile.title}</h3>
              <p className="text-body-sm text-on-surface-variant tabular-nums">{tile.meta}</p>
            </div>
          </button>
        ))}
      </section>

      {/* Calm Single-Elevation Membership Upsell / Cross-Sell Strip */}
      {!isProActive ? (
        <section className="bg-surface-container-low border border-outline-variant rounded-lg px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-start gap-gutter-md min-w-0">
            <span className="material-symbols-outlined text-primary text-[22px] mt-0.5 shrink-0" aria-hidden="true">
              workspace_premium
            </span>
            <div className="min-w-0">
              <h2 className="font-title text-title-sm text-on-surface">
                Build a field-ready offline vault with Pro-Prepper Pro Lite
              </h2>
              <p className="text-body-sm text-on-surface-variant mt-0.5">
                Resize any book to fit your storage, keep unlimited voice, sketch and photo notes,
                and get the disaster and medical packs. No account needed.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() =>
                openUpgradeModal(
                  'Resize any book to fit your storage, keep unlimited field notes, and get the disaster and medical packs.',
                  { placement: 'home_vault_upsell' }
                )
              }
              className="min-h-[38px] px-gutter-md rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold whitespace-nowrap"
            >
              See plans and prices
            </button>
          </div>
        </section>
      ) : !isLifetimeMember ? (
        <section className="bg-surface-container-low border border-outline-variant rounded-lg px-gutter-lg py-gutter-md flex flex-wrap items-center justify-between gap-gutter-md">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">
              verified_user
            </span>
            <p className="text-body-sm text-on-surface-variant">
              <strong className="text-on-surface">Pro Lite Active</strong> · Upgrade once to the{' '}
              <strong className="text-on-surface">Lifetime Field Pass</strong> for zero renewal
              worry during extended off-grid deployments.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openUpgradeModal(
                'Switch from recurring billing to a one-time Lifetime Field Pass.',
                { placement: 'lifetime_cross_sell', focusTab: 'cross_sell' }
              )
            }
            className="min-h-[36px] px-gutter-md rounded bg-secondary-container text-primary border border-primary/40 hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
          >
            Explore Lifetime Pass
          </button>
        </section>
      ) : null}

      {/* Foldable More Tools Drawer (Keeps Main Menu Calm & Uncluttered) */}
      <section className="border-t border-outline-variant pt-gutter-md flex flex-col gap-gutter-md">
        <button
          type="button"
          onClick={() => setMoreToolsOpen((prev) => !prev)}
          aria-expanded={moreToolsOpen}
          className="flex items-center justify-between gap-gutter-md py-1 text-left group"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="font-title text-title-md text-on-surface group-hover:text-primary transition-colors">
              More tools
            </span>
            <span className="text-body-sm text-outline">
              Themes ({activeTheme.name}), Local Files, Authoring, Storage &amp; Settings
            </span>
          </div>
          <span className="material-symbols-outlined text-on-surface-variant text-[20px]" aria-hidden="true">
            {moreToolsOpen ? 'expand_less' : 'expand_more'}
          </span>
        </button>

        {moreToolsOpen && (
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-gutter-sm">
            {(
              [
                { route: 'T01' as const, icon: 'palette', title: 'Theme Studio', desc: '14+ themes, customize, share & export' },
                { route: 'R03' as const, icon: 'upload_file', title: 'Open Downloaded Book', desc: 'Load an offline book already on your device' },
                { route: 'R08' as const, icon: 'bookmarks', title: 'Bookmarks & History', desc: 'Jump back to saved reading spots' },
                { route: 'D07' as const, icon: 'hard_drive', title: 'Storage Locations', desc: 'Device, mba.robin shared & SD card' },
                { route: 'D08' as const, icon: 'content_cut', title: 'Custom Excerpt & License', desc: 'Create shareable books with license provenance' },
                { route: 'S01' as const, icon: 'settings', title: 'Account & Preferences', desc: 'Typography, storage cap & plan' },
              ] as const
            ).map((item) => (
              <button
                key={item.route}
                type="button"
                onClick={() => navigate(item.route)}
                className="flex items-center gap-gutter-md px-gutter-md py-gutter-md rounded-md bg-surface-container-low border border-outline-variant hover:border-primary text-left transition-colors"
              >
                <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">
                  {item.icon}
                </span>
                <div className="min-w-0">
                  <span className="block font-label text-label-md text-on-surface font-medium truncate">
                    {item.title}
                  </span>
                  <span className="block text-[12px] text-on-surface-variant truncate">
                    {item.desc}
                  </span>
                </div>
              </button>
            ))}

            {/* Pro Authoring & Universal Ingestion Paywall Entry */}
            <button
              type="button"
              onClick={() =>
                openUpgradeModal(
                  'ZIM WYSIWYG Editor & Web/PDF-to-ZIM Ingestion Studio: author, edit, or ingest websites, PDFs, and documents into standalone or existing ZIM books with automatic license compliance.',
                  { placement: 'zim_author_studio' }
                )
              }
              className="flex items-center gap-gutter-md px-gutter-md py-gutter-md rounded-md bg-surface-container-low border border-outline-variant hover:border-primary text-left transition-colors"
            >
              <span className="material-symbols-outlined text-secondary text-[20px] shrink-0" aria-hidden="true">
                draw
              </span>
              <div className="min-w-0">
                <span className="block font-label text-label-md text-on-surface font-medium truncate">
                  ZIM Editor &amp; Web/PDF Studio · Pro
                </span>
                <span className="block text-[12px] text-on-surface-variant truncate">
                  WYSIWYG editing &amp; ingest web/PDF/docs into ZIM
                </span>
              </div>
            </button>

            {/* Creator Distribution & Monetization integrated into EnZIME Library */}
            <button
              type="button"
              onClick={() =>
                openUpgradeModal(
                  'Publish cleanly-licensed de novo ZIM field guides directly into EnZIME Library and earn creator revenue share via RevenueCat.',
                  { placement: 'zim_author_studio' }
                )
              }
              className="flex items-center gap-gutter-md px-gutter-md py-gutter-md rounded-md bg-surface-container-low border border-outline-variant hover:border-primary text-left transition-colors"
            >
              <span className="material-symbols-outlined text-tertiary text-[20px] shrink-0" aria-hidden="true">
                storefront
              </span>
              <div className="min-w-0">
                <span className="block font-label text-label-md text-on-surface font-medium truncate">
                  Publish &amp; Monetize in EnZIME Library
                </span>
                <span className="block text-[12px] text-on-surface-variant truncate">
                  Distribute de novo guides directly inside EnZIME content
                </span>
              </div>
            </button>

            {/* Hidden Self-Hosted User / Prepper Community Portal Link (visible only when VITE_ENABLE_COMMUNITY_PORTAL=true) */}
            {communityPortalEnabled && (
              <a
                href={communityPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="flex items-center gap-gutter-md px-gutter-md py-gutter-md rounded-md bg-surface-container-low border border-outline-variant hover:border-primary text-left transition-colors"
              >
                <span className="material-symbols-outlined text-primary text-[20px] shrink-0" aria-hidden="true">
                  forum
                </span>
                <div className="min-w-0">
                  <span className="block font-label text-label-md text-on-surface font-medium truncate">
                    User &amp; Prepper Community
                  </span>
                  <span className="block text-[12px] text-on-surface-variant truncate">
                    Self-hosted preparedness forum &amp; field packs
                  </span>
                </div>
              </a>
            )}
          </div>
        )}
      </section>
    </div>
  );
};
