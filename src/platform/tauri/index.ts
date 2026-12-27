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
import { listen } from '@tauri-apps/api/event';
import { KOKORO_MODEL_REPO, kokoroTts } from '../../lib/kokoroClient';
import { looksLikeZimResource } from '../../lib/zimResourceName';
import type { CatalogCollection } from '../../types/enzime';
import { idbBooks } from '../browser';
import { idbListZimIds } from '../browser/idb';
import type {
  BillingPackage,
  BillingPort,
  BookStorePort,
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
  NoteRecord,
  NotesPort,
  ShellPort,
  StoragePlace,
  StorageSpacePort,
} from '../ports';
import { NotAPageError } from '../ports';
import {
  makeConnectivity,
  webviewCapture,
  webviewExportFile,
  webviewImportFile,
  webviewSpeech,
} from '../webview/device';
import { sharedModelUrls } from './sharedModels';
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

/* ── S2. ZIM store: the shared mba.robin folder ──────────────────────── */

const hexName = (name: string) =>
  Array.from(new TextEncoder().encode(name), (b) => b.toString(16).padStart(2, '0')).join('');
const isMissing = (raw: unknown) => String(raw).includes('shared_zim_missing');
/** Android before the person allows file access: the ZIM stays in the app until then. */
const noAccess = (raw: unknown) => String(raw).includes('shared_storage_access_required');

/**
 * Imported and cut-to-size ZIM files live in the shared folder every one of
 * our apps reads (`<root>/zim/`). A ZIM still in this web view's own storage from
 * an earlier version is copied over the first time it is read; the shell checks
 * the copy before it counts, and the original is kept.
 */
const sharedZims: BookStorePort = {
  async save(zimId, bytes) {
    try {
      await invoke('zim_save', bytes, { headers: { 'x-zim-name-hex': hexName(zimId) } });
    } catch (raw) {
      if (!noAccess(raw)) throw raw;
      // Kept in the app for now and copied to the shared folder once access is allowed.
      await idbBooks.save(zimId, bytes);
      invoke('shared_storage_request_access').catch(() => undefined);
    }
  },
  async read(zimId) {
    try {
      return new Uint8Array(await invoke<ArrayBuffer>('zim_read', { name: zimId }));
    } catch (raw) {
      if (!isMissing(raw) && !noAccess(raw)) throw raw;
      if (noAccess(raw)) return idbBooks.read(zimId);
    }
    const original = await idbBooks.read(zimId);
    if (original) await sharedZims.save(zimId, original);
    return original;
  },
  async readRange(zimId, offset, length) {
    try {
      return new Uint8Array(await invoke<ArrayBuffer>('zim_read_range', { name: zimId, offset, length }));
    } catch (raw) {
      if (!isMissing(raw) && !noAccess(raw)) throw raw;
      const whole = await sharedZims.read(zimId);
      if (!whole) throw new Error('The ZIM file is no longer on this device.');
      return whole.slice(offset, offset + length);
    }
  },
  async remove(zimId) {
    await invoke('zim_remove', { name: zimId }).catch((raw) => {
      if (!noAccess(raw)) throw raw;
    });
    await idbBooks.remove(zimId);
  },
  async sha256(zimId) {
    try {
      if (!(await invoke<boolean>('zim_exists', { name: zimId }))) await sharedZims.read(zimId);
      return await invoke<string>('zim_sha256', { name: zimId });
    } catch (raw) {
      if (!noAccess(raw)) throw raw;
      return idbBooks.sha256(zimId);
    }
  },
  async saveFile(zimId, file) {
    const token = await invoke<string>('zim_stream_begin', { name: zimId });
    try {
      const piece = 8 * 1024 * 1024;
      for (let at = 0; at < file.size; at += piece) {
        const bytes = new Uint8Array(await file.slice(at, at + piece).arrayBuffer());
        await invoke('zim_stream_chunk', bytes, { headers: { 'x-stream-token': token } });
      }
    } catch (err) {
      await invoke('zim_stream_commit', { token, cancel: true }).catch(() => undefined);
      throw err;
    }
    await invoke('zim_stream_commit', { token });
  },
};

