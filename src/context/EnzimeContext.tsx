import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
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
  buildBundledStarterZimBytes,
  computePassageFingerprint,
  computeSha256Hex,
  formatBytes,
  idbDeleteZimBlob,
  idbGet,
  idbGetZimBlob,
  idbSaveZimBlob,
  idbSet,
  importZimBlob,
  importZimBytes,
  repackZimBySelection,
} from '../lib/storageDb';
import {
  applyThemeToDocument,
  BUILTIN_THEMES,
  decodeThemeInput,
  resolveThemeById,
} from '../lib/themes';
import type { Offering } from '@revenuecat/purchases-js';
import {
  BillingPackageOption,
  BillingRuntimeConfig,
  executeRevenueCatPurchase,
  fetchBillingRuntimeConfig,
  identifyRevenueCatUser,
  loadBillingOfferings,
  PaywallPlacement,
  presentRevenueCatPaywall,
  PREVIEW_AI_CREDIT_PACKAGES,
  PREVIEW_FALLBACK_PACKAGES,
  SyncedEntitlementResult,
  syncCustomerEntitlement,
  trackCustomPaywallShown,
} from '../lib/revenuecat';
import { parseZimBinary } from '../lib/zimBinary';
import {
  AnchoredNote,
  CatalogCollection,
  CitationStation,
  DynDonRecoveryReport,
  DynDonTopic,
  EntitlementState,
  EnzimePreferences,
  EnzimeThemeDefinition,
  HostedAiBillingReceipt,
  NoteCaptureKind,
  RouteId,
  StorageLocation,
  SynthesisProviderId,
  ZimArchive,
  ZimArticle,
} from '../types/enzime';

export type CapabilityKey =
  | 'read_offline'
  | 'plain_note'
  | 'edit_note'
  | 'export_notes'
  | 'rich_annotation'
  | 'dyndon'
  | 'pro_catalog'
  | 'hosted_synthesis'
  | 'on_device_ai';

export interface CapabilityCheckResult {
  allowed: boolean;
  reason?: string;
  requiresReconnect?: boolean;
}

export interface SynthesisRunResult {
  ok: boolean;
  prompt: string;
  provider: SynthesisProviderId;
  modelId: string;
  latencyMs: number;
  answer: string;
  stations: CitationStation[];
  billing?: HostedAiBillingReceipt;
  error?: string;
}

export interface NoteAnchorResolution {
  status: 'resolved' | 'relocated' | 'excluded';
  targetArticleId?: string;
  targetAnchor?: string;
  targetZimId?: string;
}

interface NavigateOptions {
  zimId?: string;
  articleId?: string;
  semanticAnchor?: string;
  focusNoteId?: string;
  scrollToLocalAi?: boolean;
}

interface EnzimeContextValue {
  hydrated: boolean;
  route: RouteId;
  navigate: (nextRoute: RouteId, opts?: NavigateOptions) => void;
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
  scrollToLocalAiFlag: boolean;
  clearScrollToLocalAiFlag: () => void;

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

  // Real Archive Operations
  deleteArchive: (zimId: string) => Promise<void>;
  downloadCatalogZim: (
    item: CatalogCollection,
    onProgress?: (progress: { receivedBytes: number; totalBytes: number; pct: number }) => void
  ) => Promise<{ ok: boolean; error?: string; zimId?: string; savedToDisk?: boolean }>;
  importLocalZimFile: (file: File) => Promise<{ ok: boolean; error?: string; zimId?: string }>;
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

  // Synthesis (roughed in; disconnected for v1.0 GA unless VITE_ENABLE_SYNTHESIS_CHATBOT=true)
  chatbotEnabled: boolean;
  // Self-hosted User / Prepper Community Portal (roughed in, hidden unless VITE_ENABLE_COMMUNITY_PORTAL=true)
  communityPortalEnabled: boolean;
  communityPortalUrl: string;
  runSynthesis: (params: {
    question: string;
    scopeZimIds?: string[];
    currentArticleId?: string;
  }) => Promise<SynthesisRunResult>;

  // Entitlements, RevenueCat Billing & Day-31 Offline Grace
  entitlement: EntitlementState;
  billingConfig: BillingRuntimeConfig | null;
  billingPackages: BillingPackageOption[];
  billingOffering: Offering | null;
  billingCreditPackages: BillingPackageOption[];
  billingCreditOffering: Offering | null;
  hasDashboardPaywall: boolean;
  billingLoading: boolean;
  billingError: string | null;
  isProActive: boolean;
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
    customerEmail?: string,
    offeringOverride?: Offering | null
  ) => Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
  trackPaywallViewed: (placement?: PaywallPlacement) => void;
  linkBillingAccountId: (newAppUserId: string) => Promise<{ ok: boolean; error?: string }>;
  activateProLiteSandbox: (
    provider?: 'revenuecat_play' | 'revenuecat_web',
    productId?: string
  ) => void;
  topUpHostedAiCreditsSandbox: (
    amountCents: number,
    provider?: 'revenuecat_play' | 'revenuecat_web'
  ) => void;
  downgradeToFree: () => void;
  restorePurchases: () => Promise<{ ok: boolean; active: boolean; message: string }>;
  toggleSimulateDay31Expired: () => void;
  refreshGraceLeaseOnline: () => Promise<void>;

  // Storage, Themes & Preferences
  storageLocations: StorageLocation[];
  setActiveStorageLocation: (id: string) => void;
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

const EnzimeContext = createContext<EnzimeContextValue | null>(null);

function isRichKind(kind: NoteCaptureKind): boolean {
  return kind !== 'type';
}

