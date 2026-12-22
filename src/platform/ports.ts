/**
 * Platform ports: the one contract between the EnZIME UI and whatever sits
 * underneath it (browser/PWA, Tauri Android, Tauri desktop).
 *
 * The UI needs exactly these capabilities. Each shell supplies one
 * implementation of `EnzimePlatform`. Every call, parameter, valid value,
 * return and failure is written out in DOCS/FRONTEND_CONNECTIONS.md; this file
 * is the same contract as types, and the two are kept in step.
 *
 * This file is types only. `index.ts` picks one of two implementations at start:
 * `tauri/` (Tauri 2: Android, Windows, Linux) when the web view carries Tauri's
 * bridge, `browser/` otherwise.
 *
 * Conventions used by every port:
 *   - Sizes are whole bytes (binary multiples: 1 MiB = 1,048,576 bytes).
 *   - Times are ISO 8601 strings in UTC, e.g. "2026-12-10T04:09:00.000Z".
 *   - A call that can fail in a way the person should read about returns
 *     `PortResult`; `error` is one plain sentence the UI shows as written.
 *   - A call that rejects (throws) is treated as "this did not happen"; the UI
 *     shows its own sentence and changes nothing.
 */
import type {
  AnchoredNote,
  CatalogCollection,
  CitationStation,
  EntitlementTier,
  HostedAiBillingReceipt,
  OfflineEntitlementLease,
} from '../types/enzime';

export type PlatformKind = 'web' | 'pwa' | 'android' | 'desktop';

export type PortResult<T = void> = { ok: true; value: T } | { ok: false; error: string };

export interface TransferProgress {
  /** Bytes received so far. Whole number, 0 or more. */
  receivedBytes: number;
  /** Expected size. 0 when the source did not say. */
  totalBytes: number;
  /** Whole number 0 to 100. Stays at 99 or below until the last byte is in, then 100. */
  pct: number;
}

/* ── S1. Key-value state ─────────────────────────────────────────────── */

/** Small structured state: the whole workspace, as one JSON value per key. */
export interface KeyValuePort {
  /**
   * @param key the UI uses exactly one key: `workspace_meta_v5`.
   * @returns the stored value, or `undefined` when the key was never written.
   */
  get<T>(key: string): Promise<T | undefined>;
  /**
   * @param key same form as `get`.
   * @param value any JSON-serialisable value. The UI sets no size limit; notes carry voice,
   *   sketch and photo data inline as data URLs, so the value grows with them.
   * Writes replace the whole value. The UI calls this at most once every 120 ms.
   */
  set<T>(key: string, value: T): Promise<void>;
}

/* ── S2. Book store ──────────────────────────────────────────────────── */

/** Book files (.zim), addressed by the app's own zimId. */
export interface BookStorePort {
  /**
   * @param zimId the book's file name, always ending `.zim` (the UI adds the ending when it is missing).
   * @param bytes the complete .zim file. First four bytes are 5A 49 4D 04.
   */
  save(zimId: string, bytes: Uint8Array): Promise<void>;
  /** Whole-file read. Fine for small books; large books need `readRange`. `undefined` when absent. */
  read(zimId: string): Promise<Uint8Array | undefined>;
  /**
   * Random access so a multi-gigabyte book never has to sit in memory.
   * @param offset whole number, 0 to fileSize - 1.
   * @param length whole number, 1 or more. A read past the end returns the bytes that exist.
   */
  readRange?(zimId: string, offset: number, length: number): Promise<Uint8Array>;
  /** Removing a zimId that is not stored succeeds quietly. */
  remove(zimId: string): Promise<void>;
  /** @returns 64 lowercase hex characters: SHA-256 of the whole file. */
  sha256(zimId: string): Promise<string>;
  /**
   * Native apps only: keeps a book of any size by passing it in pieces, so a
   * multi-gigabyte file never has to sit in memory. Placed only when complete.
   */
  saveFile?(zimId: string, file: Blob): Promise<void>;
}

/* ── S3. Storage space ───────────────────────────────────────────────── */

