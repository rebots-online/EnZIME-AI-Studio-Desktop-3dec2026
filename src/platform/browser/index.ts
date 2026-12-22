/**
 * Browser adapter: the Web target. State and book files live in IndexedDB;
 * catalogues are reached through the same-origin `/api` addresses when a
 * server is present. Opening and reading a book needs no server.
 */
import { computeSha256Hex } from '../../lib/storageDb';
import type { CatalogCollection } from '../../types/enzime';
import type {
  SynthesisAnswer,
  SynthesisPort,
  BookStorePort,
  CatalogPort,
  CutToSizePreview,
  CutToSizeQuery,
  DownloadOptions,
  DownloadResult,
  DownloadSource,
  DynDonPlan,
  EnzimePlatform,
  KeyValuePort,
  LibraryPort,
  PlatformKind,
  PortResult,
  ShellPort,
  StorageSpacePort,
} from '../ports';
import {
  makeConnectivity,
  webviewCapture,
  webviewExportFile,
  webviewFreeBytes,
  webviewImportFile,
  webviewSpeech,
} from '../webview/device';
import { browserBilling, presentBrowserPaywall } from './billing';
import { idbDeleteZimBlob, idbGet, idbGetZimBlob, idbSaveZimBlob, idbSet } from './idb';

const GIB = 1024 * 1024 * 1024;
/** Above this size a browser tab cannot hold the book in memory, so it goes to the downloads folder. */
const BROWSER_RAM_MOUNT_LIMIT = 256 * 1024 * 1024;

const kv: KeyValuePort = {
  get: idbGet,
  set: idbSet,
};

export const idbBooks: BookStorePort = {
  save: idbSaveZimBlob,
  read: idbGetZimBlob,
  remove: idbDeleteZimBlob,
  async sha256(zimId) {
    const bytes = await idbGetZimBlob(zimId);
    if (!bytes) throw new Error('The ZIM file is no longer on this device.');
    return computeSha256Hex(bytes);
  },
};

const BROWSER_PLACE_ID = 'loc-idb';

const space: StorageSpacePort = {
  freeBytes: webviewFreeBytes,
  async listLocations() {
    let total: number | null = null;
    try {
      total = (await navigator.storage?.estimate?.())?.quota ?? null;
    } catch {
      total = null;
    }
    return [
      {
        id: BROWSER_PLACE_ID,
        name: 'This browser',
        freeBytes: await webviewFreeBytes(),
        totalBytes: total,
        removable: false,
      },
    ];
  },
  async setActiveLocation(id) {
    if (id !== BROWSER_PLACE_ID) throw new Error('That storage place is not on this device.');
  },
};

async function getJson<T>(url: string): Promise<{ ok: boolean; status: number; data: T }> {
  const resp = await fetch(url, { headers: { Accept: 'application/json' } });
  const data = (await resp.json()) as T;
  return { ok: resp.ok, status: resp.status, data };
}

function cutStreamUrl(query: CutToSizeQuery, preview: boolean): string {
  return `/api/catalog/kiwix/dyndon-stream?url=${encodeURIComponent(query.url)}&targetBytes=${
    query.targetBytes
  }&mode=${encodeURIComponent(query.mode)}${preview ? '&preview=1' : ''}`;
}

function downloadEndpoint(item: CatalogCollection, options?: DownloadOptions): string {
  if (options?.cutToSize) return cutStreamUrl(options.cutToSize, false);
  if (item.source === 'enzime') {
    const base = `/api/catalog/download?source=enzime&id=${encodeURIComponent(item.id)}`;
    const depth = options?.depthPct;
    if (depth && depth < 100) {
      const domains = options?.priorityDomains?.length
        ? `&priorityDomains=${options.priorityDomains.map(encodeURIComponent).join(',')}`
        : '';
      return `${base}&depthPct=${depth}${domains}`;
    }
    return base;
  }
  return `/api/catalog/download?source=kiwix&url=${encodeURIComponent(item.acquisitionUrl || '')}`;
}

