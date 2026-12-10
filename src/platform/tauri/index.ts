/**
 * Tauri 2 adapter (Android, Windows, Linux). Every call goes to a command
 * registered in `src-tauri/src/lib.rs`; DOCS/ARCHITECTURE.md 7.8 lists them
 * with their arguments. Arguments are camelCase on the wire.
 *
 * The shell keeps and reads downloaded books natively (`library`), so a
 * multi-gigabyte book never passes through the web view. The small books the
 * interface builds itself (the bundled book, DynDon results) stay in the web
 * view's own store, as in the browser adapter.
 */
import { invoke } from '@tauri-apps/api/core';
import type { CatalogCollection } from '../../types/enzime';
import { idbBooks } from '../browser';
import type {
  BillingPackage,
  BillingPort,
  CatalogPort,
  CutToSizePreview,
  DownloadResult,
  DownloadSource,
  DynDonEdition,
  DynDonPlan,
  EntitlementSync,
  EnzimePlatform,
  KeyValuePort,
  LibraryPort,
  PortResult,
  PurchaseOutcome,
  ShellPort,
  StoragePlace,
  StorageSpacePort,
} from '../ports';
import {
  makeConnectivity,
  webviewCapture,
  webviewExportFile,
  webviewImportFile,
  webviewSpeech,
} from '../webview/device';
import type {
  ArticleResponse,
  BillingEnvelope,
  BillingStatus,
  CatalogEntry,
  CatalogPage,
  DownloadJob,
  InstallPlan,
  OpenPackResponse,
  PackManifest,
  PageResult,
  Plan,
  ReaderTitleSearchPage,
  StorageDestination,
} from './wire';

const GIB = 1024 * 1024 * 1024;

/** One plain sentence out of whatever a command rejected with. */
function sentence(raw: unknown, fallback: string): string {
  const text =
    typeof raw === 'string'
      ? raw
      : raw instanceof Error
      ? raw.message
      : raw && typeof raw === 'object' && typeof (raw as { message?: unknown }).message === 'string'
      ? ((raw as { message: string }).message)
      : '';
  // Commands prefix a machine code ("shared_storage_unavailable: …"); the person reads the rest.
  const cleaned = text.replace(/^[a-z0-9_]+:\s*/i, '').trim();
  return cleaned || fallback;
}

/** Drops absent optionals so they are missing on the wire instead of null. */
function compact(record: Record<string, unknown>): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [key, value] of Object.entries(record)) {
    if (value !== undefined && value !== null && value !== '') out[key] = value;
  }
  return out;
}

/* ── S1. Key-value state: the `settings` table ───────────────────────── */

const kv: KeyValuePort = {
  async get<T>(key: string) {
    const json = await invoke<string | null>('settings_get', { key });
    if (json === null || json === undefined) return undefined;
    return JSON.parse(json) as T;
  },
  async set<T>(key: string, value: T) {
    await invoke('settings_set', { key, valueJson: JSON.stringify(value ?? null) });
  },
};

/* ── S3. Storage space: the shared storage roots ─────────────────────── */

const ACTIVE_ROOT_KEY = 'active_storage_root';
let activeRootId: string | null = null;
let lastRoots: StorageDestination[] = [];

/**
 * @param ask true when the person just asked for something that needs storage (a download,
 *   the storage screen): the system's file-access screen opens if access is missing.
 */
async function storageRoots(ask: boolean): Promise<StorageDestination[]> {
  try {
    lastRoots = await invoke<StorageDestination[]>('storage_roots_list');
  } catch (raw) {
    const text = typeof raw === 'string' ? raw : '';
    if (text.includes('shared_storage_access_required')) {
      if (!ask) throw new Error('EnZIME has not been allowed file access on this device yet.');
      // Android: open the system screen where the person allows shared file access.
      await invoke('shared_storage_request_access').catch(() => undefined);
      throw new Error(
        'Allow file access for EnZIME on the screen that just opened, then come back here.'
      );
    }
    throw new Error(sentence(raw, 'The storage on this device could not be read.'));
  }
  if (activeRootId === null) {
    activeRootId = (await kv.get<string>(ACTIVE_ROOT_KEY).catch(() => undefined)) ?? null;
  }
  if (!lastRoots.some((root) => root.storageRootId === activeRootId)) {
    activeRootId = lastRoots[0]?.storageRootId ?? null;
  }
  return lastRoots;
}