/** This app's notes as one file each in its private storage (see `NotesPort`). */
const noteFiles: NotesPort = {
  list: () => invoke<NoteRecord[]>('notes_list'),
  put: (id, record) => invoke<boolean>('note_put', { id, record }),
};

/** Copies every ZIM an earlier version kept in the web view into the shared folder. */
export async function moveZimsToSharedFolder(): Promise<void> {
  for (const zimId of await idbListZimIds()) {
    if (await invoke<boolean>('zim_exists', { name: zimId })) continue;
    const bytes = await idbBooks.read(zimId);
    if (bytes) await sharedZims.save(zimId, bytes);
  }
}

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
  if (!root) throw new Error('This device has no storage the app can write ZIMs to.');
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
      throw new Error(sentence(raw, 'That ZIM did not open.'));
    }
  },
  async article(zimId, articleKey) {
    try {
      const article = await invoke<ArticleResponse>('reader_article', {
        packId: zimId,
        articleKey,
      });
      // Only a page of text can be read. Anything else (a PDF, a picture) is refused here, and the
      // Reader then lands on search instead.
      if (article.mimeType && !/^(?:text\/|application\/xhtml)/i.test(article.mimeType.trim())) {
        throw new NotAPageError('That entry is not a page.');
      }
      // The shell sends one record per link, with a key it guessed from the link's text. The key is
      // worked out here from the link itself instead, so that the namespace the link names, a
      // leading slash, %20 and the like are each read once and in one place.
      // No prototype, so a link named like an object's own members is only ever a link.
      const linkByHref: Record<string, string> = Object.create(null);
      // Links are read from where the page really is: after a redirect that is not the key asked for.
      const baseKey = article.articleKey || articleKey;
      const pageNamespace = /^[A-Z]\//.test(baseKey) ? baseKey[0] : 'A';
      const pageFolder = baseKey.replace(/^[A-Z]\//, '').split('/').slice(0, -1);
      for (const link of article.internalLinks) {
        // The part after # or ? is not part of a page's name.
        let path = link.href.trim().replace(/[#?].*$/, '');
        // Links that leave the ZIM, and those that stay on this page, lead to no article.
        if (!path || path.startsWith('//') || /^[a-z][a-z0-9+.-]*:/i.test(path)) continue;
        try {
          // Names in a ZIM are plain text; a link spells a space as %20.
          path = decodeURIComponent(path);
        } catch {
          // A bare percent sign can be part of a name: keep it as written.
        }
        // A link that begins with `/` starts at the top; that slash is not part of the name.
        const fromTop = path.startsWith('/');
        if (fromTop) path = path.slice(1);
        // `A/` and `C/` hold articles. Any other namespace holds pictures, styles and the like.
        const named = /^([A-Z])\/(.*)$/.exec(path);
        if (named && named[1] !== 'A' && named[1] !== 'C') continue;
        let namespace = named ? named[1] : pageNamespace;
        const rest = named ? named[2] : path;
        // `./` and `../` are read as a browser reads them. A closing slash stays, as it can be part
        // of a name, and so does an empty piece between two slashes: `docs//guide` is its own name.
        // A link that names neither a namespace nor the top starts in the folder of this page.
        const parts: string[] = named || fromTop ? [] : [...pageFolder];
        const pieces = rest.split('/');
        // A link that ends in `/`, `.` or `..` names a folder, and a folder's key ends in a slash.
        const toFolder = rest.endsWith('/') || /(?:^|\/)\.\.?$/.test(rest);
        if (rest.endsWith('/')) pieces.pop();
        // `..` from the top folder of a namespace climbs out of it: `../A/Guide` on `A/Home` then
        // names its namespace again, as older ZIMs write their links.
        let climbedOut = false;
        for (const piece of pieces) {
          if (piece === '.') continue;
          if (piece === '..') {
            if (parts.length === 0 && !named && !fromTop) climbedOut = true;
            parts.pop();
          } else parts.push(piece);
        }
        if (climbedOut && parts.length > 1 && /^[A-Z]$/.test(parts[0])) {
          namespace = parts.shift()!;
          if (namespace !== 'A' && namespace !== 'C') continue;
        }
        const name = parts.join('/');
        if (!name) continue;
        linkByHref[link.href] = `${namespace}/${name}${toFolder ? '/' : ''}`;
      }
      return {
        articleKey,
        title: article.title,
        html: article.rawHtml,
        // The newer layout keeps pictures and styles beside the articles, and the shell does not
        // say what an entry is. Every link keeps its key, since one that cannot open now lands on
        // search; only the list of articles to offer leaves out names that end like a file.
        links: [...new Set(Object.values(linkByHref))].filter((k) => !looksLikeZimResource(k)),
        linkByHref,
      };
    } catch (raw) {
      if (raw instanceof NotAPageError) throw raw;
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
  async searchText(zimId, query, offset, limit) {
    const page = await invoke<{
      items: Array<{ articleKey: string; title: string; snippet: string }>;
      hasMore: boolean;
      complete: boolean;
    }>('reader_search_text', { packId: zimId, query, offset, limit });
    return {
      items: page.items.map((i) => ({ articleKey: i.articleKey, title: i.title, snippet: i.snippet })),
      hasMore: page.hasMore,
      complete: page.complete,
    };
  },
  async remove(zimId) {
    try {
      await invoke('pack_remove', { packId: zimId });
    } catch (raw) {
      throw new Error(sentence(raw, 'That ZIM was not removed.'));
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
  return name || 'download.zim';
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
    'The ZIM list took too long to answer. Check your signal and search again.'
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
  throw new Error('That ZIM is no longer in the list. Search for it again.');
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
      throw new Error(sentence(raw, 'The ZIM list could not be reached.'));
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
        error: sentence(raw, 'This ZIM could not be measured, so it cannot be cut to size from here.'),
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
      return { ok: false, error: sentence(raw, 'The source of that ZIM could not be found.') };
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
      error: 'The billing service is unavailable. Try again when connected.',
    };
  }
  return { ok: false, mode: 'live', verified: false, error: sentence(raw, 'The store did not answer.') };
}

/* ── S7. Billing: Google Play through RevenueCat (Android) ───────────── */

interface StoreStatus {
  available: boolean;
  liveKey?: boolean | null;
}
interface StoreEntitlement {
  identifier: string;
  productIdentifier: string;
  willRenew: boolean;
  isSandbox: boolean;
  store: string;
  expiresAtMs?: number;
}
interface StoreCustomer {
  appUserId: string;
  entitlements: StoreEntitlement[];
  managementUrl?: string;
}
interface StorePackage {
  identifier: string;
  productId: string;
  title: string;
  description: string;
  formattedPrice: string;
  periodIso?: string;
}

const STORE_OFFERING = 'default';
let storeStatus: Promise<StoreStatus> | null = null;

/** Asked once per run: whether this build sells through Google Play. */
function playStore(): Promise<StoreStatus> {
  storeStatus ??= invoke<StoreStatus>('store_status').catch(() => ({ available: false }));
  return storeStatus;
}

const PERIOD_LABELS: Record<string, string> = {
  P1Y: 'per year',
  P1M: 'per month',
  P6M: 'every 6 months',
  P3M: 'every 3 months',
  P1W: 'per week',
};

function storePackage(pkg: StorePackage): BillingPackage {
  const once = !pkg.periodIso;
  return {
    identifier: pkg.identifier,
    productId: pkg.productId,
    title: pkg.title,
    subtitle: pkg.description,
    formattedPrice: pkg.formattedPrice,
    periodLabel: once ? 'once' : (PERIOD_LABELS[pkg.periodIso ?? ''] ?? 'subscription'),
    isAnnual: once || pkg.periodIso === 'P1Y',
  };
}

/** Yearly, monthly, pay-once, then anything else. */
function packageRank(pkg: BillingPackage): number {
  if (pkg.periodLabel === 'per year') return 0;
  if (pkg.periodLabel === 'per month') return 1;
  if (pkg.periodLabel === 'once') return 2;
  return 3;
}

function confirmPlayPurchase(customer: StoreCustomer): PurchaseOutcome {
  const result = storeSync(customer);
  if (!result.verified || result.tier === 'free' || !result.tier || result.isSandbox) {
    return { ok: false, error: 'Live access is unconfirmed. Check Google Play and restore purchases before paying again.' };
  }
  return { ok: true, result };
}

function storeSync(customer: StoreCustomer): EntitlementSync {
  customer = { ...customer, entitlements: customer.entitlements.filter((item) => !item.isSandbox) };
  const localAi = customer.entitlements.find((e) => e.identifier === ENTITLEMENT_IDS.localAi);
  const proLite = customer.entitlements.find((e) => e.identifier === ENTITLEMENT_IDS.proLite);
  const held = localAi ?? proLite;
  const now = Date.now();
  return {
    ok: true,
    mode: 'live',
    verified: true,
    tier: localAi ? 'pro_plus_local_ai' : proLite ? 'pro_lite' : 'free',
    provider: held ? 'revenuecat_play' : 'free',
    productId: held?.productIdentifier ?? null,
    entitlementId: held?.identifier ?? null,
    store: held ? 'play_store' : null,
    managementUrl: customer.managementUrl ?? null,
    willRenew: held?.willRenew ?? false,
    isSandbox: held?.isSandbox ?? false,
    verifiedAtIso: new Date(now).toISOString(),
    subscriptionExpiresAtIso: held?.expiresAtMs ? new Date(held.expiresAtMs).toISOString() : null,
    graceExpiresAtIso: new Date(now + GRACE_MS).toISOString(),
  };
}

/** The shell rejects with one line that starts with a code, e.g. `store_offline: …`. */
function storeFailure(raw: unknown): EntitlementSync & { cancelled?: boolean } {
  const text = typeof raw === 'string' ? raw : raw instanceof Error ? raw.message : '';
  if (text.startsWith('store_cancelled')) {
    return { ok: false, mode: 'live', verified: false, cancelled: true, error: 'Closed without buying. Nothing was charged.' };
  }
  if (text.startsWith('store_offline')) {
    return { ok: false, mode: 'offline', verified: false, error: 'No signal, so your plan stays as it is.' };
  }
  if (text.startsWith('store_not_configured')) {
    return {
      ok: false,
      mode: 'live',
      verified: false,
      error: 'Google Play could not start. Reopen EnZIME and try Restore purchases.',
    };
  }
  if (text.startsWith('store_unavailable')) {
    return { ok: false, mode: 'live', verified: false, error: 'Google Play did not offer this plan. Nothing was charged.' };
  }
  return { ok: false, mode: 'live', verified: false, error: 'Payment status is unknown. Check Google Play and restore purchases before trying again.' };
}

async function storeCustomer(command: string, args?: Record<string, unknown>): Promise<EntitlementSync> {
  try {
    return storeSync(await invoke<StoreCustomer>(command, args));
  } catch (raw) {
    return storeFailure(raw);
  }
}

const billing: BillingPort = {
  async config() {
    const store = await playStore();
    if (store.available) {
      return {
        mode: 'live',
        entitlementIds: ENTITLEMENT_IDS,
        offeringId: STORE_OFFERING,
        hasHostedPaywall: true,
        liveKey: store.liveKey ?? undefined,
      };
    }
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

  async offerings(appUserId) {
    if ((await playStore()).available) {
      try {
        await invoke('store_configure', { appUserId });
        const offering = await invoke<{ packages: StorePackage[] }>('store_offerings', {
          offeringId: STORE_OFFERING,
        });
        const packages = offering.packages.map(storePackage).sort((a, b) => packageRank(a) - packageRank(b));
        return { packages, hasHostedPaywall: true };
      } catch (raw) {
        const failure = storeFailure(raw);
        return {
          packages: [],
          hasHostedPaywall: false,
          error: failure.mode === 'preview' ? undefined : failure.error,
        };
      }
    }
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
      return { packages, hasHostedPaywall: false };
    } catch (raw) {
      const failure = syncFailure(raw);
      return {
        packages: [],
        hasHostedPaywall: false,
        error: failure.mode === 'preview' ? undefined : failure.error,
      };
    }
  },

  async purchase(_appUserId, packageIdentifier): Promise<PurchaseOutcome> {
    if ((await playStore()).available) {
      try {
        const customer = await invoke<StoreCustomer>('store_purchase', {
          offeringId: STORE_OFFERING,
          packageId: packageIdentifier,
        });
        return confirmPlayPurchase(customer);
      } catch (raw) {
        const failure = storeFailure(raw);
        return { ok: false, cancelled: failure.cancelled, error: failure.error ?? 'Check Google Play and restore purchases before retrying.' };
      }
    }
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
    if ((await playStore()).available) return storeCustomer('store_restore');
    return billing.syncEntitlement('');
  },

  async syncEntitlement() {
    if ((await playStore()).available) return storeCustomer('store_customer');
    try {
      return toSync(await billingCall<BillingStatus>('entitlement_refresh'));
    } catch (raw) {
      return syncFailure(raw);
    }
  },

  async identify(newAppUserId) {
    if ((await playStore()).available) {
      return storeCustomer('store_identify', { appUserId: newAppUserId.trim() });
    }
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
  // The paywall designed in the RevenueCat dashboard, full screen, on Android.
  async presentNativePaywall(appUserId): Promise<PurchaseOutcome> {
    try {
      await invoke('store_configure', { appUserId });
      const closed = await invoke<{ result: 'purchased' | 'restored' | 'cancelled'; customer?: StoreCustomer }>(
        'store_present_paywall',
        { offeringId: STORE_OFFERING }
      );
      if (closed.result === 'cancelled') {
        return { ok: false, cancelled: true, error: 'Closed without buying. Nothing was charged.' };
      }
      if (!closed.customer) return { ok: false, error: 'Restore purchases to confirm your Google Play access.' };
      return confirmPlayPurchase(closed.customer);
    } catch (raw) {
      const failure = storeFailure(raw);
      return { ok: false, cancelled: failure.cancelled, error: failure.error ?? 'Check Google Play and restore purchases before retrying.' };
    }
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
  books: sharedZims,
  notes: noteFiles,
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
  assistantStore:
    import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true'
      ? {
          offers: async (...args) => (await playStore()).available ? (await import('./assistantStore')).playOffers(...args) : null,
          buy: async (...args) => (await import('./assistantStore')).buyPlayOffer(...args),
        }
      : undefined,
  // The assistant's edition only; the lite build leaves this code out.
  localModels:
    import.meta.env.VITE_ENABLE_SYNTHESIS_CHATBOT === 'true'
      ? { open: async (...args) => (await import('./localModels')).openSharedModel(...args) }
      : undefined,
};

/* ── Shared model files ──────────────────────────────────────────────── */

/**
 * The read-aloud voice lives in the shared storage all our apps use
 * (`mba.robin`). The shell reuses a copy another app already stored and
 * downloads only what is missing; the voice worker then reads the files there.
 */
export function connectSharedVoiceModel(): void {
  kokoroTts.setModelSource((files, onProgress) =>
    sharedModelUrls(KOKORO_MODEL_REPO, files, onProgress, { name: 'read-aloud voice', retry: 'press play' })
  );
}