const catalog: CatalogPort = {
  async listEnzime() {
    const { ok, status, data } = await getJson<{ items?: Array<Record<string, unknown>> }>(
      '/api/catalog/enzime'
    );
    if (!ok) throw new Error(`The EnZIME ZIM list did not load (HTTP ${status}).`);
    return (data.items ?? []).map((it): CatalogCollection => {
      const sizeBytes = Number(it.sizeBytes ?? 0);
      return {
        id: String(it.id),
        source: 'enzime',
        filename: String(it.filename),
        title: String(it.title),
        language: String(it.language ?? 'en'),
        tier: it.tier === 'pro_lite' ? 'pro_lite' : 'free',
        publisher: String(it.publisher ?? 'EnZIME'),
        sizeBytes,
        sizeGib: Number((sizeBytes / GIB).toFixed(4)),
        articleCount: Number(it.articleCount ?? 0),
        description: String(it.description ?? ''),
        domains: Array.isArray(it.domains) ? (it.domains as string[]) : [],
        sha256: String(it.sha256 ?? ''),
      };
    });
  },

  async searchKiwix(query) {
    const url = `/api/catalog/kiwix?q=${encodeURIComponent(query.q)}&lang=${encodeURIComponent(
      query.lang
    )}&media=${encodeURIComponent(query.media)}&category=${encodeURIComponent(
      query.category
    )}&start=${query.start}&count=${query.count}`;
    const { ok, status, data } = await getJson<{
      error?: string;
      totalResults?: number;
      entries?: Array<{
        id: string;
        title: string;
        filename: string;
        description: string;
        language: string;
        publisher: string;
        acquisitionUrl: string;
        advertisedSizeBytes: number;
        articleCount?: number;
        flavour?: string;
        mediaBadge?: string;
        featured?: boolean;
      }>;
    }>(url);
    if (!ok || data.error) {
      throw new Error(data.error || `The ZIM list returned HTTP ${status}`);
    }
    const items = (data.entries ?? []).map(
      (entry): CatalogCollection => ({
        id: entry.id,
        source: 'kiwix',
        filename: entry.filename,
        title: entry.title,
        language: entry.language,
        tier: 'free',
        publisher: entry.publisher,
        sizeBytes: entry.advertisedSizeBytes,
        sizeGib: Number((entry.advertisedSizeBytes / GIB).toFixed(4)),
        articleCount: entry.articleCount ?? 0,
        description: entry.description,
        acquisitionUrl: entry.acquisitionUrl,
        flavour: entry.flavour,
        mediaBadge: entry.mediaBadge,
        featured: entry.featured,
      })
    );
    return { items, total: data.totalResults ?? items.length };
  },

  async planDynDon(query): Promise<PortResult<DynDonPlan>> {
    const url = `/api/catalog/kiwix/dyndon-plan?filename=${encodeURIComponent(
      query.filename
    )}&title=${encodeURIComponent(query.title)}&lang=${encodeURIComponent(
      query.lang || 'en'
    )}&budgetBytes=${query.budgetBytes}&media=${encodeURIComponent(
      query.media
    )}&mode=${encodeURIComponent(query.mode)}`;
    try {
      const { data } = await getJson<DynDonPlan & { error?: string }>(url);
      if (data.error) return { ok: false, error: data.error };
      return { ok: true, value: data };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'The list of smaller editions did not load.',
      };
    }
  },

  async previewCutToSize(query): Promise<PortResult<CutToSizePreview>> {
    try {
      const { data } = await getJson<CutToSizePreview & { ok?: boolean; error?: string }>(
        cutStreamUrl(query, true)
      );
      if (!data.ok || data.error) {
        return {
          ok: false,
          error:
            data.error ||
            'The server did not send the map of this ZIM, so it cannot be cut to size from here.',
        };
      }
      return { ok: true, value: data };
    } catch (err) {
      return {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : 'The download server did not answer, so this ZIM cannot be cut to size from here.',
      };
    }
  },

  async resolveSource(url): Promise<PortResult<DownloadSource>> {
    try {
      const { ok, data } = await getJson<DownloadSource & { error?: string }>(
        `/api/catalog/kiwix/resolve?url=${encodeURIComponent(url)}`
      );
      if (!ok) return { ok: false, error: data.error || 'The mirror list did not load.' };
      return { ok: true, value: data };
    } catch {
      return { ok: false, error: 'The mirror list did not load.' };
    }
  },

  outsideSaveUrl(item, mirror) {
    if (mirror) return mirror;
    return item.source === 'enzime'
      ? `/api/catalog/download?source=enzime&id=${encodeURIComponent(item.id)}`
      : `/api/catalog/download?source=kiwix&url=${encodeURIComponent(item.acquisitionUrl || '')}&redirect=1`;
  },

  async download(item, options): Promise<PortResult<DownloadResult>> {
    const endpoint = downloadEndpoint(item, options);
    try {
      if (item.sizeBytes > BROWSER_RAM_MOUNT_LIMIT) {
        const link = document.createElement('a');
        link.href = endpoint;
        link.download = item.filename;
        document.body.appendChild(link);
        link.click();
        link.remove();
        return { ok: true, value: { savedToDisk: true } };
      }

      const resp = await fetch(endpoint);
      if (!resp.ok) {
        let detail = `Download failed (HTTP ${resp.status})`;
        try {
          const errJson = (await resp.json()) as { error?: string };
          if (errJson.error) detail = errJson.error;
        } catch {
          // keep the status line
        }
        return { ok: false, error: detail };
      }

      const totalBytes = Number(resp.headers.get('Content-Length') || item.sizeBytes || 0);
      const publishedSha =
        resp.headers.get('X-Enzime-Sha256') ||
        resp.headers.get('X-Enzime-Expected-Sha256') ||
        item.sha256 ||
        '';
      const clustersKept = Number(resp.headers.get('X-Enzime-Dyndon-Clusters-Kept') || 0);
      const clustersOriginal = Number(resp.headers.get('X-Enzime-Dyndon-Clusters-Original') || 0);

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
            options?.onProgress?.({
              receivedBytes: received,
              totalBytes,
              pct: totalBytes > 0 ? Math.min(99, Math.round((received / totalBytes) * 100)) : 0,
            });
          }
        }
        bytes = new Uint8Array(received);
        let offset = 0;
        for (const chunk of chunks) {
          bytes.set(chunk, offset);
          offset += chunk.byteLength;
        }
        options?.onProgress?.({
          receivedBytes: received,
          totalBytes: Math.max(totalBytes, received),
          pct: 100,
        });
      } else {
        bytes = new Uint8Array(await resp.arrayBuffer());
      }

      const sha256 = await computeSha256Hex(bytes);
      if (publishedSha && publishedSha.toLowerCase() !== sha256.toLowerCase()) {
        return { ok: false, error: 'The download arrived damaged. Download it again.' };
      }

      const zimId = item.filename.toLowerCase().endsWith('.zim') ? item.filename : `${item.filename}.zim`;
      await idbSaveZimBlob(zimId, bytes);
      return {
        ok: true,
        value: {
          zimId,
          keptBy: 'store',
          sha256,
          keptPct:
            options?.cutToSize && clustersOriginal > 0
              ? Math.max(1, Math.min(100, Math.round((clustersKept / clustersOriginal) * 100)))
              : undefined,
        },
      };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : 'The connection dropped during the download.',
      };
    }
  },
};