async function activeRoot(ask: boolean): Promise<StorageDestination> {
  const roots = await storageRoots(ask);
  const root = roots.find((candidate) => candidate.storageRootId === activeRootId) ?? roots[0];
  if (!root) throw new Error('This device has no storage the app can write books to.');
  return root;
}

const space: StorageSpacePort = {
  async freeBytes() {
    try {
      return (await activeRoot(false)).availableBytes;
    } catch {
      return (await invoke<number | null>('shell_free_bytes').catch(() => null)) ?? null;
    }
  },
  async listLocations(): Promise<StoragePlace[]> {
    const roots = await storageRoots(true);
    return roots.map((root) => ({
      id: root.storageRootId,
      name: root.displayName,
      freeBytes: root.availableBytes,
      totalBytes: null,
      removable: root.medium === 'sdcard',
    }));
  },
  async setActiveLocation(id) {
    const roots = lastRoots.length > 0 ? lastRoots : await storageRoots(true);
    if (!roots.some((root) => root.storageRootId === id)) {
      throw new Error('That storage place is not attached to this device.');
    }
    activeRootId = id;
    await kv.set(ACTIVE_ROOT_KEY, id);
  },
};

/* ── S13. Library: books the shell keeps ─────────────────────────────── */

async function allPacks(): Promise<PackManifest[]> {
  const page = await invoke<PageResult<PackManifest>>('pack_list', { offset: 0, limit: 200 });
  return [...page.items];
}

const library: LibraryPort = {
  keepsBooks: true,
  async list() {
    const packs = await allPacks();
    return packs.map((pack) => ({
      zimId: pack.packId,
      title: pack.displayName,
      description: pack.description,
      language: pack.languageBcp47,
      articleCount: pack.articleCount,
      sizeBytes: pack.sizeBytes,
      lastOpenedAtIso: pack.lastOpenedAt ?? null,
    }));
  },
  async open(zimId) {
    try {
      const opened = await invoke<OpenPackResponse>('reader_open', { packId: zimId });
      return { title: opened.title, mainArticleKey: opened.mainPageKey };
    } catch (raw) {
      throw new Error(sentence(raw, 'That book did not open.'));
    }
  },
  async article(zimId, articleKey) {
    try {
      const article = await invoke<ArticleResponse>('reader_article', {
        packId: zimId,
        articleKey,
      });
      return {
        articleKey,
        title: article.title,
        html: article.rawHtml,
        links: [...article.internalLinks],
      };
    } catch (raw) {
      throw new Error(sentence(raw, 'That article is not on this device.'));
    }
  },
  async searchTitles(zimId, query, offset, limit) {
    const page = await invoke<ReaderTitleSearchPage>('reader_search_titles', {
      packId: zimId,
      query,
      offset,
      limit,
    });
    return {
      items: page.items.map((item) => ({ articleKey: item.articleKey, title: item.title })),
      hasMore: page.hasMore,
    };
  },
  async remove(zimId) {
    try {
      await invoke('pack_remove', { packId: zimId });
    } catch (raw) {
      throw new Error(sentence(raw, 'That book was not removed.'));
    }
  },
};

/* ── S4. Catalogue: search, plan, install ────────────────────────────── */

/** Catalogue entries seen this session, by `artifactUrl` and by id, so a download can name its entry. */
const entriesByUrl = new Map<string, CatalogEntry>();
const entriesById = new Map<string, CatalogEntry>();

function remember(entry: CatalogEntry) {
  entriesByUrl.set(entry.artifactUrl, entry);
  entriesById.set(entry.catalogEntryId, entry);
}

