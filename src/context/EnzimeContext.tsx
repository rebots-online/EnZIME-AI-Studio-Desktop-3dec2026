import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { buildFieldManualZimBytes } from '../data/fieldManualZim';
import {
  COMMUNITY_PORTAL_ENABLED,
  COMMUNITY_PORTAL_URL,
  createDefaultEntitlement,
  INITIAL_PREFERENCES,
  INITIAL_STORAGE_LOCATIONS,
  SYNTHESIS_CHATBOT_ENABLED,
} from '../data/initialData';
import { resolveDerivativeLicense } from '../lib/zimLicense';
import {
  extractArticleLinks,
  zimLinkTarget,
  buildBundledStarterZimBytes,
  computePassageFingerprint,
  computeSha256Hex,
  formatBytes,
  htmlToArticleBlocks,
  importZimBlob,
  importZimBytes,
  repackZimBySelection,
} from '../lib/storageDb';
import { NotAPageError } from '../platform/ports';
import {
  applyThemeToDocument,
  BUILTIN_THEMES,
  decodeThemeInput,
  resolveThemeById,
} from '../lib/themes';
import type {
  BillingPackageOption,
  BillingRuntimeConfig,
  PaywallPlacement,
} from '../lib/billingShared';
import { platform } from '../platform';
import type { BillingPackage, DownloadOptions, EntitlementSync, ShellBook } from '../platform';
import { parseZimBinary } from '../lib/zimBinary';
import { APP } from '../config/app';
import {
  changesSince,
  copiedIntact,
  deletedRecord,
  liveNotes,
  noteRecord,
  notYetInStore,
  snapshot,
} from '../lib/noteFiles';
import { canAuthor } from '../lib/authorGate';
import { blocksToHtml, buildEditedZim, type EditedArticle } from '../lib/zimEdit';
import {
  AnchoredNote,
  CatalogCollection,
  DynDonRecoveryReport,
  DynDonTopic,
  EntitlementState,
  EnzimePreferences,
  EnzimeThemeDefinition,
  NoteCaptureKind,
  RouteId,
  StorageLocation,
  ZimArchive,
  ZimArticle,
} from '../types/enzime';
import type { ChatSource, SavedSynthesis } from '../chat/types';

export type CapabilityKey =
  | 'read_offline'
  | 'plain_note'
  | 'edit_note'
  | 'export_notes'
  | 'rich_annotation'
  | 'dyndon'
  | 'pro_catalog'
  /** Editing an article or writing a ZIM (spec §3: behind the upgrade). */
  | 'zim_author';

export interface CapabilityCheckResult {
  allowed: boolean;
  reason?: string;
  requiresReconnect?: boolean;
}

export interface NoteAnchorResolution {
  status: 'resolved' | 'relocated' | 'excluded';
  targetArticleId?: string;
  targetAnchor?: string;
  targetZimId?: string;
}

/** What the search screen starts with when it is opened from a ZIM's first page. */
export interface SearchPreset {
  query: string;
  /** Search this ZIM only; empty for every ZIM. */
  zimId: string;
  titlesOnly: boolean;
  includeNotes: boolean;
}

interface NavigateOptions {
  zimId?: string;
  articleId?: string;
  /** Open the ZIM at its beginning: its main page, or the start page when it names none. */
  start?: boolean;
  /** For the search screen: what to search for and where. */
  search?: SearchPreset;
  semanticAnchor?: string;
  focusNoteId?: string;
}

interface EnzimeContextValue {
  hydrated: boolean;
  route: RouteId;
  navigate: (nextRoute: RouteId, opts?: NavigateOptions) => void;
  /** The ZIM whose start page the Reader shows in place of an article, or ''. */
  readerStartZimId: string;
  /** Pages that would not open this session (`zimId::key`); search leaves them out. */
  unopenableArticleIds: string[];
  searchPreset: SearchPreset | null;
  archives: ZimArchive[];
  articles: ZimArticle[];
  notes: AnchoredNote[];
  bookmarkedArticleIds: string[];
  historyArticleIds: string[];
  activeZimId: string;
  activeArticleId: string;
  setActiveZimId: (zimId: string) => void;
  setActiveArticleId: (articleId: string) => void;
  pendingScrollAnchor: string | null;
  clearPendingScrollAnchor: () => void;
  pendingFocusNoteId: string | null;
  clearPendingFocusNoteId: () => void;

  // Library multi-select
  librarySelectedZims: string[];
  toggleLibrarySelectZim: (zimId: string) => void;
  setLibrarySelectedZims: (zimIds: string[]) => void;

  // DynDon Planner state & execution
  dyndonSourceZims: string[];
  toggleDyndonSourceZim: (zimId: string) => void;
  setDyndonSourceZims: (zimIds: string[]) => void;
  dyndonScope: 'whole' | 'selected';
  setDyndonScope: (scope: 'whole' | 'selected') => void;
  dyndonTopics: DynDonTopic[];
  lastDynDonReport: DynDonRecoveryReport | null;
  applyDynDonSelection: (params: {
    mode: 'resize' | 'stitch' | 'excerpt';
    targetZimIds: string[];
    keepDomains: string[];
    keepTopicKeys: string[];
    topicRetentionMap?: Record<string, number>;
    distributionMode?: 'uniform' | 'weighted';
    customName?: string;
    replaceSources?: boolean;
    desiredLicense?: string;
    desiredAttribution?: string;
    isDeNovo?: boolean;
  }) => Promise<DynDonRecoveryReport | null>;

  // ZIM editor: saves edits or a new ZIM as a new file, never over the source
  saveEditedZim: (params: {
    mode: 'edit' | 'new';
    sourceZimId?: string;
    zimTitle: string;
    license?: string;
    article: EditedArticle;
  }) => Promise<{ ok: boolean; zimId?: string; articleId?: string; error?: string }>;

  // Real Archive Operations
  deleteArchive: (zimId: string) => Promise<void>;
  downloadCatalogZim: (
    item: CatalogCollection,
    onProgress?: (progress: { receivedBytes: number; totalBytes: number; pct: number }) => void,
    options?: CatalogDownloadChoice
  ) => Promise<{ ok: boolean; error?: string; zimId?: string; savedToDisk?: boolean }>;
  importLocalZimFile: (file: File) => Promise<{ ok: boolean; error?: string; zimId?: string; mainArticleId?: string }>;
  verifyArchiveIntegrity: (zimId: string) => Promise<{ ok: boolean; sha256?: string; detail: string }>;

  // Reader, Notes & Anchor Survival
  toggleBookmark: (articleId: string) => void;
  addOrFocusNote: (params: {
    articleId: string;
    semanticAnchor: string;
    semanticLabel: string;
    anchorFingerprint?: string;
    quoteText?: string;
    highlightColor?: 'yellow' | 'teal' | 'amber' | 'rose';
    kind: NoteCaptureKind;
    htmlContent?: string;
    isAiGenerated?: boolean;
    badges?: string[];
  }) => string | null;
  updateNoteContent: (noteId: string, updates: Partial<AnchoredNote>) => void;
  deleteNote: (noteId: string) => void;
  resolveNoteAnchor: (note: AnchoredNote) => NoteAnchorResolution;
  exportWorkspaceNotesJson: () => void;

  // The assistant (this edition only; see src/chat)
  chatbotEnabled: boolean;
  /** Opens a note at its passage in the Reader. */
  openNote: (noteId: string) => void;
  /** Opens a cited passage, or the note it came from, in the Reader. */
  openSource: (source: ChatSource) => void;
  /** Keeps words the reader accepted as a note with their evidence, or puts them in place of an earlier saved answer. */
  acceptSynthesis: (text: string, saved: SavedSynthesis, replacesNoteId?: string) => string;
  // Self-hosted User / Prepper Community Portal (roughed in, hidden unless VITE_ENABLE_COMMUNITY_PORTAL=true)
  communityPortalEnabled: boolean;
  communityPortalUrl: string;
  // Entitlements, RevenueCat Billing & Day-31 Offline Grace
  entitlement: EntitlementState;
  billingConfig: BillingRuntimeConfig | null;
  billingPackages: BillingPackageOption[];
  hasDashboardPaywall: boolean;
  billingLoading: boolean;
  billingError: string | null;
  isProActive: boolean;
  /** Opens an article of a book the shell keeps, found by title search. */
  openShellTitle: (zimId: string, articleKey: string) => void;
  /** True only when this build can sell: a store key is configured and the store answered. */
  purchasesAvailable: boolean;
  isGraceExpired: boolean;
  richTasteTestUsed: number;
  canUseCapability: (cap: CapabilityKey, opts?: { zimId?: string }) => CapabilityCheckResult;
  upgradeModalOpen: boolean;
  upgradeModalReason: string | null;
  upgradeModalPlacement: PaywallPlacement;
  upgradeModalFocusTab: 'pro' | 'cross_sell';
  upgradeModalPreferredPkgId: string | null;
  openUpgradeModal: (
    reason?: string,
    opts?: {
      placement?: PaywallPlacement;
      focusTab?: 'pro' | 'cross_sell';
      preferredPackageId?: string;
    }
  ) => void;
  closeUpgradeModal: () => void;
  refreshBillingOfferings: () => Promise<void>;
  purchaseBillingPackage: (
    pkg: BillingPackageOption,
    customerEmail?: string
  ) => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
  launchNativePaywall: (
    htmlTarget?: HTMLElement,
    customerEmail?: string
  ) => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
  trackPaywallViewed: (placement?: PaywallPlacement) => void;
  linkBillingAccountId: (newAppUserId: string) => Promise<{ ok: boolean; error?: string }>;
  downgradeToFree: () => void;
  restorePurchases: () => Promise<{ ok: boolean; active: boolean; message: string }>;
  refreshGraceLeaseOnline: () => Promise<void>;

  // Storage, Themes & Preferences
  storageLocations: StorageLocation[];
  setActiveStorageLocation: (id: string) => void;
  /** Re-read the places books can be kept. Asks the device for file access when it has not been given. */
  refreshStorageLocations: () => Promise<{ ok: boolean; error?: string }>;
  preferences: EnzimePreferences;
  updatePreferences: (patch: Partial<EnzimePreferences>) => void;
  activeTheme: EnzimeThemeDefinition;
  allThemes: EnzimeThemeDefinition[];
  selectTheme: (themeId: string) => void;
  setThemePolarity: (polarity: 'light' | 'dark') => void;
  saveCustomTheme: (theme: EnzimeThemeDefinition, activate?: boolean) => void;
  deleteCustomTheme: (themeId: string) => void;
  importThemeFromText: (raw: string) => { ok: boolean; theme?: EnzimeThemeDefinition; error?: string };
  setPreviewTheme: (theme: EnzimeThemeDefinition | null) => void;

  // Computed real storage stats
  totalZimBytes: number;
  totalZimUsedGib: number;
  aiWeightsGib: number;
  userNotesGib: number;
  scratchBufferGib: number;

  // UI Mobile nav drawer & toast
  mobileMenuOpen: boolean;
  setMobileMenuOpen: (open: boolean) => void;
  toastMessage: string | null;
  showToast: (msg: string) => void;
}

const WORKSPACE_META_KEY = 'workspace_meta_v5';

interface PersistedWorkspace {
  archives: ZimArchive[];
  articles: ZimArticle[];
  notes: AnchoredNote[];
  bookmarkedArticleIds: string[];
  historyArticleIds: string[];
  activeZimId: string;
  activeArticleId: string;
  dyndonSourceZims: string[];
  storageLocations: StorageLocation[];
  preferences: EnzimePreferences;
  entitlement: EntitlementState;
  lastDynDonReport: DynDonRecoveryReport | null;
}

/** What the person chose in the "download only as much as fits" dialog. */
export type CatalogDownloadChoice = Pick<DownloadOptions, 'depthPct' | 'priorityDomains' | 'cutToSize'>;

