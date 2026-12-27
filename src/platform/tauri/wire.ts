/**
 * Records exactly as the shell's commands send them (serde `camelCase`).
 * Source of truth: `src-tauri/src/ipc/dto.rs`, `src-tauri/src/ipc/kiwix.rs`,
 * `src-tauri/src/billing.rs`. Only the Tauri adapter reads these; it turns
 * them into the records in `../ports.ts` and `../../types/enzime.ts`.
 */

export interface PageResult<T> {
  readonly items: readonly T[];
  readonly total?: number | null;
  readonly nextOffset?: number | null;
}

export type StorageMedium = 'internal' | 'sdcard';

export interface StorageDestination {
  readonly storageRootId: string;
  readonly displayName: string;
  readonly writable: boolean;
  readonly freeBytes: number;
  readonly availableBytes: number;
  readonly shared: boolean;
  readonly medium: StorageMedium;
}

export interface PackManifest {
  readonly packId: string;
  readonly displayName: string;
  readonly description: string;
  readonly languageBcp47: string;
  readonly articleCount: number;
  readonly sizeBytes: number;
  readonly lastOpenedAt?: string | null;
  readonly mainPageKey?: string | null;
}

export interface CatalogEntry {
  readonly catalogEntryId: string;
  readonly title: string;
  readonly description: string;
  readonly languageBcp47: string;
  readonly category: string;
  readonly publisher: string;
  readonly artifactUrl: string;
  readonly artifactSizeBytes: number;
  readonly artifactSha256: string | null;
}

export interface CatalogPage extends PageResult<CatalogEntry> {
  readonly source: 'live' | 'cache';
  readonly notice?: string | null;
}

export type CutStrategy = 'even' | 'prefer_domain';

export interface OfflineCatalogProgress {
  readonly scannedEntries: number;
  readonly totalEntries: number;
  readonly plannedArticleCount: number;
  readonly plannedResourceCount: number;
  readonly plannedAliasCount: number;
  readonly networkAllowanceBytes: number;
  readonly networkReservedBytes: number;
  readonly networkReceivedBytes: number;
  readonly complete: boolean;
  readonly stopReason: 'transfer_allowance' | 'metadata_budget' | null;
}

export interface InstallPlan {
  readonly installPlanId: string;
  readonly catalogEntry: CatalogEntry;
  readonly destination: StorageDestination;
  readonly transferMode: 'ranged' | 'full' | 'local_copy';
  readonly downloadBytes: number;
  readonly temporaryBytes: number;
  readonly finalBytes: number;
  readonly freeBytesBefore: number;
  readonly freeBytesAfter: number;
  readonly verification: {
    readonly expectedSizeBytes: number;
    readonly expectedSha256: string | null;
    readonly signatureRequired: boolean;
    readonly zimStructureCheck: boolean;
  };
  readonly offlineCatalog?: OfflineCatalogProgress | null;
  readonly cutStrategy: CutStrategy;
  readonly preferredDomain: string | null;
}

export type DownloadJobState =
  | 'planned'
  | 'fetching'
  | 'paused'
  | 'verifying'
  | 'staged'
  | 'activating'
  | 'completed'
  | 'failed'
  | 'cancelled';

export interface DownloadJob {
  readonly downloadJobId: string;
  readonly state: DownloadJobState;
  readonly bytesVerified: number;
  readonly bytesRetained: number;
  readonly transferScope: 'partial' | 'full';
  readonly errorDetail?: string | null;
  readonly expectedSizeBytes: number;
}

export interface OpenPackResponse {
  readonly packId: string;
  readonly title: string;
  readonly mainPageKey: string | null;
}

export interface ArticleResponse {
  /** The key of the page that was read: where a redirect led, not the key that was asked for. */
  readonly articleKey?: string;
  readonly title: string;
  readonly rawHtml: string;
  readonly mimeType: string;
  /** One per link in the page. `articleKey` is set only when the link leads to an article in this ZIM. */
  readonly internalLinks: readonly {
    readonly href: string;
    readonly articleKey: string | null;
    readonly entryKey: string | null;
    readonly unsupportedReason: string | null;
  }[];
}

export interface ReaderTitleSearchPage {
  readonly packId: string;
  readonly query: string;
  readonly offset: number;
  readonly limit: number;
  readonly hasMore: boolean;
  readonly items: ReadonlyArray<{ readonly articleKey: string; readonly title: string; readonly score: number }>;
}

export interface CapabilityDecision {
  readonly capabilityKey: string;
  readonly allowed: boolean;
  readonly source: 'core' | 'signed_artifact' | 'grace_policy' | 'denied';
  readonly validUntilMs: number | null;
  readonly explanation: string;
}

export interface BillingStatus {
  readonly purchasingEnabled: boolean;
  readonly licenseId: string | null;
  readonly decisions: readonly CapabilityDecision[];
}

export interface Plan {
  readonly id: string;
  readonly name: string;
  readonly priceLabel: string;
  readonly kind: 'subscription' | 'lifetime';
  readonly capabilities: readonly string[];
  readonly highlight: boolean;
}

export interface BillingEnvelope<T> {
  readonly ok: boolean;
  readonly value?: T | null;
  readonly error?: { readonly code: string; readonly message: string } | null;
}