function filenameOf(url: string): string {
  const last = url.split(/[?#]/)[0].split('/').pop() ?? '';
  const name = decodeURIComponent(last).replace(/\.(meta4|metalink|torrent|magnet|sha256)$/i, '');
  return name || 'book.zim';
}

function flavourOf(filename: string): string {
  const match = filename.match(/_(maxi|nopic|mini)(?:_|\.)/i);
  return match ? match[1].toLowerCase() : '';
}

function toCollection(entry: CatalogEntry): CatalogCollection {
  const filename = filenameOf(entry.artifactUrl);
  const flavour = flavourOf(filename);
  return {
    id: entry.catalogEntryId,
    source: 'kiwix',
    filename,
    title: entry.title,
    language: entry.languageBcp47,
    tier: 'free',
    publisher: entry.publisher,
    sizeBytes: entry.artifactSizeBytes,
    sizeGib: Number((entry.artifactSizeBytes / GIB).toFixed(4)),
    articleCount: 0,
    description: entry.description,
    sha256: entry.artifactSha256 ?? undefined,
    acquisitionUrl: entry.artifactUrl,
    flavour,
    mediaBadge: flavour === 'nopic' || flavour === 'mini' ? 'Text only' : flavour === 'maxi' ? 'With pictures' : '',
  };
}

function withDeadline<T>(operation: Promise<T>, ms: number, message: string): Promise<T> {
  let timer: ReturnType<typeof setTimeout> | undefined;
  return Promise.race([
    operation,
    new Promise<never>((_resolve, reject) => {
      timer = setTimeout(() => reject(new Error(message)), ms);
    }),
  ]).finally(() => clearTimeout(timer)) as Promise<T>;
}

async function searchCatalog(args: {
  query: string;
  language?: string;
  category?: string;
  offset: number;
  limit: number;
}): Promise<CatalogPage> {
  const page = await withDeadline(
    invoke<CatalogPage>(
      'catalog_search',
      compact({
        query: args.query,
        languageBcp47: args.language,
        category: args.category,
        offset: args.offset,
        limit: args.limit,
      })
    ),
    20_000,
    'The public book list took too long to answer. Check your signal and search again.'
  );
  page.items.forEach(remember);
  return page;
}

async function entryFor(item: { id?: string; acquisitionUrl?: string; title?: string; language?: string }): Promise<CatalogEntry> {
  const known =
    (item.id && entriesById.get(item.id)) ||
    (item.acquisitionUrl && entriesByUrl.get(item.acquisitionUrl));
  if (known) return known;
  // Not seen this session (for example after a restart): find it again by title.
  if (item.title) {
    const page = await searchCatalog({ query: item.title, language: item.language, offset: 0, limit: 50 });
    const found =
      page.items.find((entry) => entry.catalogEntryId === item.id) ??
      page.items.find((entry) => entry.artifactUrl === item.acquisitionUrl);
    if (found) return found;
  }
  throw new Error('That book is no longer in the public list. Search for it again.');
}

function planArgs(entry: CatalogEntry, root: StorageDestination, budgetBytes: number, mode: 'uniform' | 'weighted') {
  return compact({
    catalogEntryId: entry.catalogEntryId,
    destinationStorageRootId: root.storageRootId,
    budgetBytes: budgetBytes > 0 ? Math.round(budgetBytes) : undefined,
    cutStrategy: mode === 'weighted' ? 'prefer_domain' : 'even',
    preferredDomain: mode === 'weighted' ? 'medicine' : undefined,
  });
}

const TERMINAL: ReadonlyArray<DownloadJob['state']> = ['completed', 'failed', 'cancelled'];

const catalog: CatalogPort = {
  /** The EnZIME packs are served by the web target's server; the shell has no such list. */
  async listEnzime() {
    return [];
  },

  async searchKiwix(query) {
    try {
      const page = await searchCatalog({
        query: query.q,
        language: query.lang === 'all' ? undefined : query.lang,
        category: query.q.trim() === '' && query.category !== 'default' ? query.category : undefined,
        offset: query.start,
        limit: query.count,
      });
      const all = page.items.map(toCollection);
      const items =
        query.media === 'text'
          ? all.filter((item) => item.flavour === 'nopic' || item.flavour === 'mini')
          : query.media === 'images'
          ? all.filter((item) => item.flavour !== 'nopic' && item.flavour !== 'mini')
          : all;
      return { items, total: page.total ?? items.length };
    } catch (raw) {
      throw new Error(sentence(raw, 'The public book list could not be reached.'));
    }
  },

  async planDynDon(query): Promise<PortResult<DynDonPlan>> {
    try {
      // Editions of one book share the part of the file name before the flavour and date.
      const stem = query.filename
        .replace(/\.zim$/i, '')
        .replace(/_(maxi|nopic|mini)?_?\d{4}-\d{2}$/i, '');
      const page = await searchCatalog({
        query: query.title,
        language: query.lang === 'all' ? undefined : query.lang,
        offset: 0,
        limit: 50,
      });
      const tiers: DynDonEdition[] = page.items
        .map(toCollection)
        .filter((item) => item.filename.startsWith(stem))
        .sort((a, b) => b.sizeBytes - a.sizeBytes)
        .map((item) => {
          const flavour = item.flavour ?? '';
          const textOnly = flavour === 'nopic' || flavour === 'mini';
          return {
            id: item.id,
            title: item.title,
            filename: item.filename,
            language: item.language,
            publisher: item.publisher ?? '',
            description: item.description,
            acquisitionUrl: item.acquisitionUrl ?? '',
            sizeBytes: item.sizeBytes,
            articleCount: item.articleCount,
            flavour,
            mediaBadge: item.mediaBadge ?? '',
            depthRank: flavour === 'mini' ? 30 : flavour === 'nopic' ? 70 : 100,
            depthLabel:
              flavour === 'mini'
                ? 'Opening sections only'
                : flavour === 'nopic'
                ? 'Every article, no pictures'
                : 'Every article with pictures',
            coverageSummary: item.description,
            fitsBudget: query.budgetBytes === 0 || item.sizeBytes <= query.budgetBytes,
            matchesMedia:
              query.media === 'auto' || (query.media === 'text' ? textOnly : !textOnly),
          };
        });
      const recommended =
        tiers.find((tier) => tier.fitsBudget && tier.matchesMedia) ??
        tiers.find((tier) => tier.fitsBudget) ??
        null;
      return {
        ok: true,
        value: {
          family: query.title,
          budgetBytes: query.budgetBytes,
          mode: query.mode,
          media: query.media,
          tiers,
          recommendedFilename: recommended?.filename ?? null,
          priorityCompanions: [],
        },
      };
    } catch (raw) {
      return { ok: false, error: sentence(raw, 'The list of smaller editions did not load.') };
    }
  },

  async previewCutToSize(query): Promise<PortResult<CutToSizePreview>> {
    try {
      const entry = await entryFor({ acquisitionUrl: query.url });
      const root = await activeRoot(true);
      const plan = await invoke<InstallPlan>(
        'install_plan',
        planArgs(entry, root, query.targetBytes, query.mode)
      );
      const sourceFilename = filenameOf(entry.artifactUrl);
      const megabytes = Math.max(1, Math.round(plan.finalBytes / (1024 * 1024)));
      return {
        ok: true,
        value: {
          mirror: entry.artifactUrl,
          sourceFilename,
          outFilename: sourceFilename.replace(/\.zim$/i, `_dyndon_${megabytes}mb.zim`),
          originalBytes: entry.artifactSizeBytes,
          originalEntries: plan.offlineCatalog?.totalEntries ?? 0,
          originalClusters: 0,
          remappedBytes: plan.finalBytes,
          remappedEntries: plan.offlineCatalog?.plannedArticleCount ?? 0,
          remappedClusters: 0,
          mode: query.mode,
          targetBytes: query.targetBytes,
        },
      };
    } catch (raw) {
      return {
        ok: false,
        error: sentence(raw, 'This book could not be measured, so it cannot be cut to size from here.'),
      };
    }
  },

  async resolveSource(url): Promise<PortResult<DownloadSource>> {
    try {
      const entry = await entryFor({ acquisitionUrl: url });
      return {
        ok: true,
        value: {
          fileName: filenameOf(entry.artifactUrl),
          sizeBytes: entry.artifactSizeBytes,
          digests: entry.artifactSha256 ? [{ algorithm: 'sha-256', hex: entry.artifactSha256 }] : [],
          mirrors: [entry.artifactUrl],
        },
      };
    } catch (raw) {
      return { ok: false, error: sentence(raw, 'The source of that book could not be found.') };
    }
  },

  async download(item, options): Promise<PortResult<DownloadResult>> {
    try {
      const entry = await entryFor(item);
      const root = await activeRoot(true);
      const before = new Set((await allPacks()).map((pack) => pack.packId));
      const budget = options?.cutToSize?.targetBytes ?? 0;
      const plan = await invoke<InstallPlan>(
        'install_plan',
        planArgs(entry, root, budget, options?.cutToSize?.mode ?? 'uniform')
      );

      const report = (job: DownloadJob | undefined, done: boolean) => {
        const total = job?.expectedSizeBytes || plan.downloadBytes || entry.artifactSizeBytes;
        const received = done ? total : Math.min(job?.bytesVerified ?? 0, total);
        options?.onProgress?.({
          receivedBytes: received,
          totalBytes: total,
          pct: done ? 100 : total > 0 ? Math.min(99, Math.round((received / total) * 100)) : 0,
        });
      };

      // `install_start` resolves when the shell has finished (or handed off) the transfer;
      // the job list is read alongside it so the person sees the bytes arrive.
      let settled: DownloadJob | undefined;
      let failure: unknown;
      const started = invoke<DownloadJob>('install_start', { installPlanId: plan.installPlanId })
        .then((job) => {
          settled = job;
        })
        .catch((raw) => {
          failure = raw;
        });

      let jobId: string | undefined;
      while (failure === undefined && !(settled && TERMINAL.includes(settled.state))) {
        await Promise.race([started, new Promise((resolve) => setTimeout(resolve, 900))]);
        if (failure !== undefined) break;
        if (settled) jobId = settled.downloadJobId;
        const page = await invoke<PageResult<DownloadJob>>('job_list', { offset: 0, limit: 20 }).catch(
          () => undefined
        );
        const current = jobId
          ? page?.items.find((job) => job.downloadJobId === jobId)
          : page?.items.find((job) => !TERMINAL.includes(job.state));
        if (current) {
          report(current, false);
          if (settled && TERMINAL.includes(current.state)) settled = current;
        }
      }

      if (failure !== undefined) {
        return { ok: false, error: sentence(failure, 'The download stopped before it finished.') };
      }
      if (!settled || settled.state !== 'completed') {
        return {
          ok: false,
          error:
            settled?.state === 'cancelled'
              ? 'The download was stopped. Nothing was added.'
              : sentence(settled?.errorDetail, 'The download stopped before it finished.'),
        };
      }
      report(settled, true);

      const after = await allPacks();
      const added = after.find((pack) => !before.has(pack.packId)) ?? after[0];
      return {
        ok: true,
        value: {
          zimId: added?.packId,
          keptBy: 'shell',
          sha256: plan.verification.expectedSha256 ?? undefined,
          keptPct:
            plan.finalBytes > 0 && entry.artifactSizeBytes > plan.finalBytes
              ? Math.max(1, Math.min(100, Math.round((plan.finalBytes / entry.artifactSizeBytes) * 100)))
              : undefined,
        },
      };
    } catch (raw) {
      return { ok: false, error: sentence(raw, 'The download did not start.') };
    }
  },
};

/* ── S7. Billing: the shell's signed, offline-checked licence ────────── */

const ENTITLEMENT_IDS = { proLite: 'pro_lite', localAi: 'pro_plus_local_ai' };
const GRACE_MS = 30 * 24 * 60 * 60 * 1000;

class BillingFailure extends Error {
  constructor(readonly code: string, message: string) {
    super(message);
  }
}

async function billingCall<T>(command: string, args?: Record<string, unknown>): Promise<T> {
  const envelope = await invoke<BillingEnvelope<T>>(command, args);
  if (!envelope.ok || envelope.value === undefined || envelope.value === null) {
    throw new BillingFailure(
      envelope.error?.code ?? 'internal',
      envelope.error?.message ?? 'The store did not answer.'
    );
  }
  return envelope.value;
}

function toSync(status: BillingStatus): EntitlementSync {
  const paid = status.decisions.filter(
    (decision) => decision.allowed && (decision.source === 'signed_artifact' || decision.source === 'grace_policy')
  );
  const localAi = paid.some((decision) => decision.capabilityKey === 'ask.local_inference');
  const tier = paid.length === 0 ? 'free' : localAi ? 'pro_plus_local_ai' : 'pro_lite';
  const now = Date.now();
  const validUntil = paid
    .map((decision) => decision.validUntilMs)
    .filter((ms): ms is number => typeof ms === 'number')
    .sort((a, b) => a - b)[0];
  return {
    ok: true,
    mode: 'live',
    verified: true,
    tier,
    provider: tier === 'free' ? 'free' : 'revenuecat_web',
    productId: null,
    entitlementId: tier === 'free' ? null : localAi ? ENTITLEMENT_IDS.localAi : ENTITLEMENT_IDS.proLite,
    store: null,
    managementUrl: null,
    willRenew: false,
    isSandbox: false,
    verifiedAtIso: new Date(now).toISOString(),
    subscriptionExpiresAtIso: null,
    graceExpiresAtIso: new Date(validUntil ?? now + GRACE_MS).toISOString(),
  };
}

function syncFailure(raw: unknown): EntitlementSync {
  const code = raw instanceof BillingFailure ? raw.code : 'internal';
  if (code === 'offline' || code === 'backend_unavailable') {
    return { ok: false, mode: 'offline', verified: false, error: 'No signal, so your plan stays as it is.' };
  }
  if (code === 'unsupported') {
    return {
      ok: false,
      mode: 'preview',
      verified: false,
      error: 'Buying is switched off in this build, so nothing was charged and nothing changed.',
    };
  }
  return { ok: false, mode: 'live', verified: false, error: sentence(raw, 'The store did not answer.') };
}

const billing: BillingPort = {
  async config() {
    let purchasing = false;
    try {
      purchasing = (await billingCall<BillingStatus>('billing_status')).purchasingEnabled;
    } catch {
      purchasing = false;
    }
    return {
      mode: purchasing ? 'live' : 'preview',
      entitlementIds: ENTITLEMENT_IDS,
      offeringId: 'default',
      hasHostedPaywall: false,
    };
  },

  async offerings() {
    try {
      const plans = await billingCall<Plan[]>('billing_plans');
      const packages = plans.map(
        (plan): BillingPackage => ({
          identifier: plan.id,
          productId: plan.id,
          title: plan.name,
          subtitle: '',
          formattedPrice: plan.priceLabel,
          periodLabel: plan.kind === 'lifetime' ? 'once' : 'subscription',
          isAnnual: plan.kind === 'lifetime',
        })
      );
      return { packages, creditPackages: [], hasHostedPaywall: false, hasCreditsPaywall: false };
    } catch (raw) {
      const failure = syncFailure(raw);
      return {
        packages: [],
        creditPackages: [],
        hasHostedPaywall: false,
        hasCreditsPaywall: false,
        error: failure.mode === 'preview' ? undefined : failure.error,
      };
    }
  },

  async purchase(_appUserId, packageIdentifier): Promise<PurchaseOutcome> {
    let licenseId: string;
    try {
      // Opens the checkout page in the device's browser and returns the licence it will sign.
      licenseId = (
        await billingCall<{ url: string; licenseId: string }>('billing_checkout', {
          planId: packageIdentifier,
        })
      ).licenseId;
    } catch (raw) {
      return { ok: false, error: syncFailure(raw).error ?? 'The checkout page did not open.' };
    }
    // The payment happens outside the app; ask for the signed licence until it arrives.
    const deadline = Date.now() + 3 * 60 * 1000;
    while (Date.now() < deadline) {
      await new Promise((resolve) => setTimeout(resolve, 5000));
      try {
        const result = toSync(await billingCall<BillingStatus>('entitlement_restore', { licenseId }));
        if (result.tier && result.tier !== 'free') return { ok: true, result };
      } catch {
        // Not paid yet, or no signal for a moment; keep asking until the deadline.
      }
    }
    return {
      ok: false,
      error:
        'The checkout page is open in your browser. Once it is paid, come back and tap Restore purchases.',
    };
  },

  async restore() {
    return billing.syncEntitlement('');
  },

  async syncEntitlement() {
    try {
      return toSync(await billingCall<BillingStatus>('entitlement_refresh'));
    } catch (raw) {
      return syncFailure(raw);
    }
  },

  async identify(newAppUserId) {
    try {
      return toSync(
        await billingCall<BillingStatus>('entitlement_restore', { licenseId: newAppUserId.trim() })
      );
    } catch (raw) {
      return syncFailure(raw);
    }
  },
};

/* ── S12. Shell ──────────────────────────────────────────────────────── */

const shell: ShellPort = {
  kind: /android/i.test(typeof navigator === 'undefined' ? '' : navigator.userAgent) ? 'android' : 'desktop',
  onBack(handler) {
    // The system back button steps the web view's history, which the interface mirrors
    // its screens into; each step arrives as `popstate`.
    const onPop = () => {
      handler();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  },
  async openExternal(url): Promise<PortResult> {
    try {
      await invoke('shell_open_external', { url });
      return { ok: true, value: undefined };
    } catch (raw) {
      return { ok: false, error: sentence(raw, 'The link did not open.') };
    }
  },
};

export const tauriPlatform: EnzimePlatform = {
  shell,
  kv,
  books: idbBooks,
  space,
  catalog,
  importFile: webviewImportFile,
  exportFile: {
    ...webviewExportFile,
    // A link the web view follows does not end in a saved file on Android; the shell writes it.
    async saveText(filename, _mimeType, content) {
      try {
        const savedTo = await invoke<string>('export_save_text', { filename, content });
        return { ok: true, value: { savedTo } };
      } catch (raw) {
        return { ok: false, error: sentence(raw, 'The file was not saved.') };
      }
    },
  },
  billing,
  speech: webviewSpeech,
  capture: webviewCapture,
  connectivity: makeConnectivity({
    async offlineReady() {
      return true;
    },
    promptInstall: null,
  }),
  library,
};
