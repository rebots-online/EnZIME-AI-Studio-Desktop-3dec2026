import React, { useEffect, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { RouteId } from '../types/enzime';
import { ThemeQuickPicker } from './ThemeQuickPicker';
import { UpgradeModal } from './UpgradeModal';

interface AppShellProps {
  children: React.ReactNode;
}

interface BreadcrumbItem {
  label: string;
  route?: RouteId;
}

const BREADCRUMBS: Record<RouteId, BreadcrumbItem[]> = {
  X01: [{ label: 'EnZIME', route: 'X01' }, { label: 'Home' }],
  R01: [{ label: 'EnZIME', route: 'X01' }, { label: 'Library' }],
  R05: [
    { label: 'EnZIME', route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Reader' },
  ],
  R06: [
    { label: 'EnZIME', route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Notes' },
  ],
  K01: [{ label: 'EnZIME', route: 'X01' }, { label: 'Get Books' }],
  D01: [{ label: 'EnZIME', route: 'X01' }, { label: 'DynDon Planner' }],
  O01: [{ label: 'EnZIME', route: 'X01' }, { label: 'Research' }],
  T01: [{ label: 'EnZIME', route: 'X01' }, { label: 'Theme Studio' }],
  S01: [{ label: 'EnZIME', route: 'X01' }, { label: 'Account & Preferences' }],
  S03: [{ label: 'EnZIME', route: 'X01' }, { label: 'Help & About' }],
  R04: [{ label: 'EnZIME', route: 'X01' }, { label: 'Search' }],
  R08: [
    { label: 'EnZIME', route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Bookmarks & History' },
  ],
  R03: [
    { label: 'EnZIME', route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Open Local Book' },
  ],
  R02: [{ label: 'EnZIME', route: 'X01' }, { label: 'Get Books' }],
  D07: [
    { label: 'EnZIME', route: 'X01' },
    { label: 'DynDon Planner', route: 'D01' },
    { label: 'Storage Locations' },
  ],
  D08: [
    { label: 'EnZIME', route: 'X01' },
    { label: 'DynDon Planner', route: 'D01' },
    { label: 'Create Custom Excerpt' },
  ],
  X02: [{ label: 'EnZIME', route: 'X01' }, { label: 'Offline Check' }],
};

const SIDEBAR_COLLAPSED_KEY = 'enzime_sidebar_folded_v1';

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
    isProActive,
    chatbotEnabled,
    communityPortalEnabled,
    communityPortalUrl,
    openUpgradeModal,
    archives,
  } = useEnzime();

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  const [swControlling, setSwControlling] = useState<boolean>(() =>
    typeof navigator !== 'undefined' && 'serviceWorker' in navigator
      ? Boolean(navigator.serviceWorker.controller)
      : false
  );

  useEffect(() => {
    if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) return;
    const syncSw = () => setSwControlling(Boolean(navigator.serviceWorker.controller));
    syncSw();
    navigator.serviceWorker.addEventListener('controllerchange', syncSw);
    return () => {
      navigator.serviceWorker.removeEventListener('controllerchange', syncSw);
    };
  }, []);
  const [sidebarFolded, setSidebarFolded] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem(SIDEBAR_COLLAPSED_KEY) === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(SIDEBAR_COLLAPSED_KEY, String(sidebarFolded));
    } catch {
      // ignore storage errors
    }
  }, [sidebarFolded]);

  const crumbs = BREADCRUMBS[route] ?? [{ label: 'EnZIME', route: 'X01' as RouteId }];
  const isBookmarked = bookmarkedArticleIds.includes(activeArticleId);

  const navItemClass = (active: boolean, folded: boolean) =>
    `flex items-center ${
      folded ? 'justify-center px-0' : 'gap-gutter-md px-gutter-md'
    } min-h-[40px] rounded transition-colors duration-state-change text-left w-full ${
      active
        ? 'bg-secondary-container text-on-surface border border-outline-variant font-semibold'
        : 'text-on-surface-variant hover:bg-surface-container hover:text-on-surface border border-transparent'
    }`;

  const isDynDonActive = route === 'D01' || route === 'D07' || route === 'D08';
  const isLibraryActive = route === 'R01' || route === 'R03' || route === 'R08';
  const isBrowseActive = route === 'R02' || route === 'K01';

  const handleInstallClick = async () => {
    if (isIOS) {
      setIosGuideOpen(true);
      return;
    }
    await install();
  };

  const primaryNav: Array<{ id: RouteId; label: string; icon: string; active: boolean }> = [
    { id: 'X01', label: 'Home', icon: 'home', active: route === 'X01' || route === 'X02' },
    { id: 'R01', label: 'Library', icon: 'local_library', active: isLibraryActive },
    { id: 'R05', label: 'Reader', icon: 'menu_book', active: route === 'R05' },
    { id: 'R06', label: 'Notes', icon: 'edit_note', active: route === 'R06' },
  ];

  const toolsNav: Array<{ id: RouteId; label: string; icon: string; active: boolean }> = [
    { id: 'R02', label: 'Get Books', icon: 'cloud_download', active: isBrowseActive },
    { id: 'D01', label: 'DynDon', icon: 'tune', active: isDynDonActive },
    { id: 'T01', label: 'Themes', icon: 'palette', active: route === 'T01' },
    ...(chatbotEnabled
      ? [{ id: 'O01' as RouteId, label: 'Research', icon: 'travel_explore', active: route === 'O01' }]
      : []),
  ];

  const systemNav: Array<{ id: RouteId; label: string; icon: string; active: boolean }> = [
    { id: 'S01', label: 'Preferences', icon: 'settings', active: route === 'S01' },
    { id: 'S03', label: 'Help & About', icon: 'help', active: route === 'S03' },
  ];

  return (
    <div className="min-h-screen flex flex-col lg:flex-row bg-surface text-on-surface">
      {/* Fold-In Collapsible Desktop Sidebar */}
      <aside
        className={`hidden lg:flex shrink-0 min-h-screen sticky top-0 h-screen bg-surface-container-low border-r border-outline-variant flex-col justify-between z-30 transition-[width] duration-200 ease-out ${
          sidebarFolded ? 'w-[70px] p-3' : 'w-[224px] p-gutter-lg'
        }`}
      >
        <div className="flex flex-col gap-gutter-lg">
          {/* Brand + Fold-in Toggle */}
          <div
            className={`flex items-center ${
              sidebarFolded ? 'flex-col gap-2' : 'justify-between px-1'
            }`}
          >
            <button
              type="button"
              onClick={() => navigate('X01')}
              title="EnZIME Home"
              className="flex items-center gap-gutter-sm text-left focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary rounded"
            >
              <span className="material-symbols-outlined text-primary text-[22px]" aria-hidden="true">
                hub
              </span>
              {!sidebarFolded && (
                <span className="font-headline text-headline-sm text-on-surface tracking-tight whitespace-nowrap">
                  EnZIME
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSidebarFolded((prev) => !prev)}
              aria-label={sidebarFolded ? 'Expand navigation menu' : 'Fold navigation menu'}
              title={sidebarFolded ? 'Expand sidebar' : 'Fold sidebar'}
              className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-primary hover:border-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {sidebarFolded ? 'dock_to_left' : 'left_panel_close'}
              </span>
            </button>
          </div>

          <nav aria-label="Primary navigation" className="flex flex-col gap-1">
            {primaryNav.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => navigate(item.id)}
                className={navItemClass(item.active, sidebarFolded)}
                aria-current={item.active ? 'page' : undefined}
              >
                <span
                  className={`material-symbols-outlined text-[19px] shrink-0 ${
                    item.active ? 'text-primary material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                {!sidebarFolded && (
                  <span className="font-label text-label-lg truncate">{item.label}</span>
                )}
              </button>
            ))}

            <div className="my-2 border-t border-outline-variant" />

            {toolsNav.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => navigate(item.id)}
                className={navItemClass(item.active, sidebarFolded)}
                aria-current={item.active ? 'page' : undefined}
              >
                <span
                  className={`material-symbols-outlined text-[19px] shrink-0 ${
                    item.active ? 'text-primary material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                {!sidebarFolded && (
                  <span className="font-label text-label-lg truncate">{item.label}</span>
                )}
              </button>
            ))}

            <div className="my-2 border-t border-outline-variant" />

            {systemNav.map((item) => (
              <button
                key={item.id}
                type="button"
                title={item.label}
                onClick={() => navigate(item.id)}
                className={navItemClass(item.active, sidebarFolded)}
                aria-current={item.active ? 'page' : undefined}
              >
                <span
                  className={`material-symbols-outlined text-[19px] shrink-0 ${
                    item.active ? 'text-primary material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {item.icon}
                </span>
                {!sidebarFolded && (
                  <span className="font-label text-label-lg truncate">{item.label}</span>
                )}
              </button>
            ))}

            {/* Self-hosted User / Prepper Community Portal — roughed in, hidden until VITE_ENABLE_COMMUNITY_PORTAL=true */}
            {communityPortalEnabled && (
              <a
                href={communityPortalUrl}
                target="_blank"
                rel="noopener noreferrer"
                title="User & Prepper Community"
                className={navItemClass(false, sidebarFolded)}
              >
                <span className="material-symbols-outlined text-[19px] shrink-0" aria-hidden="true">
                  forum
                </span>
                {!sidebarFolded && (
                  <span className="font-label text-label-lg truncate flex-1">Community</span>
                )}
                {!sidebarFolded && (
                  <span className="material-symbols-outlined text-[14px] text-outline shrink-0" aria-hidden="true">
                    open_in_new
                  </span>
                )}
              </a>
            )}
          </nav>
        </div>

        {/* Calm Footer */}
        <div className="flex flex-col gap-2 pt-3 border-t border-outline-variant">
          {!isInstalled && (isInstallable || isIOS) && (
            <button
              type="button"
              onClick={handleInstallClick}
              title="Install Offline App"
              className={`flex items-center justify-center gap-gutter-xs min-h-[36px] rounded bg-secondary-container text-primary border border-primary/50 hover:bg-surface-container-high font-label text-label-sm ${
                sidebarFolded ? 'px-0' : 'px-gutter-sm'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                install_desktop
              </span>
              {!sidebarFolded && <span className="whitespace-nowrap">Install App</span>}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('X02')}
            title={
              !isOnline
                ? 'Offline Mode — view Offline Readiness Check'
                : swControlling && archives.length > 0
                ? 'App shell cached — run Offline Readiness Check'
                : 'Verify offline cache & book integrity'
            }
            className={`flex items-center gap-2 text-left hover:opacity-90 transition-opacity ${
              sidebarFolded ? 'justify-center' : 'px-1'
            }`}
          >
            <span
              className={`material-symbols-outlined text-[16px] ${
                !isOnline || (swControlling && archives.length > 0) ? 'text-primary' : 'text-outline'
              }`}
              aria-hidden="true"
            >
              {!isOnline
                ? 'cloud_off'
                : swControlling && archives.length > 0
                ? 'offline_pin'
                : 'fact_check'}
            </span>
            {!sidebarFolded && (
              <span className="font-label text-label-sm text-on-surface-variant whitespace-nowrap">
                {!isOnline ? 'Offline Mode' : 'Offline Check'}
              </span>
            )}
          </button>
          {!sidebarFolded && (
            <p className="px-1 font-mono text-[10px] leading-tight text-outline">
              &copy; 2026 Robin L. M. Cheung, MBA
            </p>
          )}
        </div>
      </aside>

      {/* Main Workspace */}
      <div className="flex-1 min-w-0 flex flex-col min-h-screen">
        {/* Desktop Persistent Top Bar (Always-Available Themes Dropdown + Breadcrumbs + Quick Actions) */}
        <header className="hidden lg:flex h-[56px] shrink-0 bg-surface-container-low border-b border-outline-variant px-gutter-xl items-center justify-between gap-gutter-lg sticky top-0 z-20">
          <div className="flex items-center gap-gutter-sm min-w-0">
            <button
              type="button"
              onClick={() => setSidebarFolded((prev) => !prev)}
              aria-label={sidebarFolded ? 'Show sidebar labels' : 'Fold sidebar'}
              className="inline-flex items-center justify-center w-[34px] h-[34px] rounded text-on-surface-variant hover:text-primary hover:bg-surface-container transition-colors shrink-0"
            >
              <span className="material-symbols-outlined text-[19px]" aria-hidden="true">
                menu
              </span>
            </button>
            <nav aria-label="Breadcrumb" className="flex items-center gap-gutter-xs text-body-sm min-w-0">
              {crumbs.map((crumb, index) => {
                const isLast = index === crumbs.length - 1;
                return (
                  <React.Fragment key={crumb.label + index}>
                    {index > 0 && (
                      <span className="text-outline px-0.5" aria-hidden="true">
                        /
                      </span>
                    )}
                    {!isLast && crumb.route ? (
                      <button
                        type="button"
                        onClick={() => navigate(crumb.route!)}
                        className="font-label text-label-md text-on-surface-variant hover:text-primary hover:underline px-1.5 py-1 rounded transition-colors cursor-pointer whitespace-nowrap shrink-0"
                      >
                        {crumb.label}
                      </button>
                    ) : (
                      <span
                        aria-current={isLast ? 'page' : undefined}
                        className="font-label text-label-md text-on-surface font-medium px-1 truncate"
                      >
                        {crumb.label}
                      </span>
                    )}
                  </React.Fragment>
                );
              })}
            </nav>
          </div>

          <div className="flex items-center gap-gutter-sm shrink-0">
            {!isOnline && (
              <span className="font-mono text-mono-sm text-tertiary px-gutter-xs whitespace-nowrap">
                Offline Mode
              </span>
            )}

            {/* Always-Available Global Theme Dropdown */}
            <ThemeQuickPicker />

            <button
              type="button"
              onClick={() => navigate('R04')}
              aria-label="Search offline library"
              title="Search offline library"
              className={`inline-flex items-center justify-center w-[38px] h-[38px] rounded border transition-colors shrink-0 ${
                route === 'R04'
                  ? 'bg-secondary-container text-primary border-primary'
                  : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface hover:border-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                search
              </span>
            </button>

            <button
              type="button"
              onClick={() =>
                openUpgradeModal(undefined, {
                  placement: isProActive ? 'lifetime_cross_sell' : 'topbar_upgrade',
                })
              }
              className={`inline-flex items-center gap-gutter-xs min-h-[38px] px-gutter-md rounded font-label text-label-md font-semibold transition-colors whitespace-nowrap shrink-0 ${
                isProActive
                  ? 'bg-success-container text-primary border border-primary/50 hover:opacity-90'
                  : 'bg-primary-container text-on-primary-container hover:bg-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                workspace_premium
              </span>
              <span>{isProActive ? 'Pro Lite' : 'Upgrade'}</span>
            </button>
          </div>
        </header>

        {/* Mobile Top App Bar (with Always-Available Compact Themes Dropdown) */}
        <header className="lg:hidden sticky top-0 z-20 h-[56px] bg-surface-container-low border-b border-outline-variant px-gutter-md flex items-center justify-between gap-gutter-sm">
          <button
            type="button"
            onClick={() => navigate('X01')}
            className="flex items-center gap-gutter-xs text-left shrink-0"
          >
            <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
              hub
            </span>
            <span className="font-headline text-title-md text-on-surface whitespace-nowrap">
              EnZIME
            </span>
          </button>

          <div className="flex items-center gap-1.5 shrink-0">
            <ThemeQuickPicker compact />

            {route === 'R05' ? (
              <button
                type="button"
                onClick={() => toggleBookmark(activeArticleId)}
                aria-label="Bookmark article"
                aria-pressed={isBookmarked}
                className={`inline-flex items-center justify-center w-[40px] h-[40px] rounded border transition-colors ${
                  isBookmarked
                    ? 'bg-secondary-container text-primary border-primary'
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
                aria-label="Search library"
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
              isLibraryActive || isBrowseActive ? 'text-primary' : 'text-on-surface-variant'
            }`}
            aria-current={isLibraryActive ? 'page' : undefined}
          >
            <span
              className={`material-symbols-outlined text-[20px] ${
                isLibraryActive || isBrowseActive ? 'material-symbols-filled' : ''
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

      {/* Mobile Navigation Drawer */}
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
                    ['R01', 'My Library', 'local_library'],
                    ['R02', 'Get Books', 'cloud_download'],
                    ['R05', 'Reader', 'menu_book'],
                    ['R06', 'Notes & Highlights', 'edit_note'],
                    ['D01', 'DynDon Storage Planner', 'tune'],
                    ['T01', 'Theme Studio', 'palette'],
                    ['R04', 'Search All Books', 'search'],
                    ['R08', 'Bookmarks & History', 'bookmarks'],
                    ['R03', 'Open Downloaded Book', 'upload_file'],
                    ['D07', 'Storage Locations', 'hard_drive'],
                    ['X02', 'Offline Check', 'offline_pin'],
                    ['S01', 'Account & Preferences', 'settings'],
                    ['S03', 'Help & About', 'help'],
                  ] as Array<[RouteId, string, string]>
                ).map(([id, label, icon]) => (
                  <button
                    key={id}
                    type="button"
                    onClick={() => navigate(id)}
                    className={navItemClass(route === id, false)}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      {icon}
                    </span>
                    <span className="font-label text-label-lg">{label}</span>
                  </button>
                ))}
                {communityPortalEnabled && (
                  <a
                    href={communityPortalUrl}
                    target="_blank"
                    rel="noopener noreferrer"
                    className={navItemClass(false, false)}
                  >
                    <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                      forum
                    </span>
                    <span className="font-label text-label-lg">User &amp; Prepper Community</span>
                  </a>
                )}
              </div>
            </div>

            <div className="pt-gutter-md border-t border-outline-variant flex flex-col gap-2">
              {!isInstalled && (isInstallable || isIOS) && (
                <button
                  type="button"
                  onClick={handleInstallClick}
                  className="min-h-[40px] px-gutter-md rounded bg-primary-container text-on-primary-container font-label text-label-md font-semibold"
                >
                  Install Offline App
                </button>
              )}
              <span className="font-mono text-[10px] text-outline">
                &copy; 2026 Robin L. M. Cheung, MBA
              </span>
            </div>
          </aside>
        </div>
      )}

      {/* iOS Safari Install Guide */}
      {iosGuideOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg bg-black/75">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl max-w-sm w-full flex flex-col gap-gutter-md">
            <h2 className="font-headline text-headline-sm text-on-surface">Install EnZIME on iOS</h2>
            <p className="text-body-sm text-on-surface-variant">
              Tap the Safari <strong>Share</strong> button, then choose{' '}
              <strong>Add to Home Screen</strong> so EnZIME opens offline in standalone mode.
            </p>
            <button
              type="button"
              onClick={() => setIosGuideOpen(false)}
              className="min-h-[44px] px-gutter-lg rounded bg-primary-container text-on-primary-container font-label text-label-lg font-semibold"
            >
              Got it
            </button>
          </div>
        </div>
      )}

      {/* Upgrade Sheet */}
      <UpgradeModal />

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