function shellBookToArchive(book: ShellBook): ZimArchive {
  const gib = Number((book.sizeBytes / (1024 * 1024 * 1024)).toFixed(2));
  return {
    id: book.zimId,
    title: book.title,
    shortLabel: book.title.split(/[·:]/)[0].trim(),
    filename: book.zimId,
    sizeGib: Math.max(0.01, gib),
    originalSizeGib: Math.max(0.01, gib),
    sizeBytes: book.sizeBytes,
    originalSizeBytes: book.sizeBytes,
    articleCount: book.articleCount,
    language: book.language.slice(0, 2).toLowerCase() || 'en',
    statusBadge: 'INSTALLED',
    description: book.description,
    lastOpenedLabel: book.lastOpenedAtIso
      ? `Opened ${new Date(book.lastOpenedAtIso).toLocaleDateString()}`
      : 'Not opened yet',
    lastOpenedRank: book.lastOpenedAtIso ? 1 : 2,
    retentionPercent: 100,
    checksumSha256: '',
    sourceCatalog: 'kiwix',
    keptBy: 'shell',
  };
}

function titleFromArticleKey(key: string): string {
  const last = key.split('/').pop() ?? key;
  let text = last;
  try {
    text = decodeURIComponent(last);
  } catch {
    // keep the key as written
  }
  return text.replace(/_/g, ' ').replace(/\.html?$/i, '') || key;
}

function shellArticleStub(book: ZimArchive, articleKey: string): ZimArticle {
  const title = titleFromArticleKey(articleKey);
  return {
    id: `${book.id}::${articleKey}`,
    zimId: book.id,
    slug: articleKey,
    domain: book.shortLabel,
    topic: book.shortLabel,
    kicker: book.shortLabel,
    title,
    readProgressPercent: 0,
    lastReadLabel: 'Not opened yet',
    blocks: [],
    fromShell: true,
  };
}

function shellArticleToZimArticle(
  book: ZimArchive,
  articleKey: string,
  title: string,
  html: string
): ZimArticle {
  const stub = shellArticleStub(book, articleKey);
  return {
    ...stub,
    title: title || stub.title,
    lastReadLabel: 'Opened just now',
    byteLength: html.length,
    blocks: htmlToArticleBlocks(articleKey, html),
  };
}

async function loadBillingConfig(): Promise<BillingRuntimeConfig> {
  const runtime = await platform.billing.config();
  return {
    mode: runtime.mode,
    buyingEnabled: runtime.mode === 'live',
    isLiveKey: runtime.liveKey,
    entitlementIds: runtime.entitlementIds,
    offeringId: runtime.offeringId,
  };
}

function toPackageOption(pkg: BillingPackage): BillingPackageOption {
  return { ...pkg, id: pkg.identifier };
}

const EnzimeContext = createContext<EnzimeContextValue | null>(null);

function isRichKind(kind: NoteCaptureKind): boolean {
  return kind !== 'type';
}

const BILLING_OFF_MESSAGE =
  'Buying is switched off in this build, so nothing was charged and nothing changed.';