export const EnzimeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [hydrated, setHydrated] = useState(false);
  const [route, setRoute] = useState<RouteId>('X01');
  const [archives, setArchives] = useState<ZimArchive[]>([]);
  const [articles, setArticles] = useState<ZimArticle[]>([]);
  const [notes, setNotes] = useState<AnchoredNote[]>([]);
  const [bookmarkedArticleIds, setBookmarkedArticleIds] = useState<string[]>([]);
  const [historyArticleIds, setHistoryArticleIds] = useState<string[]>([]);
  const [activeZimId, setActiveZimId] = useState<string>('');
  const [activeArticleId, setActiveArticleId] = useState<string>('');
  const [pendingScrollAnchor, setPendingScrollAnchor] = useState<string | null>(null);
  const [pendingFocusNoteId, setPendingFocusNoteId] = useState<string | null>(null);
  const [scrollToLocalAiFlag, setScrollToLocalAiFlag] = useState(false);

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
  const [billingPackages, setBillingPackages] = useState<BillingPackageOption[]>(
    PREVIEW_FALLBACK_PACKAGES
  );
  const [billingOffering, setBillingOffering] = useState<Offering | null>(null);
  const [billingCreditPackages, setBillingCreditPackages] = useState<BillingPackageOption[]>(
    PREVIEW_AI_CREDIT_PACKAGES
  );
  const [billingCreditOffering, setBillingCreditOffering] = useState<Offering | null>(null);
  const [hasDashboardPaywall, setHasDashboardPaywall] = useState(false);
  const [billingLoading, setBillingLoading] = useState(false);
  const [billingError, setBillingError] = useState<string | null>(null);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const [previewThemeState, setPreviewThemeState] = useState<EnzimeThemeDefinition | null>(null);

  const persistTimerRef = useRef<number | null>(null);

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
      showToast(`Imported & applied shared theme "${imported.name}"`);
    }
    params.delete('theme');
    const cleanUrl = `${window.location.pathname}${params.toString() ? `?${params.toString()}` : ''}${window.location.hash}`;
    window.history.replaceState({}, '', cleanUrl);
  }, [hydrated, showToast]);

  // Boot from IndexedDB (and generate real bundled starter binary .zim on first launch)
  useEffect(() => {
    let cancelled = false;
    async function boot() {
      const saved = await idbGet<PersistedWorkspace>(WORKSPACE_META_KEY);
      if (cancelled) return;

      if (saved && Array.isArray(saved.archives) && saved.archives.length > 0 && Array.isArray(saved.articles)) {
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
          INITIAL_STORAGE_LOCATIONS.map((loc) => ({
            ...loc,
            isActive: loc.id === 'loc-idb',
          }))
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
        return;
      }

      // First run (works 100% air-gapped): build & persist genuine binary ZIM v6 starter pack
      const starter = buildBundledStarterZimBytes();
      await idbSaveZimBlob(starter.filename, starter.bytes);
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

      if (cancelled) return;

      const woundArt =
        parsedArticles.find((a) => a.slug === 'field-wound-irrigation') ?? parsedArticles[0];
      const solutionBlock =
        woundArt?.blocks.find((b) => b.content.includes('18- or 19-gauge')) ?? woundArt?.blocks[0];

      const initialNotes: AnchoredNote[] =
        woundArt && solutionBlock
          ? [
              {
                id: 'note-starter-field-kit',
                zimId: archive.id,
                articleId: woundArt.id,
                articleTitle: woundArt.title,
                semanticAnchor: solutionBlock.semanticAnchor,
                semanticLabel: solutionBlock.semanticLabel,
                anchorFingerprint: solutionBlock.anchorFingerprint,
                quoteText: '18- or 19-gauge catheter tip to achieve 5–8 psi',
                highlightColor: 'yellow',
                badges: ['Text', 'Starter'],
                kind: 'type',
                htmlContent:
                  'Field kit inventory: packed two 60 mL syringes + three 18G IV catheters in dry-bag pouch #2; boiled stream water cooled to hand-warm before lavage.',
                updatedAt: 'Starter note',
              },
            ]
          : [];

      setArchives([archive]);
      setArticles(parsedArticles);
      setNotes(initialNotes);
      setBookmarkedArticleIds(woundArt ? [woundArt.id] : []);
      setHistoryArticleIds(parsedArticles.slice(0, 3).map((a) => a.id));
      setActiveZimId(archive.id);
      setActiveArticleId(woundArt?.id ?? '');
      setDyndonSourceZims([archive.id]);
      setHydrated(true);
    }

    boot().catch((err) => {
      console.error('Failed to hydrate offline workspace:', err);
      setHydrated(true);
    });

    return () => {
      cancelled = true;
    };
  }, []);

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
      idbSet(WORKSPACE_META_KEY, payload).catch((err) => {
        console.error('IndexedDB workspace persist error:', err);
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

  const aiWeightsGib = preferences.synthesisProvider === 'on_device_wllama' ? 2.4 : 0.0;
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
    if (entitlement.simulateDay31Expired) return true;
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
      setUpgradeModalReason(reason ?? null);
      const nextPlacement = opts?.placement ?? 'topbar_upgrade';
      setUpgradeModalPlacement(nextPlacement);
      setUpgradeModalFocusTab(
        opts?.focusTab ??
          (nextPlacement === 'ai_credits_cross_sell' || nextPlacement === 'lifetime_cross_sell'
            ? 'cross_sell'
            : 'pro')
      );
      setUpgradeModalPreferredPkgId(
        opts?.preferredPackageId ??
          (nextPlacement === 'lifetime_cross_sell' ? '$rc_lifetime' : null)
      );
      setUpgradeModalOpen(true);
    },
    []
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

      if (cap === 'on_device_ai') {
        if (entitlement.tier === 'pro_plus_local_ai' && !isGraceExpired) {
          return { allowed: true };
        }
        return {
          allowed: false,
          reason: 'On-device offline assistant is available in the desktop and mobile app.',
        };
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
          reason: `You have used all ${entitlement.richTasteTestLimit} free voice, sketch, and photo notes on added books. Upgrade to Pro-Prepper Pro Lite for unlimited rich notes.`,
        };
      }

      if (cap === 'hosted_synthesis') {
        return { allowed: true };
      }

      if (!isProActive) {
        const label =
          cap === 'dyndon'
            ? 'DynDon archive resizing'
            : 'Curated Pro-Prepper packs';
        return {
          allowed: false,
          reason: `${label} is included in Pro-Prepper Pro Lite.`,
        };
      }

      return { allowed: true };
    },
    [archives, entitlement, isGraceExpired, isProActive, richTasteTestUsed]
  );

  const applySyncedEntitlement = useCallback((result: SyncedEntitlementResult) => {
    if (!result.verified || !result.tier) return;
    const nowIso = result.verifiedAtIso || new Date().toISOString();
    const fallbackGrace = new Date(Date.now() + 30 * 24 * 60 * 60 * 1000).toISOString();
    setEntitlement((prev) => ({
      ...prev,
      tier: result.tier!,
      provider: result.provider ?? (result.tier === 'free' ? 'free' : 'revenuecat_web'),
      verifiedAtIso: nowIso,
      graceExpiresAtIso: result.graceExpiresAtIso || fallbackGrace,
      simulateDay31Expired: false,
      productId: result.productId ?? null,
      entitlementId: result.entitlementId ?? null,
      store: result.store ?? null,
      managementUrl: result.managementUrl ?? prev.managementUrl ?? null,
      willRenew: Boolean(result.willRenew),
      isSandbox: Boolean(result.isSandbox),
      subscriptionExpiresAtIso: result.subscriptionExpiresAtIso ?? null,
      offlineLease: result.offlineLease ?? prev.offlineLease ?? null,
      hostedAiCreditsCents:
        typeof result.hostedAiCreditsCents === 'number'
          ? Math.max(prev.hostedAiCreditsCents, result.hostedAiCreditsCents)
          : prev.hostedAiCreditsCents,
    }));
  }, []);

  const refreshBillingOfferings = useCallback(async () => {
    setBillingLoading(true);
    setBillingError(null);
    try {
      const loaded = await loadBillingOfferings(entitlement.appUserId);
      setBillingConfig(loaded.config);
      setBillingPackages(loaded.packages);
      setBillingOffering(loaded.offering);
      setBillingCreditPackages(loaded.creditPackages);
      setBillingCreditOffering(loaded.creditOffering);
      setHasDashboardPaywall(loaded.hasDashboardPaywall);
      if (loaded.error) setBillingError(loaded.error);
    } catch (err) {
      setBillingError(err instanceof Error ? err.message : 'Unable to load membership plans.');
    } finally {
      setBillingLoading(false);
    }
  }, [entitlement.appUserId]);

  // Boot-time RevenueCat runtime discovery & quiet background entitlement sync
  useEffect(() => {
    if (!hydrated) return;
    let cancelled = false;

    async function initBilling() {
      const cfg = await fetchBillingRuntimeConfig();
      if (cancelled) return;
      setBillingConfig(cfg);

      if (cfg.webBillingEnabled || cfg.serverVerificationEnabled) {
        const [offeringsRes, syncRes] = await Promise.all([
          loadBillingOfferings(entitlement.appUserId),
          syncCustomerEntitlement(entitlement.appUserId),
        ]);
        if (cancelled) return;
        setBillingPackages(offeringsRes.packages);
        setBillingOffering(offeringsRes.offering);
        setBillingCreditPackages(offeringsRes.creditPackages);
        setBillingCreditOffering(offeringsRes.creditOffering);
        setHasDashboardPaywall(offeringsRes.hasDashboardPaywall);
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

  const activateProLiteSandbox = useCallback(
    (
      provider: 'revenuecat_play' | 'revenuecat_web' = 'revenuecat_web',
      productId = 'pro_prepper_lite_annual'
    ) => {
      const now = new Date();
      const grace = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      const isLifetime = productId.includes('lifetime');
      setEntitlement((prev) => ({
        ...prev,
        tier: 'pro_lite',
        provider,
        verifiedAtIso: now.toISOString(),
        graceExpiresAtIso: grace.toISOString(),
        simulateDay31Expired: false,
        richTasteTestLimit: 5,
        productId,
        entitlementId: billingConfig?.entitlementIds.proLite || 'pro_lite',
        store: provider === 'revenuecat_play' ? 'play_store' : 'rc_billing',
        willRenew: !isLifetime,
        isSandbox: true,
        subscriptionExpiresAtIso: isLifetime
          ? null
          : new Date(
              now.getTime() + (productId.includes('annual') ? 365 : 30) * 24 * 60 * 60 * 1000
            ).toISOString(),
      }));
      closeUpgradeModal();
      showToast('Pro-Prepper Pro Lite activated (Preview Mode).');
    },
    [billingConfig?.entitlementIds.proLite, closeUpgradeModal, showToast]
  );

  const purchaseBillingPackage = useCallback(
    async (
      pkg: BillingPackageOption,
      customerEmail?: string
    ): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> => {
      setBillingLoading(true);
      setBillingError(null);
      const isCreditPack =
        pkg.productId.includes('credits') || pkg.identifier.includes('credits');
      try {
        // When a live RevenueCat Web Billing key is configured, NEVER fall back to sandbox activation
        if (billingConfig?.webBillingEnabled) {
          if (!pkg.isLiveRcPackage || !pkg.rcPackage) {
            const errMsg =
              'No live RevenueCat package is attached to this offering yet. Run npm run revenuecat:provision or attach products to your RevenueCat Dashboard offering.';
            setBillingError(errMsg);
            showToast(errMsg);
            return { ok: false, error: errMsg };
          }

          const outcome = await executeRevenueCatPurchase({
            appUserId: entitlement.appUserId,
            pkg,
            customerEmail,
          });
          if (!outcome.ok) {
            if (outcome.cancelled) {
              showToast('Checkout cancelled.');
            } else {
              setBillingError(outcome.error);
              showToast(outcome.error);
            }
            return outcome;
          }

          applySyncedEntitlement(outcome.result);
          closeUpgradeModal();
          showToast(
            isCreditPack
              ? `Added ${pkg.title} via RevenueCat!`
              : 'Welcome to Pro-Prepper Pro Lite! Your 30-day offline lease is verified.'
          );
          return { ok: true };
        }

        // Preview mode when RevenueCat Web Billing public key is not yet configured
        if (isCreditPack) {
          const addedCents = pkg.productId.includes('20') ? 2000 : 500;
          setEntitlement((prev) => ({
            ...prev,
            provider: prev.provider === 'free' ? 'revenuecat_web' : prev.provider,
            hostedAiCreditsCents: Number((prev.hostedAiCreditsCents + addedCents).toFixed(4)),
          }));
          closeUpgradeModal();
          showToast(`Added $${(addedCents / 100).toFixed(2)} AI credit pack (Preview Mode).`);
          return { ok: true };
        }

        activateProLiteSandbox('revenuecat_web', pkg.productId);
        return { ok: true };
      } finally {
        setBillingLoading(false);
      }
    },
    [
      activateProLiteSandbox,
      applySyncedEntitlement,
      billingConfig?.webBillingEnabled,
      closeUpgradeModal,
      entitlement.appUserId,
      showToast,
    ]
  );

  const launchNativePaywall = useCallback(
    async (
      htmlTarget?: HTMLElement,
      customerEmail?: string,
      offeringOverride?: Offering | null
    ): Promise<{ ok: boolean; cancelled?: boolean; error?: string }> => {
      setBillingLoading(true);
      setBillingError(null);
      try {
        const outcome = await presentRevenueCatPaywall({
          appUserId: entitlement.appUserId,
          offering: offeringOverride ?? billingOffering,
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
        showToast('Welcome to Pro-Prepper Pro Lite! Your subscription is active.');
        return { ok: true };
      } finally {
        setBillingLoading(false);
      }
    },
    [applySyncedEntitlement, billingOffering, closeUpgradeModal, entitlement.appUserId, showToast]
  );

  const trackPaywallViewed = useCallback(
    (placement?: PaywallPlacement) => {
      if (!billingConfig?.webBillingEnabled) return;
      const targetPlacement = placement ?? upgradeModalPlacement;
      const offering =
        targetPlacement === 'ai_credits_cross_sell' ? billingCreditOffering : billingOffering;
      trackCustomPaywallShown(
        entitlement.appUserId,
        offering,
        `enzime_${targetPlacement}`
      ).catch(() => {
        // non-blocking
      });
    },
    [
      billingConfig?.webBillingEnabled,
      billingCreditOffering,
      billingOffering,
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
        const res = await identifyRevenueCatUser(trimmed);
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
              ? `Linked account "${trimmed}" — Pro-Prepper Pro Lite synced!`
              : `Linked account "${trimmed}" (Free plan).`
          );
        } else {
          showToast(`Account ID updated to "${trimmed}".`);
        }

        return { ok: true };
      } finally {
        setBillingLoading(false);
      }
    },
    [applySyncedEntitlement, showToast]
  );

  const topUpHostedAiCreditsSandbox = useCallback(
    (amountCents: number, provider: 'revenuecat_play' | 'revenuecat_web' = 'revenuecat_web') => {
      const safeCents = Math.max(100, Math.round(amountCents));
      setEntitlement((prev) => ({
        ...prev,
        provider: prev.provider === 'free' ? provider : prev.provider,
        hostedAiCreditsCents: Number((prev.hostedAiCreditsCents + safeCents).toFixed(4)),
      }));
      closeUpgradeModal();
      showToast(`Added $${(safeCents / 100).toFixed(2)} account credit.`);
    },
    [closeUpgradeModal, showToast]
  );

  const downgradeToFree = useCallback(() => {
    setEntitlement((prev) => ({
      ...createDefaultEntitlement(prev.appUserId),
      hostedAiCreditsCents: prev.hostedAiCreditsCents,
      hostedAiTotalSpentCents: prev.hostedAiTotalSpentCents,
      hostedAiRequestsCount: prev.hostedAiRequestsCount,
    }));
    showToast('Switched to the Free plan. Your downloaded books and notes remain available.');
  }, [showToast]);

  const restorePurchases = useCallback(async (): Promise<{
    ok: boolean;
    active: boolean;
    message: string;
  }> => {
    setBillingLoading(true);
    setBillingError(null);
    try {
      const cfg = billingConfig ?? (await fetchBillingRuntimeConfig());
      setBillingConfig(cfg);

      if (cfg.webBillingEnabled || cfg.serverVerificationEnabled) {
        const res = await syncCustomerEntitlement(entitlement.appUserId);
        if (!res.ok) {
          const errMsg = res.error || 'Could not reach RevenueCat to restore purchases.';
          setBillingError(errMsg);
          showToast(errMsg);
          return { ok: false, active: isProActive, message: errMsg };
        }

        if (res.verified) {
          applySyncedEntitlement(res);
          const active = Boolean(res.tier && res.tier !== 'free');
          const msg = active
            ? 'Subscription restored and verified via RevenueCat.'
            : 'No active Pro-Prepper subscription found for this Account ID.';
          if (active) closeUpgradeModal();
          showToast(msg);
          return { ok: true, active, message: msg };
        }
      }

      // Preview fallback when live RevenueCat keys are not yet configured
      const now = new Date();
      const grace = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      setEntitlement((prev) => ({
        ...prev,
        tier: 'pro_lite',
        provider: prev.provider === 'free' ? 'revenuecat_play' : prev.provider,
        verifiedAtIso: now.toISOString(),
        graceExpiresAtIso: grace.toISOString(),
        simulateDay31Expired: false,
        productId: prev.productId || 'pro_prepper_lite_annual',
        entitlementId: 'pro_lite',
        isSandbox: true,
        willRenew: true,
      }));
      closeUpgradeModal();
      const msg = 'Restored Pro-Prepper Pro Lite (Preview Test Mode).';
      showToast(msg);
      return { ok: true, active: true, message: msg };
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

  const toggleSimulateDay31Expired = useCallback(() => {
    setEntitlement((prev) => ({
      ...prev,
      simulateDay31Expired: !prev.simulateDay31Expired,
    }));
  }, []);

  const refreshGraceLeaseOnline = useCallback(async () => {
    setBillingLoading(true);
    try {
      const cfg = billingConfig ?? (await fetchBillingRuntimeConfig());
      if (cfg.webBillingEnabled || cfg.serverVerificationEnabled) {
        const res = await syncCustomerEntitlement(entitlement.appUserId);
        if (res.ok && res.verified) {
          applySyncedEntitlement(res);
          showToast('Offline 30-day entitlement lease refreshed from RevenueCat.');
          return;
        }
      }
      const now = new Date();
      const grace = new Date(now.getTime() + 30 * 24 * 60 * 60 * 1000);
      setEntitlement((prev) => ({
        ...prev,
        verifiedAtIso: now.toISOString(),
        graceExpiresAtIso: grace.toISOString(),
        simulateDay31Expired: false,
      }));
      showToast('Offline 30-day entitlement lease refreshed.');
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
    [articles]
  );

  const navigate = useCallback(
    (nextRoute: RouteId, opts?: NavigateOptions) => {
      if (opts?.zimId) {
        setActiveZimId(opts.zimId);
        const matchingArticles = articles.filter((a) => a.zimId === opts.zimId);
        if (opts.articleId) {
          setActiveArticleId(opts.articleId);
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
      if (opts?.scrollToLocalAi) {
        setScrollToLocalAiFlag(true);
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
    [articles, activeArticleId]
  );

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

  // Real binary .zim import from local file picker (supports both small packs in IndexedDB and multi-GiB Wikipedia files via zero-copy Blob.slice())
  const importLocalZimFile = useCallback(
    async (file: File): Promise<{ ok: boolean; error?: string; zimId?: string }> => {
      try {
        if (file.name.endsWith('.crdownload') || file.name.endsWith('.part')) {
          const msg =
            'This file is still downloading (.crdownload / .part). Wait for your browser download to finish before opening it.';
          showToast(`Import paused: ${msg}`);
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
            await idbSaveZimBlob(archive.id, bytes);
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
        showToast(
          mountedZeroCopy
            ? `Mounted ${archive.title} (${formatBytes(archive.sizeBytes)}, ${archive.articleCount.toLocaleString()} entries) via zero-copy random access`
            : `Verified & mounted ${archive.title} (${formatBytes(archive.sizeBytes)}, ${parsedArticles.length} readable entries)`
        );
        return { ok: true, zimId: archive.id };
      } catch (err) {
        const rawMsg = err instanceof Error ? err.message : 'Invalid ZIM binary file.';
        const isNotReadable =
          rawMsg.toLowerCase().includes('could not be read') ||
          (err instanceof DOMException && err.name === 'NotReadableError');
        const msg = isNotReadable
          ? `Browser could not read "${file.name}" (${formatBytes(file.size)}). If your browser is still finishing the download or moved the file, wait until complete and pick it again.`
          : rawMsg;
        showToast(`Import failed: ${msg}`);
        return { ok: false, error: msg };
      }
    },
    [showToast]
  );

  // Real streaming binary download + SHA-256 verification from EnZIME Library or Kiwix Library
  const downloadCatalogZim = useCallback(
    async (
      item: CatalogCollection,
      onProgress?: (progress: { receivedBytes: number; totalBytes: number; pct: number }) => void
    ): Promise<{ ok: boolean; error?: string; zimId?: string; savedToDisk?: boolean }> => {
      if (item.tier === 'pro_lite') {
        const check = canUseCapability('pro_catalog');
        if (!check.allowed) {
          openUpgradeModal(check.reason, { placement: 'catalog_pro_pack' });
          return { ok: false, error: check.reason };
        }
      }

      try {
        const isDynDonStream = Boolean(
          item.downloadUrl?.startsWith('/api/catalog/kiwix/dyndon-stream')
        );
        const endpoint =
          item.downloadUrl && item.downloadUrl.startsWith('/api/catalog/')
            ? item.downloadUrl
            : item.source === 'enzime'
            ? `/api/catalog/download?source=enzime&id=${encodeURIComponent(item.id)}`
            : `/api/catalog/download?source=kiwix&url=${encodeURIComponent(item.acquisitionUrl || '')}`;

        // Archives larger than 256 MiB stream directly to disk so they never exhaust a mobile/desktop tab's memory;
        // remapped DynDon streams <= 256 MiB mount straight into the in-app offline Library with live progress.
        const BROWSER_RAM_MOUNT_LIMIT = 256 * 1024 * 1024;
        if (item.sizeBytes > BROWSER_RAM_MOUNT_LIMIT) {
          const link = document.createElement('a');
          link.href = endpoint;
          link.download = item.filename;
          document.body.appendChild(link);
          link.click();
          document.body.removeChild(link);
          showToast(
            isDynDonStream
              ? `Streaming DynDon-remapped ${item.title} (${formatBytes(item.sizeBytes)}) to your device. Once complete, open it via Open Downloaded Book.`
              : `Started downloading ${item.title} (${formatBytes(item.sizeBytes)}) to your device. Once complete, open it via Open Downloaded Book.`
          );
          return { ok: true, savedToDisk: true };
        }

        const resp = await fetch(endpoint);
        if (!resp.ok) {
          let detail = `Download failed (HTTP ${resp.status})`;
          try {
            const errJson = (await resp.json()) as { error?: string };
            if (errJson.error) detail = errJson.error;
          } catch {
            // keep status text
          }
          return { ok: false, error: detail };
        }

        const totalBytes = Number(resp.headers.get('Content-Length') || item.sizeBytes || 0);
        const serverSha =
          resp.headers.get('X-Enzime-Sha256') ||
          resp.headers.get('X-Enzime-Expected-Sha256') ||
          item.sha256 ||
          '';
        const remappedClustersKept = Number(resp.headers.get('X-Enzime-Dyndon-Clusters-Kept') || 0);
        const remappedClustersOrig = Number(
          resp.headers.get('X-Enzime-Dyndon-Clusters-Original') || 0
        );

        let bytes: Uint8Array;
        if (resp.body && typeof resp.body.getReader === 'function') {
          const reader = resp.body.getReader();
          const chunks: Uint8Array[] = [];
          let received = 0;

          while (true) {
            const { done, value } = await reader.read();
            if (done) break;
            if (value) {
              chunks.push(value);
              received += value.byteLength;
              if (onProgress) {
                const pct =
                  totalBytes > 0 ? Math.min(99, Math.round((received / totalBytes) * 100)) : 0;
                onProgress({ receivedBytes: received, totalBytes, pct });
              }
            }
          }

          bytes = new Uint8Array(received);
          let offset = 0;
          for (const chunk of chunks) {
            bytes.set(chunk, offset);
            offset += chunk.byteLength;
          }
          if (onProgress) {
            onProgress({
              receivedBytes: received,
              totalBytes: Math.max(totalBytes, received),
              pct: 100,
            });
          }
        } else {
          const arrBuf = await resp.arrayBuffer();
          bytes = new Uint8Array(arrBuf);
        }

        const actualSha = await computeSha256Hex(bytes);

        if (serverSha && serverSha.toLowerCase() !== actualSha.toLowerCase()) {
          return {
            ok: false,
            error: `Integrity check mismatch — please try downloading again.`,
          };
        }

        const { archive, articles: parsedArticles } = await importZimBytes(item.filename, bytes, {
          sourceCatalog: item.source,
          statusBadge: isDynDonStream ? 'DYNDON SCALED' : 'VERIFIED',
          retentionPercent:
            isDynDonStream && remappedClustersOrig > 0
              ? Math.max(1, Math.round((remappedClustersKept / remappedClustersOrig) * 100))
              : 100,
        });

        await idbSaveZimBlob(archive.id, bytes);
        setArchives((prev) => [archive, ...prev.filter((z) => z.id !== archive.id)]);
        setArticles((prev) => [
          ...parsedArticles,
          ...prev.filter((a) => a.zimId !== archive.id),
        ]);
        setDyndonSourceZims((prev) =>
          prev.includes(archive.id) ? prev : [...prev, archive.id]
        );
        showToast(
          isDynDonStream && remappedClustersKept > 0
            ? `DynDon remapped ${remappedClustersKept.toLocaleString()} of ${remappedClustersOrig.toLocaleString()} clusters into ${archive.title} (${formatBytes(archive.sizeBytes)})`
            : `Downloaded & verified ${archive.title} (${formatBytes(archive.sizeBytes)})`
        );
        return { ok: true, zimId: archive.id };
      } catch (err) {
        const msg = err instanceof Error ? err.message : 'Network error during download';
        return { ok: false, error: msg };
      }
    },
    [canUseCapability, openUpgradeModal, showToast]
  );

  // Real SHA-256 + ZIM binary header re-verification against IndexedDB blob
  const verifyArchiveIntegrity = useCallback(
    async (zimId: string): Promise<{ ok: boolean; sha256?: string; detail: string }> => {
      const target = archives.find((a) => a.id === zimId);
      const blob = await idbGetZimBlob(zimId);
      if (!target || !blob) {
        return {
          ok: false,
          detail: 'Binary .zim blob missing from IndexedDB offline vault.',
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
            detail: `SHA-256 mismatch! Stored ${target.checksumSha256.slice(0, 12)} vs actual ${sha256.slice(0, 12)}.`,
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
          detail: `ZIM v${parsed.header.majorVersion}.${parsed.header.minorVersion} · ${formatBytes(blob.length)} · ${parsed.header.entryCount} entries · SHA-256 verified`,
        };
      } catch (err) {
        return {
          ok: false,
          detail: err instanceof Error ? err.message : 'Corrupt ZIM header',
        };
      }
    },
    [archives]
  );

  // Real binary DynDon Resize / Excerpt / Stitch with exact byte recovery & anchor survival check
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
        showToast('Select at least one mounted book with readable articles.');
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
        showToast('Keep at least one domain and topic so the output ZIM is not empty.');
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

      await idbSaveZimBlob(newArchive.id, bytes);

      // If replacing sources in-place during resize, remove old binary blobs so real storage is recovered
      const removeIds =
        params.mode === 'resize' && params.replaceSources !== false
          ? new Set(params.targetZimIds.filter((id) => id !== newArchive.id))
          : new Set<string>();

      for (const oldId of removeIds) {
        await idbDeleteZimBlob(oldId);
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
        `Built ${newArchive.filename} (${formatBytes(bytes.length)}) · recovered ${formatBytes(report.recoveredBytes)}`
      );
      return report;
    },
    [archives, articles, canUseCapability, notes, openUpgradeModal, preferences.mediaDetailPolicy, showToast]
  );

  const deleteArchive = useCallback(
    async (zimId: string) => {
      const target = archives.find((a) => a.id === zimId);
      await idbDeleteZimBlob(zimId);
      setArchives((prev) => prev.filter((a) => a.id !== zimId));
      setArticles((prev) => prev.filter((a) => a.zimId !== zimId));
      setLibrarySelectedZims((prev) => prev.filter((id) => id !== zimId));
      setDyndonSourceZims((prev) => prev.filter((id) => id !== zimId));
      if (target) {
        showToast(
          `Removed ${target.filename} (freed ${formatBytes(target.sizeBytes)}). Anchored notes preserved.`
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
        showToast(exists ? 'Removed article bookmark' : 'Saved article to Bookmarks');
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
            : normalizedQuote
            ? `Note on "${normalizedQuote.slice(0, 72)}${normalizedQuote.length > 72 ? '…' : ''}"`
            : 'Field note anchored to this passage...'),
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
      showToast('Removed anchored note');
    },
    [showToast]
  );

  // Cross-app compatible annotation sidecar export (EnZIME + Sanctissimissa Bookstore mba.robin standard)
  const exportWorkspaceNotesJson = useCallback(() => {
    const payload = {
      format: 'mba.robin.annotations.v1',
      schema: 'enzime.notes.sidecar.v1',
      originApp: 'mba.robin.enzime',
      compatibleWith: ['mba.robin.enzime', 'mba.robin.sanctissimissa'],
      exportedAt: new Date().toISOString(),
      archiveCount: archives.length,
      noteCount: notes.length,
      notes,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `mba-robin-annotations-${new Date().toISOString().slice(0, 10)}.annotations.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showToast(`Exported ${notes.length} compatible annotation sidecar notes`);
  }, [archives.length, notes, showToast]);

  // Real Synthesis Engine (Hosted Gemini via /api/synthesis OR Offline Extractive fallback)
  const runSynthesis = useCallback(
    async (params: {
      question: string;
      scopeZimIds?: string[];
      currentArticleId?: string;
    }): Promise<SynthesisRunResult> => {
      const startedAt = Date.now();
      const q = params.question.trim();
      const keywords = q
        .toLowerCase()
        .split(/[^a-z0-9]+/)
        .filter((w) => w.length > 2);

      const scopedArticles = params.scopeZimIds?.length
        ? articles.filter((a) => params.scopeZimIds!.includes(a.zimId))
        : articles;

      // Score ZIM passages
      const scoredPassages = scopedArticles
        .flatMap((art) =>
          art.blocks
            .filter((b) => b.type !== 'heading')
            .map((b) => {
              const hay = `${art.title} ${art.domain} ${art.topic} ${b.content}`.toLowerCase();
              let score = art.id === params.currentArticleId ? 2 : 0;
              for (const kw of keywords) {
                if (hay.includes(kw)) score += 3;
              }
              return {
                score,
                citeId: b.semanticAnchor,
                zimId: art.zimId,
                articleId: art.id,
                articleTitle: art.title,
                semanticAnchor: b.semanticAnchor,
                semanticLabel: b.semanticLabel,
                text: b.content,
              };
            })
        )
        .sort((a, b) => b.score - a.score)
        .slice(0, 8);

      // Score personal notes (include top notes so dual-source synthesis always sees user's notes!)
      const scoredNotes = notes
        .map((n) => {
          const hay = `${n.articleTitle} ${n.semanticLabel} ${n.htmlContent}`.toLowerCase();
          let score = n.articleId === params.currentArticleId ? 3 : 1;
          for (const kw of keywords) {
            if (hay.includes(kw)) score += 4;
          }
          return {
            score,
            noteId: n.id,
            zimId: n.zimId,
            articleId: n.articleId,
            articleTitle: n.articleTitle,
            semanticAnchor: n.semanticAnchor,
            semanticLabel: n.semanticLabel,
            content: n.htmlContent,
          };
        })
        .sort((a, b) => b.score - a.score)
        .slice(0, 6);

      // Online synthesis path (only when explicitly enabled)
      if (
        SYNTHESIS_CHATBOT_ENABLED &&
        preferences.synthesisProvider === 'hosted_gemini' &&
        navigator.onLine
      ) {
        const gate = canUseCapability('hosted_synthesis');
        if (!gate.allowed) {
          openUpgradeModal(gate.reason);
          return {
            ok: false,
            prompt: q,
            provider: 'hosted_gemini',
            modelId: preferences.hostedAiModel,
            latencyMs: Date.now() - startedAt,
            answer: '',
            stations: [],
            error: gate.reason,
          };
        }

        try {
          const resp = await fetch('/api/synthesis', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              question: q,
              requestedModel: preferences.hostedAiModel,
              entitlementTier: entitlement.tier,
              prepaidCreditsCents: entitlement.hostedAiCreditsCents,
              passages: scoredPassages,
              personalNotes: scoredNotes,
            }),
          });
          const data = (await resp.json()) as {
            error?: string;
            modelId?: string;
            latencyMs?: number;
            answer?: string;
            stations?: CitationStation[];
            billing?: HostedAiBillingReceipt;
          };

          if (!resp.ok || data.error) {
            return {
              ok: false,
              prompt: q,
              provider: 'hosted_gemini',
              modelId: data.modelId || preferences.hostedAiModel,
              latencyMs: Date.now() - startedAt,
              answer: '',
              stations: [],
              error: data.error || `Hosted synthesis failed (HTTP ${resp.status})`,
            };
          }

          if (data.billing) {
            const chargeCents = data.billing.billedCents;
            setEntitlement((prev) => ({
              ...prev,
              hostedAiCreditsCents: Math.max(
                0,
                Number((prev.hostedAiCreditsCents - chargeCents).toFixed(4))
              ),
              hostedAiTotalSpentCents: Number(
                (prev.hostedAiTotalSpentCents + chargeCents).toFixed(4)
              ),
              hostedAiRequestsCount: prev.hostedAiRequestsCount + 1,
            }));
          }

          return {
            ok: true,
            prompt: q,
            provider: 'hosted_gemini',
            modelId: data.modelId || preferences.hostedAiModel,
            latencyMs: data.latencyMs ?? Date.now() - startedAt,
            answer: data.answer || '',
            stations: data.stations ?? [],
            billing: data.billing,
          };
        } catch (err) {
          return {
            ok: false,
            prompt: q,
            provider: 'hosted_gemini',
            modelId: preferences.hostedAiModel,
            latencyMs: Date.now() - startedAt,
            answer: '',
            stations: [],
            error: err instanceof Error ? err.message : 'Hosted synthesis request failed.',
          };
        }
      }

      // Honest Offline Extractive Fallback (no fake LLM generation)
      const topPassage = scoredPassages[0];
      const topNote = scoredNotes[0];
      const stations: CitationStation[] = [];
      const answerChunks: string[] = [];

      if (topPassage) {
        stations.push({
          stepIndex: stations.length,
          citeId: topPassage.citeId,
          sourceKind: 'zim_passage',
          sourceId: topPassage.citeId,
          articleId: topPassage.articleId,
          semanticAnchor: topPassage.semanticAnchor,
          title: topPassage.semanticLabel.slice(0, 44),
          sourceRef: `${topPassage.zimId} · ${topPassage.articleTitle}`,
          colorToken: 'primary',
          aiNoteText: topPassage.text.slice(0, 180),
        });
        answerChunks.push(
          `From mounted ZIM "${topPassage.articleTitle}": ${topPassage.text.slice(0, 210)} [${stations.length}]`
        );
      }

      if (topNote) {
        stations.push({
          stepIndex: stations.length,
          citeId: `note-${topNote.noteId}`,
          sourceKind: 'personal_note',
          sourceId: topNote.noteId,
          articleId: topNote.articleId,
          semanticAnchor: topNote.semanticAnchor,
          title: `Personal note · ${topNote.semanticLabel.slice(0, 28)}`,
          sourceRef: `Personal Note · ${topNote.articleTitle}`,
          colorToken: 'tertiary',
          aiNoteText: topNote.content.slice(0, 180),
        });
        answerChunks.push(
          `Matching personal note: "${topNote.content.slice(0, 180)}" [${stations.length}]`
        );
      }

      return {
        ok: true,
        prompt: q,
        provider: 'offline_extractive',
        modelId: 'offline-extractive-index',
        latencyMs: Date.now() - startedAt,
        answer:
          answerChunks.join(' ') ||
          'No matching offline ZIM passages or personal notes were found for that query.',
        stations,
      };
    },
    [
      articles,
      canUseCapability,
      entitlement.hostedAiCreditsCents,
      entitlement.tier,
      notes,
      openUpgradeModal,
      preferences.hostedAiModel,
      preferences.localAiModel,
      preferences.synthesisProvider,
    ]
  );

  const setActiveStorageLocation = useCallback(
    (id: string) => {
      setStorageLocations((prev) => prev.map((loc) => ({ ...loc, isActive: loc.id === id })));
      const target = storageLocations.find((l) => l.id === id);
      if (target) showToast(`Active archive volume switched to ${target.name}`);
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
      if (found) showToast(`Theme switched to ${found.name}`);
    },
    [preferences.customThemes, showToast]
  );

  const setThemePolarity = useCallback(
    (polarity: 'light' | 'dark') => {
      setPreviewThemeState(null);
      setPreferences((prev) => ({ ...prev, themePolarityOverride: polarity }));
      showToast(`Switched theme appearance to ${polarity === 'light' ? 'Light' : 'Dark'} mode`);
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
      showToast(`Saved custom theme "${clean.name}"`);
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
      showToast('Deleted custom theme');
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
        setActiveZimId,
        setActiveArticleId,
        pendingScrollAnchor,
        clearPendingScrollAnchor: () => setPendingScrollAnchor(null),
        pendingFocusNoteId,
        clearPendingFocusNoteId: () => setPendingFocusNoteId(null),
        scrollToLocalAiFlag,
        clearScrollToLocalAiFlag: () => setScrollToLocalAiFlag(false),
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
        runSynthesis,
        entitlement,
        billingConfig,
        billingPackages,
        billingOffering,
        billingCreditPackages,
        billingCreditOffering,
        hasDashboardPaywall,
        billingLoading,
        billingError,
        isProActive,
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
        activateProLiteSandbox,
        topUpHostedAiCreditsSandbox,
        downgradeToFree,
        restorePurchases,
        toggleSimulateDay31Expired,
        refreshGraceLeaseOnline,
        storageLocations,
        setActiveStorageLocation,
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