export interface StoragePlace {
  /** Stable for as long as the volume is attached. */
  id: string;
  /** What the person sees, e.g. "Phone storage", "SD card". */
  name: string;
  /** Bytes free right now, or null when the shell cannot tell. */
  freeBytes: number | null;
  /** Size of the volume, or null when the shell cannot tell. */
  totalBytes: number | null;
  /** True for SD cards and USB drives. */
  removable: boolean;
}

/** Where books may be kept and how much room each place has. */
export interface StorageSpacePort {
  /** Free bytes on the active place, or null when the shell cannot tell. */
  freeBytes(): Promise<number | null>;
  /** Phone storage, SD card, USB drive. One entry is enough on the web. Never empty. */
  listLocations(): Promise<StoragePlace[]>;
  /** @param id an `id` from `listLocations`. Rejects for any other value. */
  setActiveLocation(id: string): Promise<void>;
}

/* ── S4. Catalogue ───────────────────────────────────────────────────── */

export interface KiwixSearchQuery {
  /** Search words. 0 to 120 characters; empty lists the shelf for `category`. */
  q: string;
  /** `en`, `es` or `all`. */
  lang: 'en' | 'es' | 'all';
  /** `all` any edition, `text` editions without pictures, `images` editions with pictures. */
  media: 'all' | 'text' | 'images';
  /** Shelf to list when `q` is empty. */
  category: 'default' | 'prepper' | 'family' | 'entertainment' | 'homestead';
  /** First result to return. Whole number 0 to 1000. */
  start: number;
  /** How many to return. Whole number 1 to 25; the UI asks for 18. */
  count: number;
}

export interface DynDonPlanQuery {
  /** File name of the catalogue book, e.g. `wikipedia_en_all_maxi_2026-01.zim`. */
  filename: string;
  /** Its title as listed. May be empty. */
  title: string;
  /** `en`, `es`, `all`, or the book's own two or three letter code. */
  lang: string;
  /** Room to fit into, in bytes. 0 means "no limit: list every edition". */
  budgetBytes: number;
  /** `auto` any edition, `text` prefer no pictures, `images` prefer pictures. */
  media: 'auto' | 'text' | 'images';
  /** `uniform` one edition; `weighted` also lists small subject books that fit beside it. */
  mode: 'uniform' | 'weighted';
}

export interface DynDonEdition {
  id: string;
  title: string;
  filename: string;
  language: string;
  publisher: string;
  description: string;
  /** https address the book is fetched from. Pass back unchanged to `download`. */
  acquisitionUrl: string;
  sizeBytes: number;
  articleCount: number;
  /** `maxi`, `nopic`, `mini`, or empty. */
  flavour: string;
  mediaBadge: string;
  /** 0 to 100; higher keeps more of the original. Used for ordering only. */
  depthRank: number;
  depthLabel: string;
  coverageSummary: string;
  /** True when `sizeBytes` is within `budgetBytes`, or when `budgetBytes` was 0. */
  fitsBudget: boolean;
  /** True when the edition agrees with the `media` asked for. */
  matchesMedia: boolean;
}

export interface DynDonCompanion extends Omit<DynDonEdition, 'depthRank' | 'depthLabel' | 'coverageSummary' | 'fitsBudget' | 'matchesMedia'> {
  /** One line on why this book is kept whole. */
  priorityRole: string;
}

export interface DynDonPlan {
  /** Name of the family of editions, e.g. "Wikipedia (English)". */
  family: string;
  budgetBytes: number;
  mode: 'uniform' | 'weighted';
  media: 'auto' | 'text' | 'images';
  /** Largest first. May be empty when the catalogue has no other edition. */
  tiers: DynDonEdition[];
  /** `filename` of the edition to preselect, or null when `tiers` is empty. */
  recommendedFilename: string | null;
  /** 0 to 4 entries; empty unless `mode` is `weighted`. */
  priorityCompanions: DynDonCompanion[];
}

export interface CutToSizeQuery {
  /** The book's `acquisitionUrl`. https only, host `*.kiwix.org` or a listed mirror. */
  url: string;
  /** Size to cut down to, in bytes. 2 MiB to 2 GiB; the UI offers 10, 25, 64, 120, 500 MiB and 2 GiB. */
  targetBytes: number;
  /** `uniform` spreads the cut evenly; `weighted` keeps medical and safety articles first. */
  mode: 'uniform' | 'weighted';
}