const library: LibraryPort = {
  keepsBooks: false,
  async list() {
    return [];
  },
  async open() {
    throw new Error('ZIMs on this device are opened from the ZIM store.');
  },
  async article() {
    throw new Error('ZIMs on this device are opened from the ZIM store.');
  },
  async searchTitles() {
    return { items: [], hasMore: false };
  },
  async searchText() {
    return { items: [], hasMore: false, complete: true };
  },
  async remove() {
    // Nothing is kept here; books are removed from the book store.
  },
};

const synthesis: SynthesisPort = {
  async available() {
    return { hosted: true, onDevice: false };
  },
  async ask(request) {
    try {
      const resp = await fetch('/api/synthesis', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(request),
      });
      const data = (await resp.json()) as Partial<SynthesisAnswer> & { error?: string };
      if (!resp.ok || data.error) {
        return { ok: false, error: data.error || `The online assistant did not answer (HTTP ${resp.status}).` };
      }
      return {
        ok: true,
        value: {
          modelId: data.modelId ?? request.requestedModel ?? '',
          latencyMs: data.latencyMs ?? 0,
          provider: 'hosted_gemini',
          answer: data.answer ?? '',
          stations: data.stations ?? [],
          billing: data.billing,
        },
      };
    } catch (err) {
      return { ok: false, error: err instanceof Error ? err.message : 'The online assistant did not answer.' };
    }
  },
};

function browserKind(): PlatformKind {
  const standalone =
    typeof window !== 'undefined' &&
    (window.matchMedia('(display-mode: standalone)').matches ||
      (window.navigator as unknown as { standalone?: boolean }).standalone === true);
  return standalone ? 'pwa' : 'web';
}

const shell: ShellPort = {
  kind: browserKind(),
  onBack(handler) {
    // The browser's own back button already walks the screen history (EnzimeContext
    // mirrors screens into it); the handler is offered every back step.
    const onPop = () => {
      handler();
    };
    window.addEventListener('popstate', onPop);
    return () => window.removeEventListener('popstate', onPop);
  },
  presentNativePaywall: presentBrowserPaywall,
  async openExternal(url): Promise<PortResult> {
    const opened = window.open(url, '_blank', 'noopener,noreferrer');
    return opened === null
      ? { ok: false, error: 'The link did not open. Allow new tabs for this page and tap it again.' }
      : { ok: true, value: undefined };
  },
};

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>;
  userChoice: Promise<{ outcome: 'accepted' | 'dismissed'; platform: string }>;
}

let deferredInstall: BeforeInstallPromptEvent | null = null;
if (typeof window !== 'undefined') {
  window.addEventListener('beforeinstallprompt', (event) => {
    event.preventDefault();
    deferredInstall = event as BeforeInstallPromptEvent;
  });
  window.addEventListener('appinstalled', () => {
    deferredInstall = null;
  });
}

export const browserPlatform: EnzimePlatform = {
  shell,
  kv,
  books: idbBooks,
  space,
  catalog,
  importFile: webviewImportFile,
  exportFile: webviewExportFile,
  billing: browserBilling,
  speech: webviewSpeech,
  capture: webviewCapture,
  connectivity: makeConnectivity({
    async offlineReady() {
      return typeof navigator !== 'undefined' && 'serviceWorker' in navigator
        ? Boolean(navigator.serviceWorker.controller)
        : false;
    },
    async promptInstall() {
      if (!deferredInstall) return false;
      await deferredInstall.prompt();
      const { outcome } = await deferredInstall.userChoice;
      if (outcome === 'accepted') deferredInstall = null;
      return outcome === 'accepted';
    },
  }),
  library,
  synthesis,
};
