import { APP } from '../config/app';
import { WhatsNewButton } from '../lib/whatsNew';
import React, { useEffect, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { useOnlineStatus, usePWAInstall } from '../hooks/usePWAInstall';
import { platform } from '../platform';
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
  X01: [{ label: APP.shortName, route: 'X01' }, { label: 'Home' }],
  R01: [{ label: APP.shortName, route: 'X01' }, { label: 'Library' }],
  R05: [
    { label: APP.shortName, route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Reader' },
  ],
  R06: [
    { label: APP.shortName, route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Notes' },
  ],
  K01: [{ label: APP.shortName, route: 'X01' }, { label: 'Get ZIMs' }],
  D01: [{ label: APP.shortName, route: 'X01' }, { label: 'Fit to storage' }],
  O01: [{ label: APP.shortName, route: 'X01' }, { label: 'Across your ZIMs' }],
  T01: [{ label: APP.shortName, route: 'X01' }, { label: 'Themes' }],
  S01: [{ label: APP.shortName, route: 'X01' }, { label: 'Preferences' }],
  S03: [{ label: APP.shortName, route: 'X01' }, { label: 'Help and about' }],
  R04: [{ label: APP.shortName, route: 'X01' }, { label: 'Search' }],
  R08: [
    { label: APP.shortName, route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Bookmarks and history' },
  ],
  R03: [
    { label: APP.shortName, route: 'X01' },
    { label: 'Library', route: 'R01' },
    { label: 'Open a file' },
  ],
  R02: [{ label: APP.shortName, route: 'X01' }, { label: 'Get ZIMs' }],
  D07: [
    { label: APP.shortName, route: 'X01' },
    { label: 'Fit to storage', route: 'D01' },
    { label: 'Where ZIMs are kept' },
  ],
  D08: [
    { label: APP.shortName, route: 'X01' },
    { label: 'Fit to storage', route: 'D01' },
    { label: 'Build a ZIM' },
  ],
  X02: [{ label: APP.shortName, route: 'X01' }, { label: 'Offline check' }],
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
    purchasesAvailable,
    archives,
  } = useEnzime();

  const isOnline = useOnlineStatus();
  const { isInstallable, isInstalled, isIOS, install } = usePWAInstall();
  const [iosGuideOpen, setIosGuideOpen] = useState(false);
  // True once every screen opens with no connection (always, in the installed app).
  const [swControlling, setSwControlling] = useState<boolean>(false);

  useEffect(() => {
    let cancelled = false;
    const sync = () => {
      platform.connectivity
        .offlineReady()
        .then((ready) => {
          if (!cancelled) setSwControlling(ready);
        })
        .catch(() => {});
    };
    sync();
    const timer = window.setTimeout(sync, 4000);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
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

  const crumbs = BREADCRUMBS[route] ?? [{ label: APP.shortName, route: 'X01' as RouteId }];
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
    ...(chatbotEnabled
      ? [{ id: 'O01' as RouteId, label: 'Ask', icon: 'travel_explore', active: route === 'O01' }]
      : []),
  ];

  const toolsNav: Array<{ id: RouteId; label: string; icon: string; active: boolean }> = [
    { id: 'R02', label: 'Get ZIMs', icon: 'cloud_download', active: isBrowseActive },
    { id: 'D01', label: 'Fit to storage', icon: 'sd_storage', active: isDynDonActive },
    { id: 'T01', label: 'Themes', icon: 'palette', active: route === 'T01' },
  ];

  const mobileTabs: Array<{ route: RouteId; label: string; icon: string; active: boolean }> = [
    { route: 'X01', label: 'Home', icon: 'home', active: route === 'X01' || route === 'X02' },
    { route: 'R01', label: 'Library', icon: 'local_library', active: isLibraryActive || isBrowseActive },
    { route: 'R05', label: 'Read', icon: 'menu_book', active: route === 'R05' },
    chatbotEnabled
      ? { route: 'O01', label: 'Ask', icon: 'travel_explore', active: route === 'O01' }
      : { route: 'D01', label: 'Storage', icon: 'sd_storage', active: isDynDonActive },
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
                  {APP.shortName}
                </span>
              )}
            </button>

            <button
              type="button"
              onClick={() => setSidebarFolded((prev) => !prev)}
              aria-label={sidebarFolded ? 'Show menu names' : 'Hide menu names'}
              title={sidebarFolded ? 'Show menu names' : 'Hide menu names'}
              className="inline-flex items-center justify-center w-[34px] h-[34px] rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-primary hover:border-primary transition-colors"
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                {sidebarFolded ? 'dock_to_left' : 'left_panel_close'}
              </span>
            </button>
          </div>

          <nav aria-label="Menu" className="flex flex-col gap-1">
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
                title="The EnZIME forum"
                className={navItemClass(false, sidebarFolded)}
              >
                <span className="material-symbols-outlined text-[19px] shrink-0" aria-hidden="true">
                  forum
                </span>
                {!sidebarFolded && (
                  <span className="font-label text-label-lg truncate flex-1">Forum</span>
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
              title="Install the app"
              className={`flex items-center justify-center gap-gutter-xs min-h-[36px] rounded bg-secondary-container text-primary border border-primary/50 hover:bg-surface-container-high font-label text-label-sm ${
                sidebarFolded ? 'px-0' : 'px-gutter-sm'
              }`}
            >
              <span className="material-symbols-outlined text-[17px]" aria-hidden="true">
                install_desktop
              </span>
              {!sidebarFolded && <span className="whitespace-nowrap">Install the app</span>}
            </button>
          )}
          <button
            type="button"
            onClick={() => navigate('X02')}
            title={
              !isOnline
                ? 'No signal. Open the offline check'
                : swControlling && archives.length > 0
                ? 'Open the offline check'
                : 'Open the offline check'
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
                {!isOnline ? 'No signal' : 'Offline check'}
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
              aria-label={sidebarFolded ? 'Show menu names' : 'Hide menu names'}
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
                No signal
              </span>
            )}

            {/* Always-Available Global Theme Dropdown */}
            <ThemeQuickPicker />

            <WhatsNewButton />

            <button
              type="button"
              onClick={() => navigate('R04')}
              aria-label="Search your ZIMs"
              title="Search your ZIMs"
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

            {purchasesAvailable && (<button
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
            </button>)}
          </div>
        </header>

        {/* Mobile Top App Bar (with Always-Available Compact Themes Dropdown) */}
        <header
          className="lg:hidden sticky top-0 z-20 box-content h-[56px] bg-surface-container-low border-b border-outline-variant px-gutter-md flex items-center justify-between gap-gutter-sm"
          style={{ paddingTop: 'env(safe-area-inset-top)' }}
        >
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
                aria-label="Mark this page"
                aria-pressed={isBookmarked}
                className={`inline-flex items-center justify-center w-[44px] h-[44px] rounded border transition-colors ${
                  isBookmarked
                    ? 'bg-secondary-container text-primary border-primary'
                    : 'bg-surface-container text-on-surface-variant border-outline-variant'
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[20px] ${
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
                aria-label="Search your ZIMs"
                className="inline-flex items-center justify-center w-[44px] h-[44px] rounded bg-surface-container text-on-surface-variant border border-outline-variant"
              >
                <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                  search
                </span>
              </button>
            )}

            <button
              type="button"
              onClick={() => setMobileMenuOpen(true)}
              aria-label="Open the menu"
              className="inline-flex items-center justify-center w-[44px] h-[44px] rounded bg-surface-container text-on-surface-variant border border-outline-variant"
            >
              <span className="material-symbols-outlined text-[20px]" aria-hidden="true">
                menu
              </span>
            </button>
          </div>
        </header>

        {/* Shown only when the device has no connection. Everything in the app keeps working. */}
        {!isOnline && (
          <div
            role="status"
            className="bg-surface-container-high border-b border-outline-variant px-gutter-md py-2 text-on-surface"
          >
            <p className="font-label text-label-md font-semibold">
              No Signal. No wazzzzaaaaaaaaaa. No slackware. No basic camp.
            </p>
            <p className="font-body text-body-sm text-on-surface-variant">Everything here still works.</p>
          </div>
        )}

        {/* Scrollable Content */}
        <main className="flex-1 w-full pb-[96px] lg:pb-section">{children}</main>

        {/* Mobile Bottom App Tabs */}
        <nav
          aria-label="Main sections"
          className="enz-tabbar lg:hidden fixed bottom-0 inset-x-0 z-20 bg-surface-container-low border-t border-outline-variant grid grid-cols-4 px-1 pt-1.5"
          style={{ paddingBottom: 'max(6px, env(safe-area-inset-bottom))' }}
        >
          {mobileTabs.map((tab) => (
            <button
              key={tab.label}
              type="button"
              onClick={() => navigate(tab.route)}
              aria-current={tab.active ? 'page' : undefined}
              className={`flex flex-col items-center justify-center gap-0.5 min-h-[56px] ${
                tab.active ? 'text-on-surface font-semibold' : 'text-on-surface-variant'
              }`}
            >
              <span
                className={`inline-flex items-center justify-center w-[56px] h-[30px] rounded-full transition-colors ${
                  tab.active ? 'bg-primary text-on-primary' : ''
                }`}
              >
                <span
                  className={`material-symbols-outlined text-[22px] ${
                    tab.active ? 'material-symbols-filled' : ''
                  }`}
                  aria-hidden="true"
                >
                  {tab.icon}
                </span>
              </span>
              <span className="font-label text-[12px] leading-4">{tab.label}</span>
            </button>
          ))}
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
                  <span className="font-headline text-headline-sm text-on-surface">{APP.name}</span>
                </div>
                <button
                  type="button"
                  onClick={() => setMobileMenuOpen(false)}
                  aria-label="Close the menu"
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
                    ['R06', 'Notes', 'edit_note'],
                    ['R04', 'Search all ZIMs', 'search'],
                    ['R08', 'Bookmarks and history', 'bookmarks'],
                    ['R02', 'Get ZIMs', 'cloud_download'],
                    ['R03', 'Open a file', 'upload_file'],
                    ['D07', 'Where ZIMs are kept', 'hard_drive'],
                    ['T01', 'Themes', 'palette'],
                    ['X02', 'Offline check', 'offline_pin'],
                    ['S01', 'Preferences', 'settings'],
                    ['S03', 'Help and about', 'help'],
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
                  Install the app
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
            <h2 className="font-headline text-headline-sm text-on-surface">Install on an iPhone or iPad</h2>
            <p className="text-body-sm text-on-surface-variant">
              Tap the Safari <strong>Share</strong> button, then choose{' '}
              <strong>Add to Home Screen</strong> and EnZIME opens from your home screen, signal or not.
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
          className="fixed bottom-[92px] lg:bottom-gutter-xl left-gutter-md right-gutter-md lg:left-auto lg:right-gutter-lg z-40 lg:max-w-sm bg-surface-container-high border border-primary rounded-md px-gutter-lg py-gutter-md shadow-lg flex items-center gap-gutter-sm"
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