export interface CutToSizePreview {
  /** Address the bytes will come from. */
  mirror: string;
  sourceFilename: string;
  /** File name the cut book will have, e.g. `wikipedia_en_all_maxi_2026-01_dyndon_25mb.zim`. */
  outFilename: string;
  originalBytes: number;
  originalEntries: number;
  originalClusters: number;
  /** Size the cut book will be. At most `targetBytes` plus about 1 MiB. */
  remappedBytes: number;
  remappedEntries: number;
  remappedClusters: number;
  mode: 'uniform' | 'weighted';
  targetBytes: number;
}

export interface DownloadSource {
  /** File name of the book as the mirror list gives it. */
  fileName: string;
  /** 0 when the mirror list did not say. */
  sizeBytes: number;
  digests: Array<{ algorithm: string; hex: string }>;
  mirrors: string[];
}

export interface DownloadOptions {
  /**
   * EnZIME packs only. Share of each article body to keep, as a percentage.
   * Whole number 25 to 100; the UI slider offers 35 to 100 in steps of 5. 100 or absent keeps everything.
   */
  depthPct?: number;
  /**
   * EnZIME packs only, and only with `depthPct` below 100. Lowercase words; an article whose
   * domain or topic contains one is kept whole. The UI sends `['medicine','water','trauma']`
   * when the person chose "weighted", otherwise nothing.
   */
  priorityDomains?: string[];
  /** Kiwix books only. When set, the shell fetches the cut book this query describes. */
  cutToSize?: CutToSizeQuery;
  onProgress?: (p: TransferProgress) => void;
}

export interface DownloadResult {
  /**
   * Set when the book can be opened at once. When `keptBy` is `store` the bytes are in the
   * book store under this id; when `shell` the shell keeps the book and `LibraryPort` reads it.
   */
  zimId?: string;
  /** Who holds the book file. Absent when `savedToDisk` is true. */
  keptBy?: 'store' | 'shell';
  /** True when the file went somewhere the person has to open it from. `zimId` is then absent. */
  savedToDisk?: boolean;
  /** 64 lowercase hex characters when the bytes were hashed. */
  sha256?: string;
  /** Whole number 1 to 100: share of the original kept, for a cut-to-size book. Absent for a whole book. */
  keptPct?: number;
}

/** Finding and fetching books from catalogues. Needs a connection. */
export interface CatalogPort {
  /** The EnZIME packs. Rejects when there is no connection. */
  listEnzime(): Promise<CatalogCollection[]>;
  /** The public Kiwix catalogue. `total` is the catalogue's own count, which can exceed `items.length`. */
  searchKiwix(query: KiwixSearchQuery): Promise<{ items: CatalogCollection[]; total: number }>;
  /** Editions of one catalogue book that fit a byte budget. */
  planDynDon(query: DynDonPlanQuery): Promise<PortResult<DynDonPlan>>;
  /** What a cut-to-size download would contain, without fetching the book. */
  previewCutToSize(query: CutToSizeQuery): Promise<PortResult<CutToSizePreview>>;
  /** Mirror list and published checksums for one Kiwix book. `url` as in `CutToSizeQuery.url`. */
  resolveSource(url: string): Promise<PortResult<DownloadSource>>;
  /**
   * Fetch a book into the book store. The shell decides whether that is a
   * streamed write to disk or an in-memory mount; the UI only sees progress
   * and the result.
   *
   * `zimId` is set when the book is in the book store and can be opened at once.
   * `savedToDisk` is true when the shell wrote the file somewhere the person has
   * to open it from (the web does this above 256 MiB); `zimId` is then absent.
   * The shell checks the SHA-256 when the source publishes one and fails with
   * a plain sentence when it does not match.
   */
  download(item: CatalogCollection, options?: DownloadOptions): Promise<PortResult<DownloadResult>>;
  /**
   * Address the person's own browser can save the whole book from, at full size.
   * Present only where a link the person follows ends in a saved file (the browser).
   * @param mirror a mirror address from `resolveSource`, used as it is when given.
   */
  outsideSaveUrl?(item: CatalogCollection, mirror?: string): string;
}

