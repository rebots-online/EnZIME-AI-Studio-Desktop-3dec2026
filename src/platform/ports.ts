/**
 * Platform ports: the one contract between the EnZIME UI and whatever sits
 * underneath it (browser/PWA, Tauri Android, Tauri desktop).
 *
 * The UI needs exactly these capabilities. Each shell supplies one
 * implementation of `EnzimePlatform`. Full description, including where each
 * call is made from today, is in DOCS/UI_BACKEND_SEAMS.md.
 *
 * This file is types only. The web implementation still lives inline in the
 * places listed in that document; moving it behind these ports is a refactor
 * that changes no screen.
 */
import type { CatalogCollection } from '../types/enzime';
import type { BillingPackageOption, BillingRuntimeConfig, SyncedEntitlementResult } from '../lib/revenuecat';

export type PlatformKind = 'web' | 'pwa' | 'android' | 'desktop';

export type PortResult<T = void> = { ok: true; value: T } | { ok: false; error: string };

export interface TransferProgress {
  receivedBytes: number;
  totalBytes: number;
  pct: number;
}

/** S1. Small structured state: the whole workspace, as one JSON value per key. */
export interface KeyValuePort {
  get<T>(key: string): Promise<T | undefined>;
  set<T>(key: string, value: T): Promise<void>;
}

/** S2. Book files (.zim), addressed by the app's own zimId. */
export interface BookStorePort {
  save(zimId: string, bytes: Uint8Array): Promise<void>;
  /** Whole-file read. Fine for small books; large books need `readRange`. */
  read(zimId: string): Promise<Uint8Array | undefined>;
  /** Random access so a multi-gigabyte book never has to sit in memory. */
  readRange?(zimId: string, offset: number, length: number): Promise<Uint8Array>;
  remove(zimId: string): Promise<void>;
  sha256(zimId: string): Promise<string>;
}

/** S3. Where books may be kept and how much room each place has. */
export interface StorageSpacePort {
  /** Free bytes on the active location, or null when the shell cannot tell. */
  freeBytes(): Promise<number | null>;
  /** Internal storage, SD card, USB drive. One entry is enough on the web. */
  listLocations(): Promise<Array<{ id: string; name: string; freeBytes: number | null; totalBytes: number | null; removable: boolean }>>;
  setActiveLocation(id: string): Promise<void>;
}

/** S4. Finding and fetching books from catalogues. Needs a connection. */
export interface CatalogPort {
  listEnzime(): Promise<CatalogCollection[]>;
  searchKiwix(query: { q: string; lang: string; media: string; category: string; start: number; count: number }): Promise<{ items: CatalogCollection[]; total: number }>;
  /** Plan a shrunken download of one catalogue book for a byte budget. */
  planDynDon(query: { filename: string; title: string; lang: string; budgetBytes: number; media: 'auto' | 'text' | 'images'; mode: 'uniform' | 'weighted' }): Promise<unknown>;
  /**
   * Fetch a book into the book store. The shell decides whether that is a
   * streamed write to disk or an in-memory mount; the UI only sees progress
   * and the resulting zimId.
   */
  download(item: CatalogCollection, onProgress?: (p: TransferProgress) => void): Promise<PortResult<{ zimId: string }>>;
}

/** S5. Bringing in a book the person already has as a file. */
export interface FileImportPort {
  /** Opens the system picker. Resolves null when the person backs out. */
  pickBookFile(): Promise<{ name: string; sizeBytes: number; bytes(): Promise<Uint8Array> } | null>;
  pickImage(): Promise<Blob | null>;
  pickThemeFile(): Promise<string | null>;
}

/** S6. Handing a file back to the person (notes backup, theme export). */
export interface FileExportPort {
  saveText(filename: string, mimeType: string, content: string): Promise<PortResult>;
  share?(payload: { title: string; text: string }): Promise<PortResult>;
  copyText(text: string): Promise<PortResult>;
}

/** S7. Purchases and what the person is entitled to. */
export interface BillingPort {
  config(): Promise<BillingRuntimeConfig>;
  offerings(appUserId: string): Promise<{ packages: BillingPackageOption[]; creditPackages: BillingPackageOption[] }>;
  purchase(appUserId: string, pkg: BillingPackageOption, customerEmail?: string): Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
  restore(appUserId: string): Promise<SyncedEntitlementResult>;
  /** Refresh the signed offline lease. Must succeed without a connection if a valid lease is held. */
  syncEntitlement(appUserId: string): Promise<SyncedEntitlementResult>;
  identify(appUserId: string): Promise<PortResult>;
}

/** S8. Reading aloud. */
export interface SpeechPort {
  voices(): Promise<Array<{ id: string; label: string; language: string }>>;
  speak(text: string, opts: { voiceId?: string; rate?: number; onWord?: (wordIndex: number) => void; onEnd?: () => void }): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
}

/** S9. Capturing a note: voice and camera. */
export interface CapturePort {
  startVoiceRecording(): Promise<PortResult<{ stop(): Promise<Blob> }>>;
  takePhoto?(): Promise<Blob | null>;
}

/** S10. Connection and install state. */
export interface ConnectivityPort {
  isOnline(): boolean;
  onChange(listener: (online: boolean) => void): () => void;
  /** True once every screen can open with no connection. */
  offlineReady(): Promise<boolean>;
  /** Web only: offer "add to home screen". Null on shells that are already installed. */
  promptInstall?: (() => Promise<boolean>) | null;
}

/** S11. Asking a question across books. Later phase; may be absent. */
export interface SynthesisPort {
  available(): Promise<{ hosted: boolean; onDevice: boolean }>;
  ask(params: { question: string; passages: Array<{ zimId: string; articleId: string; text: string }> }): Promise<PortResult<{ answer: string; citations: Array<{ zimId: string; articleId: string }> }>>;
}

/** S12. What the shell is, for layout and safe areas only. Never for feature gates. */
export interface ShellPort {
  kind: PlatformKind;
  /** System back (Android back button, gesture). Return true if the UI handled it. */
  onBack(handler: () => boolean): () => void;
  /** Show or hide a native paywall when the shell has one. */
  presentNativePaywall?(appUserId: string): Promise<{ ok: boolean; cancelled?: boolean; error?: string }>;
}

export interface EnzimePlatform {
  shell: ShellPort;
  kv: KeyValuePort;
  books: BookStorePort;
  space: StorageSpacePort;
  catalog: CatalogPort;
  importFile: FileImportPort;
  exportFile: FileExportPort;
  billing: BillingPort;
  speech: SpeechPort;
  capture: CapturePort;
  connectivity: ConnectivityPort;
  synthesis?: SynthesisPort;
}
