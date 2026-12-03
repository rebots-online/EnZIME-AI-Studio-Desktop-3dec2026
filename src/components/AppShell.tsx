import React from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { RouteId } from '../types/enzime';

interface AppShellProps {
  children: React.ReactNode;
}

const BREADCRUMBS: Record<RouteId, string[]> = {
  X01: ['EnZIME', 'Start'],
  R01: ['EnZIME', 'Workspace'],
  R05: ['EnZIME', 'Workspace', 'Reader'],
  R06: ['EnZIME', 'Workspace', 'Notes'],
  D01: ['EnZIME', 'ZIM Editor'],
  O01: ['EnZIME', 'Research'],
  S01: ['EnZIME', 'Preferences'],
  S03: ['EnZIME', 'Help & About'],
  R04: ['EnZIME', 'Search'],
  R08: ['EnZIME', 'Bookmarks & History'],
  R03: ['EnZIME', 'Archive Import'],
  R02: ['EnZIME', 'Catalogs'],
  D07: ['EnZIME', 'Storage Locations'],
  D08: ['EnZIME', 'Excerpt ZIM'],
  X02: ['EnZIME', 'Readiness Check'],
};

export const AppShell: React.FC<AppShellProps> = ({ children }) => {
  const {
    route,
    navigate,
    mobileMenuOpen,
    setMobileMenuOpen,
    activeArticleId,
    bookmarkedArticleIds,
    toggleBookmark,
    toastMessage,
  } = useEnzime();

  const crumbs = BREADCRUMBS[route] ?? ['EnZIME'];
  const isBookmarked = bookmarkedArticleIds.includes(activeArticleId);

  const navItemClass = (active: boolean) =>
    active
      ? 'flex items-center gap-gutter-md min-h-[40px] px-gutter-md rounded bg-secondary-container text-on-surface border border-outline-variant transition-colors duration-state-change text-left w-full'
      : 'flex items-center gap-gutter-md min-h-[40px] px-gutter-md rounded text-on-surface-variant hover:bg-surface-container hover:text-on-surface transition-colors duration-state-change text-left w-full';

  const isDynDonActive = route === 'D01' || route === 'D07' || route === 'D08';
  const isLibraryActive = route === 'R01' || route === 'R02' || route === 'R03';

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Persistent Desktop App Navigation */}
      <aside className="hidden lg:flex w-[220px] shrink-0 min-h-screen sticky top-0 h-screen bg-surface-container-low border-r border-outline-variant flex-col justify-between p-gutter-lg z-30">
        <div className="flex flex-col gap-gutter-xl">
          <button
            type="button"
            onClick={() => navigate('X01')}
            className="flex items-center justify-between px-gutter-sm pt-gutter-xs text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
          >
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">
                hub
              </span>
              <span className="font-headline text-headline-sm text-on-surface tracking-tight">EnZIME</span>
            </div>
            <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-gutter-xs rounded-sm">
              Full
            </span>
          </button>

          <nav aria-label="Primary navigation" className="flex flex-col gap-gutter-xs">
            <button
              type="button"
              onClick={() => navigate('X01')}
              className={navItemClass(route === 'X01' || route === 'X02')}
              aria-current={route === 'X01' ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  route === 'X01' ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                home
              </span>
              <span className={`font-label text-label-lg ${route === 'X01' ? 'font-semibold' : ''}`}>Home</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('R01')}
              className={navItemClass(isLibraryActive)}
              aria-current={route === 'R01' ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  isLibraryActive ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                local_library
              </span>
              <span className={`font-label text-label-lg ${isLibraryActive ? 'font-semibold' : ''}`}>Library</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('R05')}
              className={navItemClass(route === 'R05')}
              aria-current={route === 'R05' ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  route === 'R05' ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                menu_book
              </span>
              <span className={`font-label text-label-lg ${route === 'R05' ? 'font-semibold' : ''}`}>Reader</span>
            </button>

            <button
              type="button"
              onClick={() => navigate('R06')}
              className={navItemClass(route === 'R06')}
              aria-current={route === 'R06' ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  route === 'R06' ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                edit_note
              </span>
              <span className={`font-label text-label-lg ${route === 'R06' ? 'font-semibold' : ''}`}>Notes</span>
            </button>

            <div className="my-gutter-sm border-t border-outline-variant" />

            <button
              type="button"
              onClick={() => navigate('D01')}
              className={navItemClass(isDynDonActive)}
              aria-current={isDynDonActive ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  isDynDonActive ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                tune
              </span>
              <span className={`font-label text-label-lg ${isDynDonActive ? 'font-semibold' : ''}`}>
                {route === 'R01' || route === 'D01' ? 'Get ZIMs' : 'DynDon Planner'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('O01')}
              className={navItemClass(route === 'O01')}
              aria-current={route === 'O01' ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  route === 'O01' ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                travel_explore
              </span>
              <span className={`font-label text-label-lg ${route === 'O01' ? 'font-semibold' : ''}`}>Research</span>
            </button>

            <div className="my-gutter-sm border-t border-outline-variant" />

            <button
              type="button"
              onClick={() => navigate('S01')}
              className={navItemClass(route === 'S01')}
              aria-current={route === 'S01' ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  route === 'S01' ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                settings
              </span>
              <span className={`font-label text-label-lg ${route === 'S01' ? 'font-semibold' : ''}`}>
                Preferences
              </span>
            </button>

            <button
              type="button"
              onClick={() => navigate('S03')}
              className={navItemClass(route === 'S03')}
              aria-current={route === 'S03' ? 'page' : undefined}
            >
              <span
                className={`material-symbols-outlined text-[18px] ${
                  route === 'S03' ? 'text-primary material-symbols-filled' : ''
                }`}
                aria-hidden="true"
              >
                help
              </span>
              <span className={`font-label text-label-lg ${route === 'S03' ? 'font-semibold' : ''}`}>
                Help &amp; About
              </span>
            </button>
          </nav>
        </div>

        <button
          type="button"
          onClick={() => navigate('X02')}
          className="flex flex-col gap-gutter-xs px-gutter-sm pt-gutter-lg border-t border-outline-variant text-left hover:opacity-90 transition-opacity"
        >
          <div className="flex items-center gap-gutter-sm">
            <span className="w-2 h-2 rounded-full bg-primary shrink-0" />
            <span className="font-label text-label-md text-on-surface">Offline Ready</span>
          </div>
          <span className="font-mono text-mono-sm text-outline tabular-nums">v5.2.0-offline · Local</span>
        </button>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Desktop Top Context Bar */}
        <header className="hidden lg:flex h-[56px] shrink-0 bg-surface-container-low border-b border-outline-variant px-gutter-xl items-center justify-between gap-gutter-lg sticky top-0 z-20">
          <div className="flex items-center gap-gutter-sm text-body-sm">
            {crumbs.map((crumb, index) => {
              const isLast = index === crumbs.length - 1;
              return (
                <React.Fragment key={crumb + index}>
                  {index > 0 && (
                    <span className="text-outline" aria-hidden="true">
                      /
                    </span>
                  )}
                  <span
                    className={`font-label text-label-md ${isLast ? 'text-on-surface' : 'text-outline'}`}
                  >
                    {crumb}
                  </span>
                </React.Fragment>
              );
            })}
          </div>
          <div className="flex items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('R04')}
              aria-label="Search offline archives"
              className={`inline-flex items-center justify-center w-[40px] h-[40px] rounded border transition-colors duration-state-change ${
                route === 'R04'
                  ? 'bg-secondary-container text-primary border-primary'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                search
              </span>
            </button>
            <button
              type="button"
              onClick={() => navigate('S03')}
              aria-label="Open Help and About"
              className={`inline-flex items-center justify-center w-[40px] h-[40px] rounded border transition-colors duration-state-change ${
                route === 'S03'
                  ? 'bg-secondary-container text-primary border-primary'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant hover:bg-surface-container-high hover:text-on-surface'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                help_outline
              </span>
            </button>
          </div>
        </header>

        {/* Mobile Top App Bar */}
        <header className="lg:hidden sticky top-0 z-20 h-[56px] bg-surface-container-low border-b border-outline-variant px-gutter-lg flex items-center justify-between gap-gutter-md">
          <button
            type="button"
            onClick={() => navigate('X01')}
            className="flex items-center gap-gutter-sm text-left"
          >
            <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
              hub
            </span>
            <span className="font-headline text-title-md text-on-surface">EnZIME</span>
            <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-gutter-xs rounded-sm">
              Full
            </span>
          </button>
          <div className="flex items-center gap-gutter-xs">
            {route === 'R05' ? (
              <button
                type="button"
                onClick={() => toggleBookmark(activeArticleId)}
                aria-label="Bookmark article"
                aria-pressed={isBookmarked}
                className={`inline-flex items-center justify-center w-[40px] h-[40px] rounded border transition-colors ${
                  isBookmarked
                    ? 'bg-secondary-container text-primary border-outline-variant'
                    : 'bg-surface-container text-on-surface-variant border-outline-variant'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[18px] ${
                    isBookmarked ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  bookmark
                </span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => navigate('R04')}
                aria-label="Search archives"
                className="inline-flex items-center justify-center w-[40px] h-[40px] rounded bg-surface-container text-on-surface-variant border border-outline-variant"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  search
                </span>
              </button>
            )}
            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open navigation menu"
              className="inline-flex items-center justify-center w-[40px] h-[40px] rounded bg-surface-container text-on-surface-variant border border-outline-variant"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                menu
              </span>
            </button>
          </div>
        </header>

        {/* Scrollable Content */}
        <main className="flex-1 w-full pb-[88px] lg:pb-section">{children}</main>

        {/* Mobile Bottom App Tabs */}
        <nav
          aria-label="Mobile tabs"
          className="lg:hidden fixed bottom-0 inset-x-0 z-20 h-[64px] bg-surface-container-low border-t border-outline-variant grid grid-cols-4"
        >
          <button
            type="button"
            onClick={() => navigate('X01')}
            className={`flex flex-col items-center justify-center gap-gutter-xs ${
              route === 'X01' ? 'text-primary' : 'text-on-surface-variant'
            }`}
            aria-current={route === 'X01' ? 'page' : undefined}
          >
            <span
              className={`material-symbols-outlined text-[20px] ${
                route === 'X01' ? 'material-symbols-filled' : ''
              }`}
              aria-hidden="true"
            >
              home
            </span>
            <span className="font-label text-label-sm">Home</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('R01')}
            className={`flex flex-col items-center justify-center gap-gutter-xs ${
              isLibraryActive ? 'text-primary' : 'text-on-surface-variant'
            }`}
            aria-current={isLibraryActive ? 'page' : undefined}
          >
            <span
              className={`material-symbols-outlined text-[20px] ${
                isLibraryActive ? 'material-symbols-filled' : ''
              }`}
              aria-hidden="true"
            >
              local_library
            </span>
            <span className="font-label text-label-sm">Library</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('R05')}
            className={`flex flex-col items-center justify-center gap-gutter-xs ${
              route === 'R05' ? 'text-primary' : 'text-on-surface-variant'
            }`}
            aria-current={route === 'R05' ? 'page' : undefined}
          >
            <span
              className={`material-symbols-outlined text-[20px] ${
                route === 'R05' ? 'material-symbols-filled' : ''
              }`}
              aria-hidden="true"
            >
              menu_book
            </span>
            <span className="font-label text-label-sm">Reader</span>
          </button>

          <button
            type="button"
            onClick={() => navigate('D01')}
            className={`flex flex-col items-center justify-center gap-gutter-xs ${
              isDynDonActive ? 'text-primary' : 'text-on-surface-variant'
            }`}
            aria-current={isDynDonActive ? 'page' : undefined}
          >
            <span
              className={`material-symbols-outlined text-[20px] ${
                isDynDonActive ? 'material-symbols-filled' : ''
              }`}
              aria-hidden="true"
            >
              tune
            </span>
            <span className="font-label text-label-sm">DynDon</span>
          </button>
        </nav>
      </div>

      {/* Mobile Navigation Drawer (N00) */}
      {mobileMenuOpen && (
        <div className="lg:hidden fixed inset-0 z-50 flex">
          <div
            className="fixed inset-0 bg-black/70 backdrop-blur-xs"
            onClick={() => setMobileMenuOpen(false)}
            aria-hidden="true"
          />
          <aside className="relative z-10 w-[280px] max-w-[85vw] bg-surface-container-low border-r border-outline-variant min-h-screen p-gutter-lg flex flex-col justify-between overflow-y-auto">
            <div className="flex flex-col gap-gutter-lg">
              <div className="flex items-center justify-between pb-gutter-sm border-b border-outline-variant">
                <div className="flex items-center gap-gutter-sm">
                  <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">
                    hub
                  </span>
                  <span className="font-headline text-headline-sm text-on-surface">EnZIME</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close navigation menu"
                  className="inline-flex items-center justify-center w-[40px] h-[40px] rounded bg-surface-container text-on-surface-variant border border-outline-variant"
                >
                  <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                    close
                  </span>
                </button>
              </div>

              <div className="flex flex-col gap-gutter-xs">
                {(
                  [
                    ['X01', 'Home', 'home'],
                    ['R01', 'Library', 'local_library'],
                    ['R05', 'Reader', 'menu_book'],
                    ['R06', 'Notes & highlights', 'edit_note'],
                    ['R08', 'Bookmarks & history', 'bookmarks'],
                    ['R04', 'Search all archives', 'search'],
                    ['D01', 'DynDon Planner', 'tune'],
                    ['D08', 'Create excerpt ZIM', 'content_cut'],
                    ['D07', 'Storage locations', 'hard_drive'],
                    ['O01', 'Research synthesis', 'travel_explore'],
                    ['R02', 'Offline catalogs', 'cloud_download'],
                    ['S01', 'Preferences', 'settings'],
                    ['S03', 'Help & About', 'help'],
                  ] as Array<[RouteId, string, string]>
                ).map(([id, label, icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    className={navItemClass(route === id)}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {icon}
                    </span>
                    <span className="font-label text-label-lg">{label}</span>
                  </button>
                ))}
              </div>
            </div>

            <div className="pt-gutter-md border-t border-outline-variant">
              <span className="font-mono text-mono-sm text-outline">v5.2.0-offline · Local</span>
            </div>
          </aside>
        </div>
      )}

      {/* Subtle Action Feedback Toast */}
      {toastMessage && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-[76px] lg:bottom-gutter-xl right-gutter-lg z-40 max-w-sm bg-surface-container-high border border-primary rounded-md px-gutter-lg py-gutter-md shadow-lg flex items-center gap-gutter-sm"
        >
          <span className="material-symbols-outlined text-primary text-[18px] shrink-0" aria-hidden="true">
            check_circle
          </span>
          <span className="font-body text-body-sm text-on-surface">{toastMessage}</span>
        </div>
      )}
    </div>
  );
};