/* ── S5. File import ─────────────────────────────────────────────────── */

export interface PickedBookFile {
  /** File name with extension. Names ending `.crdownload` or `.part` are refused by the UI. */
  name: string;
  sizeBytes: number;
  /** Whole file. The UI calls this only at or below 128 MiB. */
  bytes(): Promise<Uint8Array>;
  /** Part of the file. Same rules as `BookStorePort.readRange`. Needed above 128 MiB. */
  slice(offset: number, length: number): Promise<Uint8Array>;
}

/** Bringing in something the person already has as a file. */
export interface FileImportPort {
  /** Opens the system picker for `.zim` files. Resolves null when the person backs out. */
  pickBookFile(): Promise<PickedBookFile | null>;
  /** Opens the system picker for one image (`image/*`). Null when the person backs out. */
  pickImage(): Promise<Blob | null>;
  /** Opens the system picker for `.json` and resolves its text (UTF-8). Null when the person backs out. */
  pickThemeFile(): Promise<string | null>;
}

/* ── S6. File export ─────────────────────────────────────────────────── */

/** Handing something back to the person (notes backup, theme file, share code). */
export interface FileExportPort {
  /**
   * @param filename lowercase letters, digits, `.` and `-`, with extension.
   *   The UI sends `mba-robin-annotations-YYYY-MM-DD.annotations.json` and `<slug>.enzime-theme.json`.
   * @param mimeType `application/json` for both of those.
   * @param content UTF-8 text.
   */
  /** @returns `savedTo`: the full path the file was written to, when the shell knows it. */
  saveText(filename: string, mimeType: string, content: string): Promise<PortResult<{ savedTo?: string }>>;
  /**
   * System share sheet. Absent on shells without one; the UI then offers copy.
   * @param payload.title short heading. @param payload.text the text to share. @param payload.url optional https address.
   */
  share?(payload: { title: string; text: string; url?: string }): Promise<PortResult>;
  /** @param text at least 1 character. */
  copyText(text: string): Promise<PortResult>;
}

/* ── S7. Billing ─────────────────────────────────────────────────────── */

export interface BillingRuntime {
  /** `live` when a store key is present and purchases can happen; `preview` when buying is switched off. */
  mode: 'live' | 'preview';
  /** Ids the UI matches on. It reads access by these, never by product id. */
  entitlementIds: { proLite: string; localAi: string };
  /** Offering to show. `default`. */
  offeringId: string;
  /** True when the shell has its own paywall to present (`ShellPort.presentNativePaywall`). */
  hasHostedPaywall: boolean;
  /** True when a purchase charges real money; false in a store sandbox. Absent when the shell cannot tell. */
  liveKey?: boolean;
}

export interface BillingPackage {
  /** RevenueCat package identifier: `$rc_annual`, `$rc_monthly`, `$rc_lifetime`, or a custom id. */
  identifier: string;
  /** Store product id, e.g. `pro_lite:annual`. Shown nowhere; kept for the receipt line. */
  productId: string;
  /** Product title from the store. */
  title: string;
  /** Product description from the store. */
  subtitle: string;
  /** Price exactly as the store formats it for this person, e.g. "CA$39.99". The UI never builds a price itself. */
  formattedPrice: string;
  /** `per year`, `per month`, `every 6 months`, `every 3 months`, `per week`, `once`, or `subscription`. */
  periodLabel: string;
  /** True for yearly and pay-once packages (they are listed first). */
  isAnnual: boolean;
  /** Short tag the store set-up attaches to the package, shown beside its title. Absent for most. */
  badge?: string;
}