export const EnzimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydrated, setHydrated] = useState(false);
  const [route, setRoute] = useState<RouteId>('X01');
  const [archives, setArchives] = useState<ZimArchive[]>([]);
  const [articles, setArticles] = useState<ZimArticle[]>([]);
  const [notes, setNotes] = useState<AnchoredNote[]>([]);
  const [bookmarkedArticleIds, setBookmarkedArticleIds] = useState<string[]>([]);
  const [historyArticleIds, setHistoryArticleIds] = useState<string[]>([]);
  const [activeZimId, setActiveZimId] = useState<string>('');
  const [readerStartZimId, setReaderStartZimId] = useState<string>('');
  const [unopenableArticleIds, setUnopenableArticleIds] = useState<string[]>([]);
  const unopenableRef = useRef(unopenableArticleIds);
  unopenableRef.current = unopenableArticleIds;
  const [searchPreset, setSearchPreset] = useState<SearchPreset | null>(null);
  const [activeArticleId, setActiveArticleId] = useState<string>('');
  const [pendingScrollAnchor, setPendingScrollAnchor] = useState<string | null>(null);
  const [pendingFocusNoteId, setPendingFocusNoteId] = useState<string | null>(null);

  const [librarySelectedZims, setLibrarySelectedZims] = useState<string[]>([]);
  const [dyndonSourceZims, setDyndonSourceZims] = useState<string[]>([]);
  const [dyndonScope, setDyndonScope] = useState<'whole' | 'selected'>('selected');
  const [lastDynDonReport, setLastDynDonReport] = useState<DynDonRecoveryReport | null>(null);

  const [storageLocations, setStorageLocations] = useState<StorageLocation[]>(INITIAL_STORAGE_LOCATIONS);
  const [preferences, setPreferences] = useState<EnzimePreferences>(INITIAL_PREFERENCES);
  const [entitlement, setEntitlement] = useState<EntitlementState>(() => createDefaultEntitlement());

  const [upgradeModalOpen, setUpgradeModalOpen] = useState(false);
  const [upgradeModalReason, setUpgradeModalReason] = useState<string | null>(null);
  const [upgradeModalPlacement, setUpgradeModalPlacement] =
    useState<PaywallPlacement>('topbar_upgrade');
  const [upgradeModalFocusTab, setUpgradeModalFocusTab] = useState<'pro' | 'cross_sell'>('pro');
  const [upgradeModalPreferredPkgId, setUpgradeModalPreferredPkgId] = useState<string | null>(null);
  const [billingConfig, setBillingConfig] = useState<BillingRuntimeConfig | null>(null);
  // Offers and upgrade buttons show only when a purchase can actually be completed.
  const purchasesAvailable = billingConfig?.buyingEnabled === true;
  const [billingPackages, setBillingPackages] = useState<BillingPackageOption[]>([]);
  const [hasDashboardPaywall, setHasDashboardPaywall] = useState(false);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [previewThemeState, setPreviewThemeState] = useState<EnzimeThemeDefinition | null>(null);

  const persistTimerRef = useRef<number | null>(null);
  // Native apps keep notes as one file each in the app's private storage. The
  // workspace keeps its own copy as well, so nothing is lost if a write fails.
  const [noteFilesActive, setNoteFilesActive] = useState(false);
  const storeSnapshotRef = useRef<Map<string, string>>(new Map());
  const notesRef = useRef<AnchoredNote[]>([]);
  notesRef.current = notes;
  const noteFilesActiveRef = useRef(false);

  /**
   * Reads the note files and makes them the app's notes. Notes kept only in the
   * workspace (an earlier version, or edits while a write failed) are copied
   * over first and read back to check the copy. The shell also brings back any
   * notes version 1.35 put in the shared folder.
   */
  const connectNoteFiles = useCallback(async (privateNotes: AnchoredNote[]) => {
    const port = platform.notes;
    if (!port) return;
    try {
      let records = await port.list();
      const missing = notYetInStore(privateNotes, records);
      if (missing.length) {
        const at = new Date().toISOString();
        for (const n of missing) await port.put(n.id, noteRecord(n, APP.namespace, at));
        records = await port.list();
        if (!copiedIntact(missing, records)) {
          throw new Error('The copy of the notes did not match.');
        }
      }
      // Edits made while the notes were being read win over what was read.
      if (changesSince(storeSnapshotRef.current, notesRef.current).changed.length && noteFilesActiveRef.current) return;
      const live = liveNotes(records);
      storeSnapshotRef.current = snapshot(live);
      setNotes(live);
      noteFilesActiveRef.current = true;
      setNoteFilesActive(true);
    } catch (err) {
      // The notes stay in the workspace and are copied on the next start.
      console.warn('Note files not reachable:', err);
    }
  }, []);
  const shellLoadAttempt = useRef('');
  // The article opened in place of one that would not open; a second failure goes to search.
  const shellFallbackFrom = useRef('');
  // The page-loading effect reaches `navigate` through this, so it does not restart when it changes.
  const navigateRef = useRef<(route: RouteId, opts?: NavigateOptions) => void>(() => {});

  const showToast = useCallback((msg: string) => {
    setToastMessage(msg);
  }, []);

  useEffect(() => {
    if (!toastMessage) return;
    const t = window.setTimeout(() => setToastMessage(null), 3800);
    return () => window.clearTimeout(t);
  }, [toastMessage]);

  const allThemes = useMemo(
    () => [...BUILTIN_THEMES, ...(preferences.customThemes ?? [])],
    [preferences.customThemes]
  );

  const activeTheme = useMemo(
    () =>
      previewThemeState ??
      resolveThemeById(
        preferences.colorTheme,
        preferences.customThemes ?? [],
        preferences.themePolarityOverride ?? 'auto'
      ),
    [
      previewThemeState,
      preferences.colorTheme,
      preferences.customThemes,
      preferences.themePolarityOverride,
    ]
  );

  // Apply active or previewed theme + typography scale instantaneously with zero click-to-save
  useEffect(() => {
    applyThemeToDocument(activeTheme, preferences.readerFontSizePx || 17);
  }, [activeTheme, preferences.readerFontSizePx]);

  // Auto-import shared theme when opened via a ?theme=<encoded> share link
  useEffect(() => {
    if (!hydrated) return;
    const params = new URLSearchParams(window.location.search);
    const encoded = params.get('theme');
    if (!encoded) return;
    const decoded = decodeThemeInput(encoded);
    if (decoded.ok && decoded.theme) {
      const imported = decoded.theme;
      setPreferences((prev) => ({
        ...prev,
        colorTheme: imported.id,
        themePolarityOverride: 'auto',
        customThemes: [
          ...(prev.customThemes ?? []).filter((t) => t.name !== imported.name),
          imported,
        ],
      }));
      showToast(`Wearing "${imported.name}"`);
    }
    params.delete('theme');
    const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [hydrated, showToast]);

  // Boot from IndexedDB (and generate real bundled starter binary .zim on first launch)
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const saved = await platform.kv.get<PersistedWorkspace>(WORKSPACE_META_KEY);
      if (cancelled) return;

      if (saved && Array.isArray(saved.archives) && saved.archives.length > 0 && Array.isArray(saved.articles)) {
        // A bundled ZIM saved by a build from before it had a contents page is written again,
        // under the same name, so notes and bookmarks on its articles stay attached.
        let freshBundled: { filename: string; bytes: Uint8Array }[] = [];
        try {
          freshBundled = [buildBundledStarterZimBytes(), buildFieldManualZimBytes(APP)];
        } catch (err) {
          console.warn('The bundled ZIMs were not rebuilt:', err);
        }
        for (const fresh of freshBundled) {
          const at = saved.archives.findIndex((a) => a.id === fresh.filename && a.sourceCatalog === 'bundled');
          if (at < 0 || saved.archives[at].mainArticleId) continue;
          let storedIsFresh = true;
          try {
            await platform.books.save(fresh.filename, fresh.bytes);
          } catch (err) {
            storedIsFresh = false;
            // The shared folder never replaces a ZIM under the same name. The stored file stays as it
            // was; the contents page is still shown, from the copy built into this app.
            console.warn(`Kept the stored copy of ${fresh.filename}:`, err);
          }
          let rebuilt: Awaited<ReturnType<typeof importZimBytes>>;
          try {
            rebuilt = await importZimBytes(fresh.filename, fresh.bytes, {
              sourceCatalog: 'bundled',
              isStarterPack: true,
              statusBadge: 'VERIFIED',
              retentionPercent: 100,
            });
          } catch (err) {
            // The saved workspace is worth more than the contents page: carry on with it as it was.
            console.warn(`Left ${fresh.filename} as saved:`, err);
            continue;
          }
          const before = saved.archives[at];
          saved.archives[at] = {
            ...rebuilt.archive,
            // The fingerprint and size describe the file that is stored, which may be the older one.
            ...(storedIsFresh
              ? {}
              : {
                  checksumSha256: before.checksumSha256,
                  sizeBytes: before.sizeBytes,
                  sizeGib: before.sizeGib,
                  verifiedAt: before.verifiedAt,
                }),
            lastOpenedLabel: before.lastOpenedLabel,
            lastOpenedRank: before.lastOpenedRank,
          };
          const old = new Map(saved.articles.filter((a) => a.zimId === fresh.filename).map((a) => [a.id, a] as const));
          saved.articles = [
            ...saved.articles.filter((a) => a.zimId !== fresh.filename),
            ...rebuilt.articles.map((a) => {
              const was = old.get(a.id);
              return was ? { ...a, readProgressPercent: was.readProgressPercent, lastReadLabel: was.lastReadLabel } : a;
            }),
          ];
        }
        if (cancelled) return;
        setArchives(saved.archives);
        setArticles(saved.articles);
        setNotes(saved.notes ?? []);
        setBookmarkedArticleIds(saved.bookmarkedArticleIds ?? []);
        setHistoryArticleIds(saved.historyArticleIds ?? []);
        setActiveZimId(saved.activeZimId || saved.archives[0].id);
        setActiveArticleId(saved.activeArticleId || saved.articles[0]?.id || '');
        setDyndonSourceZims(
          saved.dyndonSourceZims?.length ? saved.dyndonSourceZims : [saved.archives[0].id]
        );
        setStorageLocations(
          saved.storageLocations?.length
            ? saved.storageLocations
            : INITIAL_STORAGE_LOCATIONS
        );
        const mergedPrefs = { ...INITIAL_PREFERENCES, ...(saved.preferences ?? {}) };
        // Upgrade old 16 GiB prototype default cap automatically so full Wikipedia fits out of the box
        if (saved.preferences && saved.preferences.deviceBudgetGib === 16 && !('budgetUnlimited' in saved.preferences)) {
          mergedPrefs.deviceBudgetGib = INITIAL_PREFERENCES.deviceBudgetGib;
        }
        setPreferences(mergedPrefs);
        const defaultEnt = createDefaultEntitlement(saved.entitlement?.appUserId);
        setEntitlement({
          ...defaultEnt,
          ...(saved.entitlement ?? {}),
          appUserId: saved.entitlement?.appUserId || defaultEnt.appUserId,
        });
        setLastDynDonReport(saved.lastDynDonReport ?? null);
        setHydrated(true);
        connectNoteFiles(saved.notes ?? []);
        return;
      }

      // First run (works 100% air-gapped): build & persist genuine binary ZIM v6 starter pack
      const starter = buildBundledStarterZimBytes();
      await platform.books.save(starter.filename, starter.bytes);
      const { archive, articles: parsedArticles } = await importZimBytes(
        starter.filename,
        starter.bytes,
        {
          sourceCatalog: 'bundled',
          isStarterPack: true,
          statusBadge: 'VERIFIED',
          retentionPercent: 100,
        }
      );

      // The household survival manual ships beside the starter and is as free to annotate.
      const manual = buildFieldManualZimBytes(APP);
      await platform.books.save(manual.filename, manual.bytes);
      const { archive: manualArchive, articles: manualArticles } = await importZimBytes(
        manual.filename,
        manual.bytes,
        { sourceCatalog: 'bundled', isStarterPack: true, statusBadge: 'VERIFIED', retentionPercent: 100 }
      );

      if (cancelled) return;

      // A first run starts with the bundled ZIMs and nothing else: no notes, bookmarks or
      // reading history exist until the person makes them.
      const firstArticle = parsedArticles.find((a) => a.id === archive.mainArticleId) ?? parsedArticles[0];

      setArchives([archive, manualArchive]);
      setArticles([...parsedArticles, ...manualArticles]);
      setNotes([]);
      setBookmarkedArticleIds([]);
      setHistoryArticleIds([]);
      setActiveZimId(archive.id);
      setReaderStartZimId('');
      setActiveArticleId(firstArticle?.id ?? '');
      setDyndonSourceZims([archive.id]);
      setHydrated(true);
      connectNoteFiles([]);
    }

    boot().catch((err) => {
      console.error('Failed to hydrate offline workspace:', err);
      setHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

  // Every note change is written as one record per note.
  useEffect(() => {
    const port = platform.notes;
    if (!noteFilesActive || !port) return;
    const timer = window.setTimeout(() => {
      const { changed, removed } = changesSince(storeSnapshotRef.current, notes);
      if (!changed.length && !removed.length) return;
      const at = new Date().toISOString();
      const before = storeSnapshotRef.current;
      storeSnapshotRef.current = snapshot(notes);
      Promise.all([
        ...changed.map((n) => port.put(n.id, noteRecord(n, APP.namespace, at))),
        ...removed.map((id) => port.put(id, deletedRecord(id, APP.namespace, at))),
      ]).catch((err: unknown) => {
        storeSnapshotRef.current = before;
        console.error('Note save error:', err);
        showToast('A note could not be saved to its file. It is still kept in the app.');
      });
    }, 120);
    return () => window.clearTimeout(timer);
  }, [notes, noteFilesActive, showToast]);

  // Persist workspace metadata to IndexedDB whenever state updates post-hydration
  useEffect(() => {
    if (!hydrated) return;
    if (persistTimerRef.current) window.clearTimeout(persistTimerRef.current);
    persistTimerRef.current = window.setTimeout(() => {
      const payload: PersistedWorkspace = {
        archives,
        articles,
        notes,
        bookmarkedArticleIds,
        historyArticleIds,
        activeZimId,
        activeArticleId,
        dyndonSourceZims,
        storageLocations,
        preferences,
        entitlement,
        lastDynDonReport,
      };
      platform.kv.set(WORKSPACE_META_KEY, payload).catch((err: unknown) => {
        console.error('Workspace save error:', err);
      });
    }, 120);
  }, [
    hydrated,
    archives,
    articles,
    notes,
    bookmarkedArticleIds,
    historyArticleIds,
    activeZimId,
    activeArticleId,
    dyndonSourceZims,
    storageLocations,
    preferences,
    entitlement,
    lastDynDonReport,
  ]);

  // Derived real byte totals
  const totalZimBytes = useMemo(
    () => archives.reduce((sum, z) => sum + (z.sizeBytes || 0), 0),
    [archives]
  );

  const totalZimUsedGib = useMemo(
    () => Number((totalZimBytes / (1024 * 1024 * 1024)).toFixed(4)),
    [totalZimBytes]
  );

  const aiWeightsGib = SYNTHESIS_CHATBOT_ENABLED
    ? Number(((preferences.localModelBytes ?? 0) / (1024 * 1024 * 1024)).toFixed(2))
    : 0;
  const userNotesGib = useMemo(() => {
    const noteBytes = notes.reduce(
      (sum, n) =>
        sum +
        (n.htmlContent?.length ?? 0) +
        (n.sketchDataUrl?.length ?? 0) +
        (n.voiceDataUrl?.length ?? 0) +
        (n.photoDataUrl?.length ?? 0),
      0
    );
    return Number((noteBytes / (1024 * 1024 * 1024)).toFixed(5));
  }, [notes]);
  const scratchBufferGib = 0.5;

  // Dynamically derive DynDon topics from real articles in mounted archives
  const dyndonTopics = useMemo<DynDonTopic[]>(() => {
    const map = new Map<string, DynDonTopic>();
    for (const art of articles) {
      const key = `${art.zimId}::${art.domain}::${art.topic}`;
      const existing = map.get(key);
      const artBytes = art.byteLength ?? 2048;
      if (existing) {
        existing.byteLength += artBytes;
        existing.articleCount += 1;
        existing.gib = Number((existing.byteLength / (1024 * 1024 * 1024)).toFixed(5));
      } else {
        map.set(key, {
          id: `${art.domain}::${art.topic}`,
          zimId: art.zimId,
          domain: art.domain,
          name: art.topic,
          byteLength: artBytes,
          gib: Number((artBytes / (1024 * 1024 * 1024)).toFixed(5)),
          articleCount: 1,
          checked: true,
        });
      }
    }
    return [...map.values()];
  }, [articles]);

  // Entitlement & Day-31 Offline Grace Logic
  const isGraceExpired = useMemo(() => {
    if (entitlement.tier === 'free') return false;
    return Date.now() > Date.parse(entitlement.graceExpiresAtIso);
  }, [entitlement]);

  const isProActive = entitlement.tier !== 'free' && !isGraceExpired;

  const richTasteTestUsed = useMemo(() => {
    return notes.filter((n) => {
      const arch = archives.find((a) => a.id === n.zimId);
      if (arch?.isStarterPack) return false;
      return isRichKind(n.kind) || Boolean(n.sketchDataUrl || n.voiceDataUrl || n.photoDataUrl);
    }).length;
  }, [notes, archives]);

  const openUpgradeModal = useCallback(
    (
      reason?: string,
      opts?: {
        placement?: PaywallPlacement;
        focusTab?: 'pro' | 'cross_sell';
        preferredPackageId?: string;
      }
    ) => {
      if (!purchasesAvailable) {
        // This build has no store to buy from: say what the feature needs and offer nothing to press.
        if (reason) showToast(`${reason} Pro Lite can't be bought in this version.`);
        return;
      }
      setUpgradeModalReason(reason ?? null);
      const nextPlacement = opts?.placement ?? 'topbar_upgrade';
      setUpgradeModalPlacement(nextPlacement);
      setUpgradeModalFocusTab(
        opts?.focusTab ??
          (nextPlacement === 'lifetime_cross_sell'
            ? 'cross_sell'
            : 'pro')
      );
      setUpgradeModalPreferredPkgId(
        opts?.preferredPackageId ??
          (nextPlacement === 'lifetime_cross_sell' ? '$rc_lifetime' : null)
      );
      setUpgradeModalOpen(true);
    },
    [purchasesAvailable, showToast]
  );

  const closeUpgradeModal = useCallback(() => {
    setUpgradeModalOpen(false);
    setUpgradeModalReason(null);
    setUpgradeModalPreferredPkgId(null);
  }, []);

  const canUseCapability = useCallback(
    (cap: CapabilityKey, opts?: { zimId?: string }): CapabilityCheckResult => {
      // Day-31 Field Guarantee: Read, Edit, Plain Note, and Export are ALWAYS allowed
      if (
        cap === 'read_offline' ||
        cap === 'plain_note' ||
        cap === 'edit_note' ||
        cap === 'export_notes'
      ) {
        return { allowed: true };
      }

      if (cap === 'rich_annotation') {
        if (isProActive) return { allowed: true };
        const arch = opts?.zimId ? archives.find((a) => a.id === opts.zimId) : undefined;
        if (arch?.isStarterPack) return { allowed: true };
        if (richTasteTestUsed < entitlement.richTasteTestLimit) {
          return { allowed: true };
        }
        return {
          allowed: false,
          reason: `The ${entitlement.richTasteTestLimit} free voice, sketch and photo notes are used. More are part of Pro Lite.`,
        };
      }

      if (cap === 'zim_author') {
        // Sellable only when the store answered with something to buy: a build
        // with no store key, a direct install without Play, or a store that
        // cannot be reached keeps the editor open instead of locking it.
        if (canAuthor(isProActive, purchasesAvailable && billingPackages.length > 0)) return { allowed: true };
        return { allowed: false, reason: 'Editing articles and writing ZIMs is part of Pro Lite.' };
      }

      if (!isProActive) {
        const label =
          cap === 'dyndon'
            ? 'Shrinking ZIMs with DynDon'
            : 'This pack';
        return {
          allowed: false,
          reason: `${label} is part of Pro Lite.`,
        };
      }

      return { allowed: true };
    },
    [archives, billingPackages.length, entitlement, isGraceExpired, isProActive, purchasesAvailable, richTasteTestUsed]
  );

  const applySyncedEntitlement = useCallback((result: EntitlementSync) => {
    if (!result.verified || !result.tier) return;
    const nowIso = result.verifiedAtIso || new Date().toISOString();
    const fallbackGrace = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    setEntitlement((prev) => ({
      ...prev,
      tier: result.tier!,
      provider: result.provider ?? (result.tier === 'free' ? 'free' : 'revenuecat_web'),
      verifiedAtIso: nowIso,
      graceExpiresAtIso: result.graceExpiresAtIso || fallbackGrace,
      productId: result.productId ?? null,
      entitlementId: result.entitlementId ?? null,
      store: result.store ?? null,
      managementUrl: result.managementUrl ?? prev.managementUrl ?? null,
      willRenew: Boolean(result.willRenew),
      isSandbox: Boolean(result.isSandbox),
      subscriptionExpiresAtIso: result.subscriptionExpiresAtIso ?? null,
      offlineLease: result.offlineLease ?? prev.offlineLease ?? null,
    }));
  }, []);

  const refreshBillingOfferings = useCallback(async () => {
    setBillingLoading(true);
    setBillingError(null);
    try {
      const [cfg, loaded] = await Promise.all([
        loadBillingConfig(),
        platform.billing.offerings(entitlement.appUserId),
      ]);
      setBillingConfig(cfg);
      setBillingPackages(loaded.packages.map(toPackageOption));
      setHasDashboardPaywall(loaded.hasHostedPaywall);
      if (loaded.error) setBillingError(loaded.error);
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'The plans did not load. Check your connection and open this again.');
    } finally {
      setBillingLoading(false);
    }
  }, [entitlement.appUserId]);

  // Boot-time RevenueCat runtime discovery & quiet background entitlement sync
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    async function initBilling() {
      const cfg = await loadBillingConfig();
      if (cancelled) return;
      setBillingConfig(cfg);

      if (cfg.buyingEnabled) {
        const [offeringsRes, syncRes] = await Promise.all([
          platform.billing.offerings(entitlement.appUserId),
          platform.billing.syncEntitlement(entitlement.appUserId),
        ]);
        if (cancelled) return;
        setBillingPackages(offeringsRes.packages.map(toPackageOption));
        setHasDashboardPaywall(offeringsRes.hasHostedPaywall);
        if (offeringsRes.error) setBillingError(offeringsRes.error);
        if (syncRes.verified) {
          applySyncedEntitlement(syncRes);
        }
      }
    }

    initBilling().catch(() => {
      // Offline boot: keep cached entitlement & 30-day offline grace lease intact
    });

    return () => {
      cancelled = true;
    };
  }, [hydrated, entitlement.appUserId, applySyncedEntitlement]);

  const purchaseBillingPackage = useCallback(
    async (
      pkg: BillingPackageOption,
      customerEmail?: string
    ): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> => {
      setBillingLoading(true);
      setBillingError(null);
      try {
        if (billingConfig?.buyingEnabled) {
          const outcome = await platform.billing.purchase(
            entitlement.appUserId,
            pkg.identifier,
            customerEmail
          );
          if (!outcome.ok) {
            if (outcome.cancelled) {
              showToast('Nothing was bought.');
            } else {
              setBillingError(outcome.error);
              showToast(outcome.error);
            }
            return outcome;
          }

          applySyncedEntitlement(outcome.result);
          closeUpgradeModal();
          showToast(
            'Pro Lite is on. It works offline for 30 days at a stretch, then checks in when you have signal.'
          );
          return { ok: true };
        }

        // No store is connected to this build, so nothing is sold and nothing is unlocked.
        const offMsg = BILLING_OFF_MESSAGE;
        setBillingError(offMsg);
        showToast(offMsg);
        return { ok: false, error: offMsg };
      } finally {
        setBillingLoading(false);
      }
    },
    [
      applySyncedEntitlement,
      billingConfig?.buyingEnabled,
      closeUpgradeModal,
      entitlement.appUserId,
      showToast,
    ]
  );

  const launchNativePaywall = useCallback(
    async (
      htmlTarget?: HTMLElement,
      customerEmail?: string
    ): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> => {
      setBillingLoading(true);
      setBillingError(null);
      try {
        if (!platform.shell.presentNativePaywall) {
          setBillingError(BILLING_OFF_MESSAGE);
          showToast(BILLING_OFF_MESSAGE);
          return { ok: false, error: BILLING_OFF_MESSAGE };
        }
        const outcome = await platform.shell.presentNativePaywall(entitlement.appUserId, {
          htmlTarget,
          customerEmail,
        });
        if (!outcome.ok) {
          if (!outcome.cancelled) {
            setBillingError(outcome.error);
            showToast(outcome.error);
          }
          return outcome;
        }
        applySyncedEntitlement(outcome.result);
        closeUpgradeModal();
        showToast('Pro Lite is on.');
        return { ok: true };
      } finally {
        setBillingLoading(false);
      }
    },
    [applySyncedEntitlement, closeUpgradeModal, entitlement.appUserId, showToast]
  );

  const trackPaywallViewed = useCallback(
    (placement?: PaywallPlacement) => {
      if (!billingConfig?.buyingEnabled) return;
      platform.billing.trackPaywallShown?.(entitlement.appUserId, placement ?? upgradeModalPlacement);
    },
    [
      billingConfig?.buyingEnabled,
      entitlement.appUserId,
      upgradeModalPlacement,
    ]
  );

  const linkBillingAccountId = useCallback(
    async (newAppUserId: string): Promise<{ ok: boolean; error?: string }> => {
      const trimmed = newAppUserId.trim();
      setBillingLoading(true);
      setBillingError(null);
      try {
        const res = await platform.billing.identify(trimmed);
        if (!res.ok && res.error && res.mode !== 'offline') {
          setBillingError(res.error);
          return { ok: false, error: res.error };
        }

        setEntitlement((prev) => ({
          ...prev,
          appUserId: trimmed,
        }));

        if (res.verified) {
          applySyncedEntitlement(res);
          const hasPro = res.tier && res.tier !== 'free';
          showToast(
            hasPro
              ? `Signed in as "${trimmed}". Pro Lite is on.`
              : `Signed in as "${trimmed}", on the free plan.`
          );
        } else {
          showToast(`Signed in as "${trimmed}".`);
        }

        return { ok: true };
      } finally {
        setBillingLoading(false);
      }
    },
    [applySyncedEntitlement, showToast]
  );

  const downgradeToFree = useCallback(() => {
    setEntitlement((prev) => createDefaultEntitlement(prev.appUserId));
    showToast('Back on the free plan. Your ZIMs and notes stay on this device.');
  }, [showToast]);

  const restorePurchases = useCallback(async (): Promise<{
    ok: boolean;
    active: boolean;
    message: string;
  }> => {
    setBillingLoading(true);
    setBillingError(null);
    try {
      const cfg = billingConfig ?? (await loadBillingConfig());
      setBillingConfig(cfg);

      if (cfg.buyingEnabled) {
        const res = await platform.billing.restore(entitlement.appUserId);
        if (!res.ok) {
          const errMsg = res.error || 'The store did not answer, so your plan stays as it was. Nothing was charged.';
          setBillingError(errMsg);
          showToast(errMsg);
          return { ok: false, active: isProActive, message: errMsg };
        }

        if (res.verified) {
          applySyncedEntitlement(res);
          const active = Boolean(res.tier && res.tier !== 'free');
          const msg = active
            ? 'Found your Pro Lite plan. It is active on this device.'
            : 'No Pro Lite plan was found for this sign-in.';
          if (active) closeUpgradeModal();
          showToast(msg);
          return { ok: true, active, message: msg };
        }
      }

      // Nothing could be checked, so the plan stays exactly as it was.
      const msg = BILLING_OFF_MESSAGE;
      showToast(msg);
      return { ok: false, active: isProActive, message: msg };
    } finally {
      setBillingLoading(false);
    }
  }, [
    applySyncedEntitlement,
    billingConfig,
    closeUpgradeModal,
    entitlement.appUserId,
    isProActive,
    showToast,
  ]);

  const refreshGraceLeaseOnline = useCallback(async () => {
    setBillingLoading(true);
    try {
      const cfg = billingConfig ?? (await loadBillingConfig());
      if (cfg.buyingEnabled) {
        const res = await platform.billing.syncEntitlement(entitlement.appUserId);
        if (res.ok && res.verified) {
          applySyncedEntitlement(res);
          showToast('Plan checked. Your 30 days of offline use start again from today.');
          return;
        }
      }
      showToast('Could not reach the store to check your plan. It stays as it is; try again when you have signal.');
    } finally {
      setBillingLoading(false);
    }
  }, [applySyncedEntitlement, billingConfig, entitlement.appUserId, showToast]);

  // Anchor resolution across original & DynDon-resized editions
  const resolveNoteAnchor = useCallback(
    (note: AnchoredNote): NoteAnchorResolution => {
      const exactArt = articles.find((a) => a.id === note.articleId);
      if (exactArt) {
        const exactBlock = exactArt.blocks.find(
          (b) =>
            b.semanticAnchor === note.semanticAnchor ||
            (note.anchorFingerprint && b.anchorFingerprint === note.anchorFingerprint)
        );
        if (exactBlock) {
          return {
            status: 'resolved',
            targetArticleId: exactArt.id,
            targetAnchor: exactBlock.semanticAnchor,
            targetZimId: exactArt.zimId,
          };
        }
      }

      // A ZIM the shell keeps hands over one article at a time: the passage is there, only not read yet.
      if (!exactArt?.blocks.length && archives.some((a) => a.id === note.zimId && a.keptBy === 'shell')) {
        return {
          status: 'resolved',
          targetArticleId: note.articleId,
          targetAnchor: note.semanticAnchor,
          targetZimId: note.zimId,
        };
      }

      // Check whether the passage survived inside a DynDon-resized/excerpted ZIM via fingerprint or anchor suffix
      const anchorSuffix = note.semanticAnchor.split('::').pop();
      for (const art of articles) {
        const matchBlock = art.blocks.find(
          (b) =>
            b.semanticAnchor === note.semanticAnchor ||
            (note.anchorFingerprint && b.anchorFingerprint === note.anchorFingerprint) ||
            (anchorSuffix && b.semanticAnchor.endsWith(`::${anchorSuffix}`))
        );
        if (matchBlock) {
          return {
            status: 'relocated',
            targetArticleId: art.id,
            targetAnchor: matchBlock.semanticAnchor,
            targetZimId: art.zimId,
          };
        }
      }

      return { status: 'excluded' };
    },
    [archives, articles]
  );

  const navigate = useCallback(
    (nextRoute: RouteId, opts?: NavigateOptions) => {
      // The search screen starts from what it was handed, and from nothing when opened plainly.
      if (nextRoute === 'R04') setSearchPreset(opts?.search ?? null);
      if (nextRoute === 'R05' && (opts?.zimId || opts?.articleId)) {
        // Any article opened by name leaves the start page; only an explicit start shows it. Going
        // back to the Reader with nothing named leaves it as it was.
        const startBook = opts.start && opts.zimId ? archives.find((a) => a.id === opts.zimId) : undefined;
        // A ZIM opened this instant is not in the list yet: it starts on its list unless a page is named.
        const justOpened = Boolean(opts.start && opts.zimId && !opts.articleId && !startBook);
        setReaderStartZimId(
          justOpened
            ? opts.zimId!
            : startBook && !opts.articleId && !startBook.mainArticleId && startBook.keptBy !== 'shell'
              ? startBook.id
              : ''
        );
      }
      if (opts?.zimId) {
        setActiveZimId(opts.zimId);
        const matchingArticles = articles.filter((a) => a.zimId === opts.zimId);
        const book = opts.start ? archives.find((a) => a.id === opts.zimId) : undefined;
        if (opts.articleId) {
          setActiveArticleId(opts.articleId);
        } else if (book?.mainArticleId) {
          setActiveArticleId(book.mainArticleId);
        } else if (book?.keptBy === 'shell') {
          // The shell names the main page when the ZIM is opened; the effect below fetches it.
          setActiveArticleId('');
        } else if (
          matchingArticles.length > 0 &&
          !matchingArticles.some((a) => a.id === activeArticleId)
        ) {
          setActiveArticleId(matchingArticles[0].id);
        }
        setArchives((prev) =>
          prev.map((a) =>
            a.id === opts.zimId
              ? { ...a, lastOpenedLabel: 'Opened just now', lastOpenedRank: 0 }
              : { ...a, lastOpenedRank: a.lastOpenedRank + 1 }
          )
        );
      } else if (opts?.articleId) {
        const targetArt = articles.find((a) => a.id === opts.articleId);
        if (targetArt) {
          setActiveZimId(targetArt.zimId);
          setActiveArticleId(targetArt.id);
        }
      }

      if (opts?.articleId) {
        setHistoryArticleIds((prev) => [
          opts.articleId!,
          ...prev.filter((id) => id !== opts.articleId),
        ]);
      }

      if (opts?.semanticAnchor) {
        setPendingScrollAnchor(opts.semanticAnchor);
      }
      if (opts?.focusNoteId) {
        setPendingFocusNoteId(opts.focusNoteId);
      }

      setMobileMenuOpen(false);
      setRoute(nextRoute);
      // Mirror screen changes into history so the system back button (Android
      // back gesture, browser back) steps back through screens instead of
      // leaving the app.
      if (typeof window !== 'undefined' && window.history.state?.enzimeRoute !== nextRoute) {
        window.history.pushState({ enzimeRoute: nextRoute }, '');
      }
      if (!opts?.semanticAnchor && !opts?.focusNoteId) {
        window.scrollTo({ top: 0, behavior: 'auto' });
      }
    },
    [articles, archives, activeArticleId]
  );
  navigateRef.current = navigate;

  useEffect(() => {
    if (typeof window === 'undefined') return;
    if (!window.history.state?.enzimeRoute) {
      window.history.replaceState({ enzimeRoute: 'X01' }, '');
    }
    const onPop = (event: PopStateEvent) => {
      const target = (event.state as { enzimeRoute?: RouteId } | null)?.enzimeRoute;
      setMobileMenuOpen(false);
      setRoute(target ?? 'X01');
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  }, []);

  const toggleLibrarySelectZim = useCallback((zimId: string) => {
    setLibrarySelectedZims((prev) =>
      prev.includes(zimId) ? prev.filter((id) => id !== zimId) : [...prev, zimId]
    );
  }, []);

  const toggleDyndonSourceZim = useCallback((zimId: string) => {
    setDyndonSourceZims((prev) =>
      prev.includes(zimId) ? prev.filter((id) => id !== zimId) : [...prev, zimId]
    );
  }, []);

  // Books the shell keeps: list them beside the books this view holds itself.
  const refreshShellBooks = useCallback(async (): Promise<ZimArchive[]> => {
    if (!platform.library.keepsBooks) return [];
    const books = (await platform.library.list()).map(shellBookToArchive);
    const ids = new Set(books.map((b) => b.id));
    // The set of ZIMs may have changed (a larger edition downloaded, one removed): a page that
    // would not open before may open now, so nothing stays hidden from search on old evidence.
    setUnopenableArticleIds((prev) => (prev.length ? [] : prev));
    setArchives((prev) => {
      const known = new Map(prev.map((a) => [a.id, a] as const));
      const merged = books.map((b) => {
        const before = known.get(b.id);
        return before
          ? { ...b, mainArticleId: before.mainArticleId, lastOpenedLabel: before.lastOpenedLabel, lastOpenedRank: before.lastOpenedRank }
          : b;
      });
      return [...prev.filter((a) => a.keptBy !== 'shell' && !ids.has(a.id)), ...merged];
    });
    setArticles((prev) => prev.filter((a) => !a.fromShell || ids.has(a.zimId)));
    return books;
  }, []);

  useEffect(() => {
    if (!hydrated) return;
    refreshShellBooks().catch((err: unknown) => {
      showToast(err instanceof Error ? err.message : 'The list of downloaded ZIMs did not load.');
    });
  }, [hydrated, refreshShellBooks, showToast]);

  // A shell-kept book hands over one article at a time: fetch the one being opened.
  useEffect(() => {
    if (!hydrated || !platform.library.keepsBooks) return;
    const book = archives.find((a) => a.id === activeZimId);
    if (!book || book.keptBy !== 'shell') return;
    const current = articles.find((a) => a.id === activeArticleId && a.zimId === book.id);
    if (current && current.blocks.length > 0) return;
    // A page asked for by its id opens even when it is not in the list: the id holds its key.
    const prefix = `${book.id}::`;
    const namedKey = current?.slug ?? (activeArticleId.startsWith(prefix) ? activeArticleId.slice(prefix.length) : '');
    const attempt = `${book.id}::${namedKey}`;
    if (shellLoadAttempt.current === attempt) return;
    shellLoadAttempt.current = attempt;
    let cancelled = false;
    (async () => {
      let key: string | undefined = namedKey || undefined;
      let mainKey: string | undefined;
      if (!key) {
        const opened = await platform.library.open(book.id);
        mainKey = opened.mainArticleKey ?? undefined;
        key = mainKey;
      }
      if (!key) {
        // The ZIM names no main page: show the start page, which has search.
        if (!cancelled) setReaderStartZimId(book.id);
        // Asked again the next time this ZIM is opened from its start.
        shellLoadAttempt.current = '';
        return;
      }
      const got = await platform.library.article(book.id, key);
      if (cancelled) return;
      const loaded = shellArticleToZimArticle(book, got.articleKey, got.title, got.html);
      const isMain = mainKey === key || book.mainArticleId === loaded.id;
      if (isMain) {
        // Match each link on the main page to the key the shell resolved for it.
        const byName = new Map<string, string>();
        // Read from this page's own folder first, so `../topic` and `topic` stay two different links.
        const byHere = new Map<string, string>();
        for (const [href, k] of Object.entries(got.linkByHref ?? {})) {
          const here = zimLinkTarget(href, got.articleKey);
          if (here && !byHere.has(here)) byHere.set(here, k);
          const written = zimLinkTarget(href);
          if (written && !byName.has(written)) byName.set(written, k);
        }
        // Where the shell gave no address for a link, fall back to matching on the key's own name.
        const byKeyName = (name: string, k: string) => {
          if (!byName.has(name)) byName.set(name, k);
        };
        for (const k of got.links) {
          byKeyName(k, k);
          byKeyName(k.replace(/^[AC]\//, ''), k);
          byKeyName(k.slice(k.lastIndexOf('/') + 1), k);
        }
        loaded.links = extractArticleLinks(got.html, (target, href) => {
          // The key the shell gave for this very link comes first; the rest are fallbacks.
          // A link that is only `?query` or `#part` stays on this page.
          if (!href.trim().replace(/[#?].*$/, '')) return null;
          const exact = got.linkByHref && Object.hasOwn(got.linkByHref, href) ? got.linkByHref[href] : undefined;
          // The shell reads every link as written, from the top of namespace A. A link with no
          // namespace is read from this page's own namespace and folder instead, with %20 and the
          // like turned back into the characters they stand for, as a browser would.
          const fromFolder =
            !/^(?:[A-Z]\/|\/)/.test(href.trim()) &&
            target === zimLinkTarget(href, got.articleKey)
              ? target
              : undefined;
          // The adapter has already read this very link from where the page really is, so its key
          // comes first; the folder reading here only covers a link the adapter gave no key.
          const k =
            (typeof exact === 'string' ? exact : undefined) ??
            fromFolder ??
            byHere.get(target) ??
            byName.get(target) ??
            byName.get(target.replace(/^[AC]\//, '')) ??
            byName.get(target.slice(target.lastIndexOf('/') + 1));
          return k && k !== got.articleKey ? { articleId: `${book.id}::${k}`, title: titleFromArticleKey(k) } : null;
        }, got.articleKey);
        if (book.mainArticleId !== loaded.id) {
          setArchives((prev) => prev.map((a) => (a.id === book.id ? { ...a, mainArticleId: loaded.id } : a)));
        }
      }
      // Every button on the main page needs an entry to open, under the very key the button uses.
      const prefix = `${book.id}::`;
      const buttonKeys = (loaded.links ?? [])
        .filter((l) => l.articleId.startsWith(prefix))
        .map((l) => l.articleId.slice(prefix.length));
      const stubs = [...new Set([...buttonKeys, ...got.links])].slice(0, 400).map((k) => shellArticleStub(book, k));
      setArticles((prev) => {
        const have = new Set(prev.map((a) => a.id));
        const kept = have.has(loaded.id)
          ? prev.map((a) => (a.id === loaded.id ? loaded : a))
          : [loaded, ...prev];
        return [...kept, ...stubs.filter((st) => !have.has(st.id) && st.id !== loaded.id)];
      });
      setActiveArticleId(loaded.id);
      shellLoadAttempt.current = '';
    })().catch(async () => {
      if (cancelled) return;
      // A page that cannot open never ends on an error: it lands somewhere useful instead.
      if (!namedKey) {
        // The ZIM's own first page did not open: show the start page, which has search.
        // Asked again the next time this ZIM is opened, so that opening it again lands here too.
        shellLoadAttempt.current = '';
        setReaderStartZimId(book.id);
        return;
      }
      const failedId = `${book.id}::${namedKey}`;
      setUnopenableArticleIds((prev) => (prev.includes(failedId) ? prev : [...prev, failedId]));
      const wanted = current?.title || titleFromArticleKey(namedKey);
      // Back in the Reader, this ZIM shows its first page again, not the page that would not open.
      const backTo = book.mainArticleId && book.mainArticleId !== failedId ? book.mainArticleId : '';
      let same: { articleKey: string; title: string } | undefined;
      try {
        const page = await platform.library.searchTitles(book.id, wanted.slice(0, 120), 0, 20);
        const exact = page.items.filter(
          (h) =>
            h.articleKey !== namedKey &&
            !unopenableRef.current.includes(`${book.id}::${h.articleKey}`) && h.title.trim().toLowerCase() === wanted.trim().toLowerCase()
        );
        // Only an article of exactly this title, and only when there is just one, is opened unasked.
        if (exact.length === 1 && shellFallbackFrom.current !== failedId) same = exact[0];
      } catch {
        // No title search: the search screen below still opens.
      }
      if (cancelled) return;
      shellLoadAttempt.current = '';
      if (same) {
        // One try only: if this one fails too, it goes to search.
        shellFallbackFrom.current = `${book.id}::${same.articleKey}`;
        const stub = shellArticleStub(book, same.articleKey);
        setArticles((prev) => {
          const rest = prev.filter((a) => a.id !== failedId);
          return rest.some((a) => a.id === stub.id) ? rest : [stub, ...rest];
        });
        setHistoryArticleIds((prev) => prev.filter((id) => id !== failedId));
        setActiveArticleId(stub.id);
        return;
      }
      shellFallbackFrom.current = '';
      // With no first page in hand the loader fetches it next, or shows the start page if there is none.
      setActiveArticleId(backTo);
      // The page that would not open is taken off the lists, so search does not offer it back.
      setArticles((prev) => prev.filter((a) => a.id !== failedId));
      setHistoryArticleIds((prev) => prev.filter((id) => id !== failedId));
      navigateRef.current('R04', {
        search: { query: wanted.slice(0, 120), zimId: book.id, titlesOnly: true, includeNotes: false },
      });
      showToast(`"${wanted}" is not a page in this ZIM. Here is what comes closest.`);
    });
    return () => {
      cancelled = true;
    };
  }, [hydrated, archives, articles, activeZimId, activeArticleId, showToast]);

  const openShellTitle = useCallback(
    (zimId: string, articleKey: string) => {
      const book = archives.find((a) => a.id === zimId);
      if (!book) return;
      const stub = shellArticleStub(book, articleKey);
      setArticles((prev) => (prev.some((a) => a.id === stub.id) ? prev : [stub, ...prev]));
      navigate('R05', { zimId, articleId: stub.id });
    },
    [archives, navigate]
  );

  // Real binary .zim import from local file picker (supports both small packs in IndexedDB and multi-GiB Wikipedia files via zero-copy Blob.slice())
  const importLocalZimFile = useCallback(
    async (file: File): Promise<{ ok: boolean; error?: string; zimId?: string; mainArticleId?: string }> => {
      try {
        if (file.name.endsWith('.crdownload') || file.name.endsWith('.part')) {
          const msg =
            'This file is still downloading. Open it once the download finishes.';
          showToast(msg);
          return { ok: false, error: msg };
        }

        const IDB_FULL_COPY_LIMIT = 128 * 1024 * 1024; // 128 MiB
        let archive: ZimArchive;
        let parsedArticles: ZimArticle[];
        let mountedZeroCopy = false;

        if (file.size > IDB_FULL_COPY_LIMIT) {
          // Zero-copy random-access mount using small Blob.slice() reads — avoids Chromium's 2 GiB ArrayBuffer NotReadableError
          const res = await importZimBlob(file.name, file, {
            sourceCatalog: 'local',
            statusBadge: 'VERIFIED',
            retentionPercent: 100,
          });
          archive = res.archive;
          parsedArticles = res.articles;
          mountedZeroCopy = true;
        } else {
          try {
            const arrayBuffer = await file.arrayBuffer();
            const bytes = new Uint8Array(arrayBuffer);
            const res = await importZimBytes(file.name, bytes, {
              sourceCatalog: 'local',
              statusBadge: 'VERIFIED',
              retentionPercent: 100,
            });
            archive = res.archive;
            parsedArticles = res.articles;
            await platform.books.save(archive.id, bytes);
          } catch (innerErr) {
            // Fallback to zero-copy sliced reading if full arrayBuffer allocation failed
            const res = await importZimBlob(file.name, file, {
              sourceCatalog: 'local',
              statusBadge: 'VERIFIED',
              retentionPercent: 100,
            });
            archive = res.archive;
            parsedArticles = res.articles;
            mountedZeroCopy = true;
            void innerErr;
          }
        }

        setArchives((prev) => [archive, ...prev.filter((z) => z.id !== archive.id)]);
        setArticles((prev) => [
          ...parsedArticles,
          ...prev.filter((a) => a.zimId !== archive.id),
        ]);
        setDyndonSourceZims((prev) =>
          prev.includes(archive.id) ? prev : [...prev, archive.id]
        );
        // Native apps keep a big book in the shared folder too, passed in pieces.
        if (mountedZeroCopy && platform.books.saveFile) {
          platform.books.saveFile(archive.id, file).catch((err: unknown) => {
            console.error('Shared book save error:', err);
            showToast(`${archive.title} is open, but it could not be kept in the shared folder. ${err instanceof Error ? err.message : ''}`.trim());
          });
        }
        showToast(
          mountedZeroCopy
            ? `${archive.title} is open (${formatBytes(archive.sizeBytes)})`
            : `${archive.title} is open (${formatBytes(archive.sizeBytes)}, ${parsedArticles.length} articles)`
        );
        return { ok: true, zimId: archive.id, mainArticleId: archive.mainArticleId };
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'That file is not an offline ZIM (.zim).';
        const isNotReadable =
          rawMsg.toLowerCase().includes('could not be read') ||
          (err instanceof DOMException && err.name === 'NotReadableError');
        const msg = isNotReadable
          ? `Browser could not read "${file.name}" (${formatBytes(file.size)}). If your browser is still finishing the download or moved the file, wait until complete and pick it again.`
          : rawMsg;
        showToast(`That ZIM did not open. ${msg}`);
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  // Real streaming binary download + SHA-256 verification from EnZIME Library or Kiwix Library
  const downloadCatalogZim = useCallback(
    async (
      item: CatalogCollection,
      onProgress?: (progress: { receivedBytes: number; totalBytes: number; pct: number }) => void,
      options?: CatalogDownloadChoice
    ): Promise<{ ok: boolean; error?: string; zimId?: string; savedToDisk?: boolean }> => {
      if (item.tier === 'pro_lite') {
        const check = canUseCapability('pro_catalog');
        if (!check.allowed) {
          openUpgradeModal(check.reason, { placement: 'catalog_pro_pack' });
          return { ok: false, error: check.reason };
        }
      }

      try {
        const wasCut = Boolean(options?.cutToSize);
        const res = await platform.catalog.download(item, { ...options, onProgress });
        if (!res.ok) return { ok: false, error: res.error };
        const got = res.value;

        if (got.savedToDisk || !got.zimId) {
          showToast(
            wasCut
              ? `Downloading ${item.title}, cut to ${formatBytes(item.sizeBytes)}. When it finishes, use Open downloaded ZIM.`
              : `Downloading ${item.title} (${formatBytes(item.sizeBytes)}). When it finishes, use Open downloaded ZIM.`
          );
          return { ok: true, savedToDisk: true };
        }

        if (got.keptBy === 'shell') {
          const books = await refreshShellBooks();
          const book = books.find((b) => b.id === got.zimId);
          setDyndonSourceZims((prev) => (prev.includes(got.zimId!) ? prev : [...prev, got.zimId!]));
          showToast(
            book
              ? `${book.title} is in your Library (${formatBytes(book.sizeBytes)})`
              : `${item.title} is in your Library`
          );
          return { ok: true, zimId: got.zimId };
        }

        const bytes = await platform.books.read(got.zimId);
        if (!bytes) {
          return { ok: false, error: 'The download finished but the ZIM file is not on this device. Download it again.' };
        }
        const { archive, articles: parsedArticles } = await importZimBytes(item.filename, bytes, {
          sourceCatalog: item.source,
          statusBadge: wasCut ? 'DYNDON SCALED' : 'VERIFIED',
          retentionPercent: got.keptPct ?? 100,
        });
        if (archive.id !== got.zimId) {
          await platform.books.save(archive.id, bytes);
          await platform.books.remove(got.zimId);
        }

        setArchives((prev) => [archive, ...prev.filter((z) => z.id !== archive.id)]);
        setArticles((prev) => [
          ...parsedArticles,
          ...prev.filter((a) => a.zimId !== archive.id),
        ]);
        setDyndonSourceZims((prev) =>
          prev.includes(archive.id) ? prev : [...prev, archive.id]
        );
        showToast(
          wasCut
            ? `${archive.title} is in your Library, cut to ${formatBytes(archive.sizeBytes)}`
            : `${archive.title} is in your Library (${formatBytes(archive.sizeBytes)})`
        );
        return { ok: true, zimId: archive.id };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'The connection dropped during the download.';
        return { ok: false, error: msg };
      }
    },
    [canUseCapability, openUpgradeModal, refreshShellBooks, showToast]
  );

  // Real SHA-256 + ZIM binary header re-verification against IndexedDB blob
  const verifyArchiveIntegrity = useCallback(
    async (zimId: string): Promise<{ ok: boolean; sha256?: string; detail: string }> => {
      const target = archives.find((a) => a.id === zimId);
      if (target?.keptBy === 'shell') {
        // A catalogue book is read by the shell. What can be checked here is that it
        // opens and its first page reads; say exactly that and claim nothing more.
        try {
          const opened = await platform.library.open(zimId);
          if (opened.mainArticleKey) await platform.library.article(zimId, opened.mainArticleKey);
          return {
            ok: true,
            detail: 'It opens and its first page reads. A full fingerprint check is not available for catalogue ZIMs in this version.',
          };
        } catch (err) {
          if (err instanceof NotAPageError) {
            // The file is fine; its first entry is just not text. Downloading it again would not help.
            return {
              ok: true,
              detail: 'It opens. Its first page is not text, so this ZIM starts on its search page.',
            };
          }
          return { ok: false, detail: 'The ZIM did not open. Remove it and download it again.' };
        }
      }
      const blob = await platform.books.read(zimId);
      if (!target || !blob) {
        return {
          ok: false,
          detail: 'The ZIM file is no longer on this device.',
        };
      }
      try {
        const [sha256, parsed] = await Promise.all([
          computeSha256Hex(blob),
          Promise.resolve(parseZimBinary(blob)),
        ]);
        const matches = !target.checksumSha256 || target.checksumSha256 === sha256;
        if (!matches) {
          return {
            ok: false,
            sha256,
            detail: `The file has changed since it was saved (fingerprint ${sha256.slice(0, 12)}, expected ${target.checksumSha256.slice(0, 12)}).`,
          };
        }
        setArchives((prev) =>
          prev.map((a) =>
            a.id === zimId
              ? {
                  ...a,
                  checksumSha256: sha256,
                  verifiedAt: new Date().toISOString(),
                  compressionSummary: parsed.compressionSummary,
                }
              : a
          )
        );
        return {
          ok: true,
          sha256,
          detail: `${formatBytes(blob.length)}, ${parsed.header.entryCount} entries, fingerprint matches.`,
        };
      } catch (err) {
        return {
          ok: false,
          detail: err instanceof Error ? err.message : 'That file is damaged at the start, so it cannot be opened.',
        };
      }
    },
    [archives]
  );

  // Real binary DynDon Resize / Excerpt / Stitch with exact byte recovery & anchor survival check
  const saveEditedZim = useCallback(
    async (params: {
      mode: 'edit' | 'new';
      sourceZimId?: string;
      zimTitle: string;
      license?: string;
      article: EditedArticle;
    }): Promise<{ ok: boolean; zimId?: string; articleId?: string; error?: string }> => {
      try {
        const source = params.mode === 'edit' ? archives.find((a) => a.id === params.sourceZimId) : undefined;
        if (params.mode === 'edit' && !source) throw new Error('The ZIM being edited is no longer on this device.');
        const sourceArticles = source ? articles.filter((a) => a.zimId === source.id) : [];
        // A ZIM whose articles are all in the app is copied whole with the edit;
        // a large one read from disk gets a companion ZIM with the edited articles.
        const wholeCopy = Boolean(source) && sourceArticles.length > 0 && !sourceArticles.some((a) => a.fromShell);
        const built = buildEditedZim({
          mode: params.mode === 'new' ? 'new' : wholeCopy ? 'copy' : 'companion',
          title: params.zimTitle,
          description: source
            ? wholeCopy
              ? `${source.title}, edited with ${APP.shortName}.`
              : `Edited articles from ${source.title}.`
            : `Written with ${APP.shortName}.`,
          language: source?.language || 'en',
          creator: APP.publisher,
          license: params.license ?? source?.license,
          attribution: source?.attribution,
          derivedFrom: source?.filename,
          sourceArticles: wholeCopy
            ? sourceArticles.map((a) => ({
                slug: a.slug || a.id.split('::').pop() || a.id,
                title: a.title,
                domain: a.domain,
                topic: a.topic,
                kicker: a.kicker,
                html: blocksToHtml(a.blocks),
              }))
            : undefined,
          edited: [params.article],
          now: new Date(),
        });
        const { archive: newArchive, articles: newArticles } = await importZimBytes(built.filename, built.bytes, {
          sourceCatalog: 'editor',
          statusBadge: 'EDITED',
        });
        await platform.books.save(newArchive.id, built.bytes);
        // Reopen what was saved before calling it done.
        const back = await platform.books.read(newArchive.id);
        if (!back || back.length !== built.bytes.length) {
          throw new Error('The saved ZIM could not be read back. Nothing was changed in the original.');
        }
        setArchives((prev) => [newArchive, ...prev.filter((a) => a.id !== newArchive.id)]);
        setArticles((prev) => [...newArticles, ...prev.filter((a) => a.zimId !== newArchive.id)]);
        const opened = newArticles.find((a) => a.slug === params.article.slug) ?? newArticles[0];
        setActiveZimId(newArchive.id);
        setReaderStartZimId('');
        if (opened) setActiveArticleId(opened.id);
        showToast(`Saved as a new ZIM: ${newArchive.title}.`);
        return { ok: true, zimId: newArchive.id, articleId: opened?.id };
      } catch (err) {
        return { ok: false, error: err instanceof Error ? err.message : 'The ZIM was not saved.' };
      }
    },
    [archives, articles, showToast]
  );

  const applyDynDonSelection = useCallback(
    async (params: {
      mode: 'resize' | 'stitch' | 'excerpt';
      targetZimIds: string[];
      keepDomains: string[];
      keepTopicKeys: string[];
      topicRetentionMap?: Record<string, number>;
      distributionMode?: 'uniform' | 'weighted';
      customName?: string;
      replaceSources?: boolean;
      desiredLicense?: string;
      desiredAttribution?: string;
      isDeNovo?: boolean;
    }): Promise<DynDonRecoveryReport | null> => {
      const gate = canUseCapability('dyndon');
      if (!gate.allowed) {
        openUpgradeModal(gate.reason, {
          placement: params.mode === 'excerpt' ? 'excerpt_studio_upsell' : 'dyndon_planner',
        });
        return null;
      }

      const targetArchives = archives.filter((a) => params.targetZimIds.includes(a.id));
      const sourceArticles = articles.filter((a) => params.targetZimIds.includes(a.zimId));
      if (targetArchives.length === 0 || sourceArticles.length === 0) {
        showToast('Pick at least one ZIM that has articles in it.');
        return null;
      }

      const keepDomainSet = new Set(params.keepDomains);
      const keepTopicSet = new Set(params.keepTopicKeys);
      const beforeBytes = targetArchives.reduce((s, a) => s + a.sizeBytes, 0);

      const baseSlug = (
        params.customName ||
        (params.mode === 'resize' && targetArchives.length === 1
          ? targetArchives[0].filename.replace(/\.zim$/i, '') + '_dyndon'
          : `${params.mode}_field_edition_${new Date().toISOString().slice(0, 10).replace(/-/g, '')}`)
      )
        .toLowerCase()
        .replace(/[^a-z0-9_]+/g, '_')
        .replace(/^_+|_+$/g, '');

      const outputFilename = `${baseSlug || 'dyndon_edition'}.zim`;
      const outputTitle =
        params.customName?.trim() ||
        (params.mode === 'resize' && targetArchives.length === 1
          ? `${targetArchives[0].shortLabel} · DynDon (${keepDomainSet.size} domain${keepDomainSet.size === 1 ? '' : 's'})`
          : `DynDon ${params.mode === 'stitch' ? 'Stitched' : 'Excerpt'} · ${[...keepDomainSet].slice(0, 2).join(' + ')}`);

      // Resolve compatible ZIM license provenance (derivative remarking vs explicit de novo redistribution license)
      const licenseResolution = resolveDerivativeLicense(
        params.isDeNovo
          ? []
          : targetArchives.map((a) => ({
              id: a.id,
              title: a.title,
              filename: a.filename,
              license: a.license,
            }))
      );
      const effectiveLicense =
        params.isDeNovo && params.desiredLicense
          ? params.desiredLicense
          : licenseResolution.resolvedSpdx;
      const effectiveAttribution = params.desiredAttribution?.trim()
        ? params.isDeNovo
          ? params.desiredAttribution.trim()
          : `${params.desiredAttribution.trim()} · ${licenseResolution.attributionChain}`
        : licenseResolution.attributionChain || undefined;
      const effectiveDerivedFrom = params.isDeNovo
        ? undefined
        : licenseResolution.sourceLicenses
            .map((s) => `${s.zimId} [${s.rawLicense}]`)
            .join('; ');

      const { bytes, retainedArticles, excludedArticles } = repackZimBySelection({
        outputName: outputFilename,
        outputTitle,
        sourceArticles,
        keepDomains: keepDomainSet,
        keepTopicKeys: keepTopicSet,
        topicRetentionMap: params.topicRetentionMap,
        distributionMode: params.distributionMode,
        mediaDetailPolicy: preferences.mediaDetailPolicy,
        license: effectiveLicense,
        attribution: effectiveAttribution,
        derivedFrom: effectiveDerivedFrom,
      });

      if (retainedArticles.length === 0) {
        showToast('Keep at least one topic, or the smaller ZIM would be empty.');
        return null;
      }

      const retentionPct = Math.max(
        1,
        Math.min(100, Math.round((bytes.length / Math.max(1, beforeBytes)) * 100))
      );

      const { archive: newArchive, articles: newArticles } = await importZimBytes(
        outputFilename,
        bytes,
        {
          sourceCatalog: 'dyndon',
          statusBadge:
            params.mode === 'stitch'
              ? 'STITCHED'
              : params.mode === 'excerpt'
              ? 'CUSTOM EXCERPT'
              : 'DYNDON SCALED',
          retentionPercent: retentionPct,
          originalSizeBytes: beforeBytes,
        }
      );

      await platform.books.save(newArchive.id, bytes);

      // If replacing sources in-place during resize, remove old binary blobs so real storage is recovered
      const removeIds =
        params.mode === 'resize' && params.replaceSources !== false
          ? new Set(params.targetZimIds.filter((id) => id !== newArchive.id))
          : new Set<string>();

      for (const oldId of removeIds) {
        await platform.books.remove(oldId);
      }

      const nextArchives = [
        newArchive,
        ...archives.filter((a) => a.id !== newArchive.id && !removeIds.has(a.id)),
      ];
      const nextArticles = [
        ...newArticles,
        ...articles.filter((a) => a.zimId !== newArchive.id && !removeIds.has(a.zimId)),
      ];

      setArchives(nextArchives);
      setArticles(nextArticles);
      setActiveZimId(newArchive.id);
      setReaderStartZimId('');
      if (newArticles[0]) setActiveArticleId(newArticles[0].id);
      setDyndonSourceZims([newArchive.id]);

      // Measure note anchor survival against the resulting library
      let survivingNoteAnchors = 0;
      let excludedNoteAnchors = 0;
      for (const n of notes) {
        const suffix = n.semanticAnchor.split('::').pop();
        const found = nextArticles.some((art) =>
          art.blocks.some(
            (b) =>
              b.semanticAnchor === n.semanticAnchor ||
              (n.anchorFingerprint && b.anchorFingerprint === n.anchorFingerprint) ||
              (suffix && b.semanticAnchor.endsWith(`::${suffix}`))
          )
        );
        if (found) survivingNoteAnchors += 1;
        else excludedNoteAnchors += 1;
      }

      const report: DynDonRecoveryReport = {
        timestampIso: new Date().toISOString(),
        outputZimId: newArchive.id,
        mode: params.mode,
        distributionMode: params.distributionMode,
        beforeBytes,
        afterBytes: bytes.length,
        recoveredBytes: Math.max(0, beforeBytes - bytes.length),
        retainedDomains: [...new Set(retainedArticles.map((a) => a.domain))],
        retainedTopics: [...new Set(retainedArticles.map((a) => a.topic))],
        excludedTopics: [...new Set(excludedArticles.map((a) => a.topic))],
        retainedArticleCount: retainedArticles.length,
        excludedArticleCount: excludedArticles.length,
        survivingNoteAnchors,
        excludedNoteAnchors,
      };

      setLastDynDonReport(report);
      showToast(
        `Smaller ZIM saved (${formatBytes(bytes.length)}). ${formatBytes(report.recoveredBytes)} freed.`
      );
      return report;
    },
    [archives, articles, canUseCapability, notes, openUpgradeModal, preferences.mediaDetailPolicy, showToast]
  );

  const deleteArchive = useCallback(
    async (zimId: string) => {
      const target = archives.find((a) => a.id === zimId);
      if (target?.keptBy === 'shell') {
        try {
          await platform.library.remove(zimId);
        } catch (err) {
          showToast(err instanceof Error ? err.message : 'That ZIM was not removed.');
          return;
        }
      } else {
        await platform.books.remove(zimId);
      }
      setArchives((prev) => prev.filter((a) => a.id !== zimId));
      setArticles((prev) => prev.filter((a) => a.zimId !== zimId));
      setLibrarySelectedZims((prev) => prev.filter((id) => id !== zimId));
      setDyndonSourceZims((prev) => prev.filter((id) => id !== zimId));
      if (target) {
        showToast(
          `${target.title} removed, ${formatBytes(target.sizeBytes)} freed. Your notes on it are kept.`
        );
      }
    },
    [archives, showToast]
  );

  const toggleBookmark = useCallback(
    (articleId: string) => {
      setBookmarkedArticleIds((prev) => {
        const exists = prev.includes(articleId);
        const next = exists ? prev.filter((id) => id !== articleId) : [articleId, ...prev];
        showToast(exists ? 'Bookmark removed' : 'Bookmarked');
        return next;
      });
    },
    [showToast]
  );

  const addOrFocusNote = useCallback(
    (params: {
      articleId: string;
      semanticAnchor: string;
      semanticLabel: string;
      anchorFingerprint?: string;
      quoteText?: string;
      highlightColor?: 'yellow' | 'teal' | 'amber' | 'rose';
      kind: NoteCaptureKind;
      htmlContent?: string;
      isAiGenerated?: boolean;
      badges?: string[];
    }): string | null => {
      const article = articles.find((a) => a.id === params.articleId) ?? articles[0];
      if (!article) return null;

      if (isRichKind(params.kind)) {
        const gate = canUseCapability('rich_annotation', { zimId: article.zimId });
        if (!gate.allowed) {
          openUpgradeModal(gate.reason, { placement: 'reader_rich_notes' });
          return null;
        }
      }

      const normalizedQuote = params.quoteText?.trim();
      const existing = notes.find(
        (n) =>
          n.articleId === params.articleId &&
          n.semanticAnchor === params.semanticAnchor &&
          n.kind === params.kind &&
          Boolean(n.isAiGenerated) === Boolean(params.isAiGenerated) &&
          (normalizedQuote ? n.quoteText === normalizedQuote : !n.quoteText)
      );
      if (existing && !params.isAiGenerated) {
        return existing.id;
      }

      const badgeLabel =
        params.kind === 'type'
          ? 'Text'
          : params.kind === 'draw'
          ? 'Sketch'
          : params.kind === 'voice'
          ? 'Voice'
          : params.kind === 'video'
          ? 'Clip'
          : params.kind === 'snap'
          ? 'Photo'
          : 'Image';

      const targetBlock = article.blocks.find((b) => b.semanticAnchor === params.semanticAnchor);
      const fingerprint =
        params.anchorFingerprint ??
        targetBlock?.anchorFingerprint ??
        computePassageFingerprint(targetBlock?.content ?? params.semanticLabel);

      const newNote: AnchoredNote = {
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        zimId: article.zimId,
        articleId: article.id,
        articleTitle: article.title,
        semanticAnchor: params.semanticAnchor,
        semanticLabel: params.semanticLabel,
        anchorFingerprint: fingerprint,
        quoteText: normalizedQuote || undefined,
        highlightColor: params.highlightColor ?? 'yellow',
        badges: params.badges ?? [badgeLabel],
        kind: params.kind,
        isAiGenerated: params.isAiGenerated,
        htmlContent:
          params.htmlContent ??
          (params.kind === 'draw'
            ? 'Field diagram sketch anchored to passage.'
            : params.kind === 'voice'
            ? 'Voice memo anchored to passage — tap Record below.'
            : params.kind === 'snap' || params.kind === 'image'
            ? 'Photo / image attachment anchored to passage.'
            : ''),
        updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      };

      setNotes((prev) => [newNote, ...prev]);
      return newNote.id;
    },
    [articles, canUseCapability, notes, openUpgradeModal]
  );

  const updateNoteContent = useCallback((noteId: string, updates: Partial<AnchoredNote>) => {
    setNotes((prev) =>
      prev.map((n) =>
        n.id === noteId
          ? {
              ...n,
              ...updates,
              updatedAt: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
            }
          : n
      )
    );
  }, []);

  const deleteNote = useCallback(
    (noteId: string) => {
      setNotes((prev) => prev.filter((n) => n.id !== noteId));
      showToast('Note deleted');
    },
    [showToast]
  );

  // Annotation sidecar export in the mba.robin.annotations.v1 format
  const exportWorkspaceNotesJson = useCallback(() => {
    const payload = {
      format: 'mba.robin.annotations.v1',
      schema: 'enzime.notes.sidecar.v1',
      originApp: APP.namespace,
      exportedAt: new Date().toISOString(),
      archiveCount: archives.length,
      noteCount: notes.length,
      notes,
    };
    platform.exportFile
      .saveText(
        `mba-robin-annotations-${new Date().toISOString().slice(0, 10)}.annotations.json`,
        'application/json',
        JSON.stringify(payload, null, 2)
      )
      .then((res) => {
        if (!res.ok) showToast(res.error);
        else
          showToast(
            res.value.savedTo
              ? `${notes.length} notes saved to ${res.value.savedTo}`
              : `${notes.length} notes saved as a file`
          );
      })
      .catch(() => showToast('The notes file was not saved.'));
  }, [archives.length, notes, showToast]);

  /** Opens a passage, first listing its article when the shell keeps the ZIM and it was never opened. */
  const openPassage = useCallback(
    (at: { zimId: string; articleId: string; semanticAnchor?: string }, focusNoteId?: string): boolean => {
      if (!articles.some((a) => a.id === at.articleId)) {
        const book = archives.find((a) => a.id === at.zimId);
        if (book?.keptBy !== 'shell') return false;
        const stub = shellArticleStub(book, at.articleId.slice(book.id.length + 2));
        setArticles((prev) => (prev.some((a) => a.id === stub.id) ? prev : [stub, ...prev]));
      }
      navigate('R05', { zimId: at.zimId, articleId: at.articleId, semanticAnchor: at.semanticAnchor, focusNoteId });
      return true;
    },
    [archives, articles, navigate]
  );

  const openNote = useCallback(
    (noteId: string) => {
      const note = notes.find((n) => n.id === noteId);
      if (!note) {
        showToast('That note has been deleted.');
        return;
      }
      const at = resolveNoteAnchor(note);
      if (at.status === 'excluded') {
        navigate('R06');
        return;
      }
      openPassage(
        {
          zimId: at.targetZimId ?? note.zimId,
          articleId: at.targetArticleId ?? note.articleId,
          semanticAnchor: at.targetAnchor,
        },
        note.id
      );
    },
    [navigate, notes, openPassage, resolveNoteAnchor, showToast]
  );

  const openSource = useCallback(
    (source: ChatSource) => {
      if (source.kind === 'note') openNote(source.id);
      else if (!openPassage(source)) showToast('That article is no longer on this device.');
    },
    [openNote, openPassage, showToast]
  );

  const acceptSynthesis = useCallback((text: string, saved: SavedSynthesis, replacesNoteId?: string): string => {
    const updatedAt = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const label = saved.question.length > 80 ? `${saved.question.slice(0, 79)}…` : saved.question;
    if (replacesNoteId) {
      setNotes((prev) =>
        prev.map((n) => (n.id === replacesNoteId ? { ...n, htmlContent: text, synthesis: saved, updatedAt } : n))
      );
      return replacesNoteId;
    }
    // It sits at the first passage it rests on.
    const at = saved.evidence.find((e) => e.kind === 'passage') ?? saved.evidence[0];
    const id = `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
    setNotes((prev) => [
      {
        id,
        zimId: at.zimId,
        articleId: at.articleId,
        articleTitle: at.articleTitle,
        semanticAnchor: at.semanticAnchor,
        semanticLabel: label,
        anchorFingerprint: computePassageFingerprint(at.text),
        badges: [saved.form === 'checklist' ? 'Checklist' : 'Answer'],
        kind: 'type',
        isAiGenerated: true,
        htmlContent: text,
        synthesis: saved,
        updatedAt,
      },
      ...prev,
    ]);
    return id;
  }, []);

  const refreshStorageLocations = useCallback(async (): Promise<{ ok: boolean; error?: string }> => {
    try {
      const places = await platform.space.listLocations();
      if (places.length === 0) return { ok: true };
      setStorageLocations((prev) => {
        const activeId =
          prev.find((loc) => loc.isActive && places.some((p) => p.id === loc.id))?.id ?? places[0].id;
        const GIB = 1024 * 1024 * 1024;
        return places.map((p): StorageLocation => {
          const total = p.totalBytes ?? 0;
          const free = p.freeBytes ?? 0;
          return {
            id: p.id,
            name: p.name,
            mountPath: p.removable ? 'A card or drive you can take out' : 'Inside this device',
            kind: p.removable ? 'microSD Card' : 'Device Offline Library',
            totalGib: Number((total / GIB).toFixed(2)),
            usedGib: total > 0 ? Number((Math.max(0, total - free) / GIB).toFixed(2)) : 0,
            isActive: p.id === activeId,
            freeBytes: p.freeBytes,
            totalBytes: p.totalBytes,
          };
        });
      });
      return { ok: true };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'The storage on this device could not be read.' };
    }
  }, []);

  const setActiveStorageLocation = useCallback(
    (id: string) => {
      const target = storageLocations.find((l) => l.id === id);
      platform.space
        .setActiveLocation(id)
        .then(() => {
          setStorageLocations((prev) => prev.map((loc) => ({ ...loc, isActive: loc.id === id })));
          if (target) showToast(`ZIMs are kept on ${target.name}`);
        })
        .catch((err: unknown) => {
          showToast(err instanceof Error ? err.message : 'That storage place could not be used.');
        });
    },
    [storageLocations, showToast]
  );

  const updatePreferences = useCallback((patch: Partial<EnzimePreferences>) => {
    setPreferences((prev) => ({ ...prev, ...patch }));
  }, []);

  const selectTheme = useCallback(
    (themeId: string) => {
      setPreviewThemeState(null);
      setPreferences((prev) => ({ ...prev, colorTheme: themeId }));
      const found = [...BUILTIN_THEMES, ...(preferences.customThemes ?? [])].find(
        (t) => t.id === themeId
      );
      if (found) showToast(`Wearing ${found.name}`);
    },
    [preferences.customThemes, showToast]
  );

  const setThemePolarity = useCallback(
    (polarity: 'light' | 'dark') => {
      setPreviewThemeState(null);
      setPreferences((prev) => ({ ...prev, themePolarityOverride: polarity }));
      showToast(polarity === 'light' ? 'Light' : 'Dark');
    },
    [showToast]
  );

  const saveCustomTheme = useCallback(
    (theme: EnzimeThemeDefinition, activate = true) => {
      const clean: EnzimeThemeDefinition = {
        ...theme,
        category: 'custom',
        isBuiltIn: false,
        createdAt: theme.createdAt || new Date().toISOString(),
      };
      setPreviewThemeState(null);
      setPreferences((prev) => {
        const existing = prev.customThemes ?? [];
        const exists = existing.some((t) => t.id === clean.id);
        const nextCustom = exists
          ? existing.map((t) => (t.id === clean.id ? clean : t))
          : [...existing, clean];
        return {
          ...prev,
          customThemes: nextCustom,
          colorTheme: activate ? clean.id : prev.colorTheme,
          themePolarityOverride: activate ? 'auto' : prev.themePolarityOverride,
        };
      });
      showToast(`"${clean.name}" saved`);
    },
    [showToast]
  );

  const deleteCustomTheme = useCallback(
    (themeId: string) => {
      setPreviewThemeState(null);
      setPreferences((prev) => {
        const nextCustom = (prev.customThemes ?? []).filter((t) => t.id !== themeId);
        return {
          ...prev,
          customThemes: nextCustom,
          colorTheme: prev.colorTheme === themeId ? 'daybreak' : prev.colorTheme,
        };
      });
      showToast('Theme deleted');
    },
    [showToast]
  );

  const importThemeFromText = useCallback(
    (raw: string) => {
      const decoded = decodeThemeInput(raw);
      if (!decoded.ok || !decoded.theme) {
        return { ok: false, error: decoded.error };
      }
      saveCustomTheme(decoded.theme, true);
      return { ok: true, theme: decoded.theme };
    },
    [saveCustomTheme]
  );

  const setPreviewTheme = useCallback((theme: EnzimeThemeDefinition | null) => {
    setPreviewThemeState(theme);
  }, []);

  return (
    <EnzimeContext.Provider
      value={{
        hydrated,
        route,
        navigate,
        archives,
        articles,
        notes,
        bookmarkedArticleIds,
        historyArticleIds,
        activeZimId,
        activeArticleId,
        readerStartZimId,
        unopenableArticleIds,
        searchPreset,
        setActiveZimId,
        setActiveArticleId,
        pendingScrollAnchor,
        clearPendingScrollAnchor: () => setPendingScrollAnchor(null),
        pendingFocusNoteId,
        clearPendingFocusNoteId: () => setPendingFocusNoteId(null),
        librarySelectedZims,
        toggleLibrarySelectZim,
        setLibrarySelectedZims,
        dyndonSourceZims,
        toggleDyndonSourceZim,
        setDyndonSourceZims,
        dyndonScope,
        setDyndonScope,
        dyndonTopics,
        lastDynDonReport,
        applyDynDonSelection,
        saveEditedZim,
        deleteArchive,
        downloadCatalogZim,
        importLocalZimFile,
        verifyArchiveIntegrity,
        toggleBookmark,
        addOrFocusNote,
        updateNoteContent,
        deleteNote,
        resolveNoteAnchor,
        exportWorkspaceNotesJson,
        chatbotEnabled: SYNTHESIS_CHATBOT_ENABLED,
        communityPortalEnabled: COMMUNITY_PORTAL_ENABLED,
        communityPortalUrl: COMMUNITY_PORTAL_URL,
        openNote,
        openSource,
        acceptSynthesis,
        entitlement,
        billingConfig,
        billingPackages,
        hasDashboardPaywall,
        billingLoading,
        billingError,
        isProActive,
        purchasesAvailable,
        openShellTitle,
        isGraceExpired,
        richTasteTestUsed,
        canUseCapability,
        upgradeModalOpen,
        upgradeModalReason,
        upgradeModalPlacement,
        upgradeModalFocusTab,
        upgradeModalPreferredPkgId,
        openUpgradeModal,
        closeUpgradeModal,
        refreshBillingOfferings,
        purchaseBillingPackage,
        launchNativePaywall,
        trackPaywallViewed,
        linkBillingAccountId,
        downgradeToFree,
        restorePurchases,
        refreshGraceLeaseOnline,
        storageLocations,
        setActiveStorageLocation,
        refreshStorageLocations,
        preferences,
        updatePreferences,
        activeTheme,
        allThemes,
        selectTheme,
        setThemePolarity,
        saveCustomTheme,
        deleteCustomTheme,
        importThemeFromText,
        setPreviewTheme,
        totalZimBytes,
        totalZimUsedGib,
        aiWeightsGib,
        userNotesGib,
        scratchBufferGib,
        mobileMenuOpen,
        setMobileMenuOpen,
        toastMessage,
        showToast,
      }}
    >
      {children}
    </EnzimeContext.Provider>
  );
};

export function useEnzime() {
  const ctx = useContext(EnzimeContext);
  if (!ctx) throw new Error('useEnzime must be used inside EnzimeProvider');
  return ctx;
}