export interface EntitlementSync {
  /** False when nothing could be learned (no connection, store unreachable). Stored access is then kept as it is. */
  ok: boolean;
  /** Where the answer came from. `offline` means "no answer; keep what is stored". */
  mode: 'live' | 'webhook_cache' | 'preview' | 'offline';
  /** True only when the store or the server confirmed the fields below. The UI changes access only when true. */
  verified: boolean;
  tier?: EntitlementTier;
  provider?: 'revenuecat_play' | 'revenuecat_web' | 'free';
  productId?: string | null;
  entitlementId?: string | null;
  /** `play_store`, `app_store`, `stripe`, `rc_billing`, or null. */
  store?: string | null;
  /** https address of the store's own "manage subscription" page, or null. */
  managementUrl?: string | null;
  willRenew?: boolean;
  isSandbox?: boolean;
  verifiedAtIso?: string;
  /** null for pay-once access. */
  subscriptionExpiresAtIso?: string | null;
  /** Until when access holds with no connection. 30 days after `verifiedAtIso`. */
  graceExpiresAtIso?: string;
  /** Whole cents of prepaid assistant credit. 0 or more. */
  hostedAiCreditsCents?: number;
  offlineLease?: OfflineEntitlementLease | null;
  /** One sentence for the person when `verified` is false and `ok` is true. */
  message?: string;
  /** One sentence for the person when `ok` is false. */
  error?: string;
}

export type PurchaseOutcome =
  | { ok: true; result: EntitlementSync }
  | { ok: false; cancelled?: boolean; error: string };

/** Purchases and what the person is entitled to. */
export interface BillingPort {
  config(): Promise<BillingRuntime>;
  /**
   * @param appUserId 3 to 128 characters of `[a-zA-Z0-9._:@$-]`, no `..`.
   *   A fresh install uses `$RCAnonymousID:` followed by 32 lowercase hex characters.
   * @returns `packages` ordered yearly, monthly, pay-once, then anything else. Empty when buying is switched off.
   */
  offerings(appUserId: string): Promise<{
    packages: BillingPackage[];
    creditPackages: BillingPackage[];
    /** True when the store has its own full-screen paywall for the plans. */
    hasHostedPaywall: boolean;
    /** True when the store has its own full-screen paywall for prepaid credit. */
    hasCreditsPaywall: boolean;
    error?: string;
  }>;
  /**
   * @param packageIdentifier a `BillingPackage.identifier` from the last `offerings` call.
   * @param customerEmail optional email address, trimmed. Web checkout uses it to prefill; a store that knows the person ignores it.
   */
  purchase(appUserId: string, packageIdentifier: string, customerEmail?: string): Promise<PurchaseOutcome>;
  /** Ask the store what this person already owns. */
  restore(appUserId: string): Promise<EntitlementSync>;
  /** Refresh access and the signed offline lease. With no connection, resolves `{ ok: false, mode: 'offline', verified: false }`. */
  syncEntitlement(appUserId: string): Promise<EntitlementSync>;
  /** Switch to a signed-in id (same character rule as `appUserId`) and return what that id owns. */
  identify(newAppUserId: string): Promise<EntitlementSync>;
  /**
   * Tell the store the in-app Pro Lite screen was shown.
   * @param placement where it was opened from; one of the `PaywallPlacement` values.
   */
  trackPaywallShown?(appUserId: string, placement: string): void;
}

/* ── S8. Speech ──────────────────────────────────────────────────────── */

export interface SpeechVoice {
  /** e.g. `af_heart`. */
  id: string;
  /** e.g. "Heart". */
  label: string;
  /** BCP 47 tag: `en-US` or `en-GB` today. */
  language: string;
  gender?: 'Female' | 'Male';
  note?: string;
}

export interface SpeechStatus {
  state: 'idle' | 'loading' | 'ready' | 'error';
  /** Whole number 0 to 100 while `loading`. */
  progress: number;
  /** One line for the person, e.g. "Getting the voice ready". */
  detail: string;
  error?: string;
}

/** Reading aloud. */
export interface SpeechPort {
  voices(): Promise<SpeechVoice[]>;
  /** Called with the current status at once, then on every change. Returns a function that stops the calls. */
  onStatus(listener: (status: SpeechStatus) => void): () => void;
  /**
   * @param text one block of an article as plain text (a paragraph or heading). At least 1 character;
   *   the UI applies no upper limit.
   * @param opts.voiceId an id from `voices()`; absent uses `af_heart`.
   * @param opts.rate 0.5 to 2.0; the UI offers 0.75, 1.0, 1.25, 1.5, 1.75, 2.0. Absent is 1.0.
   * @param opts.volume 0.0 to 1.0; the UI offers steps of 0.05. Absent is 1.0.
   * @param opts.onWord called with the 0-based index of the word being spoken (words split on whitespace).
   * @param opts.onEnd called once when the passage finishes or is stopped.
   */
  speak(text: string, opts: { voiceId?: string; rate?: number; volume?: number; onWord?: (wordIndex: number) => void; onEnd?: () => void }): Promise<void>;
  pause(): void;
  resume(): void;
  stop(): void;
}

/* ── S9. Capture ─────────────────────────────────────────────────────── */

/** Capturing a note: voice and camera. */
export interface CapturePort {
  /**
   * Asks for the microphone if needed and starts recording.
   * `stop()` resolves the recording in whatever audio type the device records (the web gives `audio/webm`).
   * The UI applies no time limit and stores the result inline in the note.
   * Fails with one sentence when the microphone is off for the app.
   */
  startVoiceRecording(): Promise<PortResult<{ stop(): Promise<Blob> }>>;
  /** Opens the camera and resolves one image (`image/*`). The UI stores it as given, with no resizing. Null when the person backs out. */
  takePhoto?(): Promise<Blob | null>;
}

/* ── S10. Connectivity ───────────────────────────────────────────────── */

/** Connection and install state. */
export interface ConnectivityPort {
  isOnline(): boolean;
  /** Returns a function that stops the calls. */
  onChange(listener: (online: boolean) => void): () => void;
  /** True once every screen can open with no connection. Always true in an installed shell. */
  offlineReady(): Promise<boolean>;
  /** Web only: offer "add to home screen"; resolves true when the person accepted. Null on shells that are already installed. */
  promptInstall?: (() => Promise<boolean>) | null;
}

/* ── S11. Synthesis ──────────────────────────────────────────────────── */

export interface SynthesisPassage {
  /** The UI's own reference for this passage. Returned unchanged in `stations`. */
  citeId: string;
  zimId: string;
  articleId: string;
  articleTitle: string;
  /** Stable id of the block inside the article. */
  semanticAnchor: string;
  semanticLabel: string;
  /** Plain text. The first 700 characters are used. */
  text: string;
}

export interface SynthesisNote {
  noteId: string;
  zimId: string;
  articleId: string;
  articleTitle: string;
  semanticAnchor: string;
  semanticLabel: string;
  /** Note text. The first 500 characters are used. */
  content: string;
}

export interface SynthesisRequest {
  /** 1 to 800 characters. */
  question: string;
  /** 0 to 12 passages; with `personalNotes`, at least one source in total. The UI sends up to 6. */
  passages: SynthesisPassage[];
  /** 0 to 12 notes. The UI sends up to 6. */
  personalNotes: SynthesisNote[];
  /** `gemini-4-hydrogen` or `gemini-3.1-flash-lite`. Any other value falls back to the server's own choice. */
  requestedModel?: string;
  /** Whole cents of prepaid credit the person holds. The hosted path answers only above 0. */
  prepaidCreditsCents?: number;
  /** The person's plan: `free`, `pro_lite` or `pro_plus_local_ai`. */
  entitlementTier?: string;
}

export interface SynthesisAnswer {
  modelId: string;
  latencyMs: number;
  provider: 'hosted_gemini' | 'offline_extractive' | 'on_device_wllama';
  /** Plain text with [1], [2] markers that point at `stations` in order. */
  answer: string;
  /** 0 to 6 sources the answer leaned on. */
  stations: CitationStation[];
  /** Present on the hosted path only. */
  billing?: HostedAiBillingReceipt;
}

/** Asking a question across books. Later phase; may be absent. */
export interface SynthesisPort {
  available(): Promise<{ hosted: boolean; onDevice: boolean }>;
  ask(request: SynthesisRequest): Promise<PortResult<SynthesisAnswer>>;
}

/* ── S12. Shell ──────────────────────────────────────────────────────── */

/** What the shell is, for layout and safe areas only. Never for feature gates. */
export interface ShellPort {
  kind: PlatformKind;
  /** System back (Android back button, gesture). The handler returns true when the UI used it; false means the shell may leave the app. */
  onBack(handler: () => boolean): () => void;
  /**
   * Show the store-hosted paywall when the shell has one.
   * @param appUserId as in `BillingPort`.
   * @param opts.which `plans` (the Pro Lite offering) or `credits` (prepaid assistant credit). Absent is `plans`.
   * @param opts.htmlTarget element the web paywall draws into; shells with a full-screen paywall ignore it.
   * @param opts.customerEmail optional email address to prefill, trimmed.
   */
  presentNativePaywall?(
    appUserId: string,
    opts?: { which?: 'plans' | 'credits'; htmlTarget?: HTMLElement; customerEmail?: string }
  ): Promise<PurchaseOutcome>;
  /** Open an https address outside the app (store's manage-subscription page, a book's licence page). */
  openExternal?(url: string): Promise<PortResult>;
}

/* ── S13. Library ────────────────────────────────────────────────────── */

/** A book the shell itself keeps on the device (installed by the shell's downloader). */
export interface ShellBook {
  /** The shell's id for the book. Stable for as long as the book is installed. */
  zimId: string;
  title: string;
  description: string;
  /** BCP 47 tag, e.g. `en`. */
  language: string;
  /** Articles that can be read right now. 0 when the shell has not counted them. */
  articleCount: number;
  /** Bytes the book takes on the device. */
  sizeBytes: number;
  /** When it was last opened, or null when never. */
  lastOpenedAtIso: string | null;
}

export interface ShellArticle {
  /** The key to pass back to `article`. */
  articleKey: string;
  title: string;
  /** The article body as HTML, exactly as the book holds it. The UI sanitises it before showing it. */
  html: string;
  /** Keys of the articles this one links to, in reading order. */
  links: string[];
}

export interface TitleHit {
  articleKey: string;
  title: string;
}

/** A full-text match inside a kept ZIM. */
export interface TextHit extends TitleHit {
  /** Plain text around the match. */
  snippet: string;
}

/**
 * Books the shell keeps and reads natively, so a multi-gigabyte book never passes
 * through the web view. Shells that keep every book in the book store (the browser)
 * set `keepsBooks` false and the other calls are never made.
 */
export interface LibraryPort {
  keepsBooks: boolean;
  /** Every installed book, most recently opened first. */
  list(): Promise<ShellBook[]>;
  /** @returns the book's title and the key of its first page (null when the book names none). */
  open(zimId: string): Promise<{ title: string; mainArticleKey: string | null }>;
  /** Rejects with one sentence when the article is not on the device. */
  article(zimId: string, articleKey: string): Promise<ShellArticle>;
  /**
   * @param query 1 to 120 characters, matched against article titles.
   * @param offset whole number, 0 or more. @param limit whole number 1 to 50.
   */
  searchTitles(zimId: string, query: string, offset: number, limit: number): Promise<{ items: TitleHit[]; hasMore: boolean }>;
  /**
   * Words anywhere in the articles of a kept ZIM. The first search starts
   * building the ZIM's word index on the device; `complete` is false until
   * the whole ZIM has been read into it.
   * @param query 1 to 120 characters. @param offset 0 or more. @param limit 1 to 50.
   */
  searchText(
    zimId: string,
    query: string,
    offset: number,
    limit: number
  ): Promise<{ items: TextHit[]; hasMore: boolean; complete: boolean }>;
  /** Take the book off the device and free its space. Rejects with one sentence when it could not be removed. */
  remove(zimId: string): Promise<void>;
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
  library: LibraryPort;
  synthesis?: SynthesisPort;
  /** Native apps only: this app's notes as files in its private storage. */
  notes?: NotesPort;
}

/* ── Note files ──────────────────────────────────────────────────────── */

/**
 * One note as a file in `<app data>/annotations/notes/<id>.json`, in the app's
 * private storage. `note` is the `mba.robin.annotations.v1` AnchoredNote. A
 * deleted note is a record with `deleted: true`. The later `savedAt` wins.
 */
export interface NoteRecord {
  format: 'mba.robin.annotations.note.v1';
  originApp: string;
  /** ISO time of this change. */
  savedAt: string;
  deleted?: boolean;
  note: AnchoredNote | { id: string };
}

export interface NotesPort {
  /** The newest record for every note. */
  list(): Promise<NoteRecord[]>;
  /** @returns false when the store already held a newer change. */
  put(id: string, record: NoteRecord): Promise<boolean>;
}
