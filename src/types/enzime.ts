export type RouteId =
  | 'X01' // Home
  | 'R01' // Library
  | 'R05' // Reader
  | 'R06' // Notes & Highlights
  | 'K01' // Get ZIMs (Browse Library)
  | 'D01' // DynDon Planner / Global, Per-Domain & Per-Topic Resize
  | 'O01' // Research Synthesis
  | 'T01' // Theme Studio (Built-in, Custom, Share & Export Themes)
  | 'S01' // Preferences & Billing
  | 'S03' // Help & About
  | 'R04' // Search all archives
  | 'R08' // Bookmarks & History
  | 'R03' // Add local archive / Check offline files
  | 'R02' // Browse Library (Kiwix Library + EnZIME Library)
  | 'D07' // Storage locations
  | 'D08' // Excerpt / Stitch ZIM builder
  | 'X02'; // Offline readiness verification

export type NoteCaptureKind = 'type' | 'draw' | 'voice' | 'video' | 'snap' | 'image';

export type EntitlementTier = 'free' | 'pro_lite' | 'pro_plus_local_ai';

export type SynthesisProviderId = 'hosted_gemini' | 'offline_extractive' | 'on_device_wllama';

export interface HostedAiBillingReceipt {
  inputTokens: number;
  outputTokens: number;
  totalTokens: number;
  upstreamCostUsd: number;
  costPlusMultiplier: number;
  billedCostUsd: number;
  billedCents: number;
}

export interface OfflineEntitlementLease {
  payload: string;
  signature: string;
  algorithm: 'Ed25519';
  verifiedByServer: boolean;
  issuedAtIso: string;
}

export interface EntitlementState {
  appUserId: string;
  tier: EntitlementTier;
  provider: 'revenuecat_play' | 'revenuecat_web' | 'free';
  verifiedAtIso: string;
  graceExpiresAtIso: string;
  richTasteTestLimit: number;
  productId?: string | null;
  entitlementId?: string | null;
  store?: string | null;
  managementUrl?: string | null;
  willRenew?: boolean;
  isSandbox?: boolean;
  subscriptionExpiresAtIso?: string | null;
  offlineLease?: OfflineEntitlementLease | null;
  hostedAiCreditsCents: number;
  hostedAiTotalSpentCents: number;
  hostedAiRequestsCount: number;
  hostedAiCostPlusMultiplier: number;
}

export interface ZimArchive {
  id: string;
  title: string;
  shortLabel: string;
  filename: string;
  sizeGib: number;
  originalSizeGib: number;
  sizeBytes: number;
  originalSizeBytes: number;
  articleCount: number;
  language: string;
  statusBadge: 'VERIFIED' | 'INSTALLED' | '68% SCALED' | 'DYNDON SCALED' | 'CUSTOM EXCERPT' | 'STITCHED' | 'EDITED';
  description: string;
  lastOpenedLabel: string;
  lastOpenedRank: number;
  retentionPercent: number;
  checksumSha256: string;
  sourceCatalog?: 'bundled' | 'local' | 'kiwix' | 'enzime' | 'dyndon' | 'editor';
  isStarterPack?: boolean;
  domains?: string[];
  topics?: string[];
  compressionSummary?: string;
  verifiedAt?: string;
  license?: string;
  attribution?: string;
  derivedFrom?: string;
  /** `shell` when the app's own downloader keeps the file and reads it natively. Absent when this view holds the file. */
  keptBy?: 'shell';
}

export interface ArticleCitationSpan {
  citeId: string;
  text: string;
}

export interface ArticleBlock {
  id: string;
  type: 'paragraph' | 'heading' | 'caution' | 'diagram';
  semanticAnchor: string;
  semanticLabel: string;
  anchorFingerprint?: string;
  headingLevel?: 2;
  content: string;
  citations?: ArticleCitationSpan[];
  diagramCaption?: string;
}

export interface CitationStation {
  stepIndex: number;
  citeId: string;
  sourceKind?: 'zim_passage' | 'personal_note';
  sourceId?: string;
  articleId?: string;
  semanticAnchor?: string;
  title: string;
  sourceRef: string;
  colorToken: 'primary' | 'secondary' | 'tertiary';
  aiNoteText: string;
}

export interface ArticleSynthesis {
  prompt: string;
  latencyLabel: string;
  modelId?: string;
  provider?: SynthesisProviderId;
  responseParts: Array<{
    text: string;
    citeStep?: number;
    colorToken?: 'primary' | 'secondary' | 'tertiary';
  }>;
  stations: CitationStation[];
}

export interface ZimArticle {
  id: string;
  zimId: string;
  slug?: string;
  domain: string;
  topic: string;
  kicker: string;
  title: string;
  readProgressPercent: number;
  lastReadLabel: string;
  byteLength?: number;
  /** Empty for an article of a shell-kept book that has not been opened yet. */
  blocks: ArticleBlock[];
  /** True for articles read out of a shell-kept book, one at a time. */
  fromShell?: boolean;
  synthesis: ArticleSynthesis;
}

export type HighlightColorId = 'yellow' | 'teal' | 'amber' | 'rose';

export interface AnchoredNote {
  id: string;
  zimId: string;
  articleId: string;
  articleTitle: string;
  semanticAnchor: string;
  semanticLabel: string;
  anchorFingerprint?: string;
  quoteText?: string;
  highlightColor?: HighlightColorId;
  badges: string[];
  kind: NoteCaptureKind;
  isAiGenerated?: boolean;
  htmlContent: string;
  sketchDataUrl?: string;
  voiceDataUrl?: string;
  voiceDuration?: string;
  photoDataUrl?: string;
  updatedAt: string;
}

export interface DynDonTopic {
  id: string;
  zimId: string;
  domain: string;
  name: string;
  gib: number;
  byteLength: number;
  articleCount: number;
  checked: boolean;
}

export interface DynDonRecoveryReport {
  timestampIso: string;
  outputZimId: string;
  mode: 'resize' | 'stitch' | 'excerpt';
  distributionMode?: 'uniform' | 'weighted';
  beforeBytes: number;
  afterBytes: number;
  recoveredBytes: number;
  retainedDomains: string[];
  retainedTopics: string[];
  excludedTopics: string[];
  retainedArticleCount: number;
  excludedArticleCount: number;
  survivingNoteAnchors: number;
  excludedNoteAnchors: number;
}

export interface StorageLocation {
  id: string;
  name: string;
  mountPath: string;
  kind:
    | 'Internal SSD'
    | 'microSD Card'
    | 'USB-C Archive Drive'
    | 'Browser IndexedDB / OPFS'
    | 'Device Offline Library'
    | 'mba.robin Shared Storage'
    | 'SD Card (Folder Access)';
  totalGib: number;
  usedGib: number;
  isActive: boolean;
  /** Bytes free right now, when the device says. */
  freeBytes?: number | null;
  /** Size of the place, when the device says. */
  totalBytes?: number | null;
}

export interface CatalogCollection {
  id: string;
  source: 'enzime' | 'kiwix';
  filename: string;
  title: string;
  language: string;
  tier?: 'free' | 'pro_lite';
  publisher?: string;
  sizeBytes: number;
  sizeGib: number;
  articleCount: number;
  description: string;
  domains?: string[];
  sha256?: string;
  downloadUrl?: string;
  acquisitionUrl?: string;
  flavour?: string;
  mediaBadge?: string;
  featured?: boolean;
}

export type ThemeMaterialId =
  | 'clean'
  | 'parchment'
  | 'skeuomorphic'
  | 'neumorphic'
  | 'brutalist'
  | 'glassmorphic'
  | 'acrylic'
  | 'kinetic';

export type ThemeCategoryId = 'reading' | 'design' | 'seasonal' | 'custom';

export interface ThemeColors {
  background: string;
  surfaceLowest: string;
  surfaceLow: string;
  surface: string;
  surfaceHigh: string;
  text: string;
  textMuted: string;
  primary: string;
  onPrimary: string;
  secondary: string;
  tertiary: string;
  outline: string;
  outlineVariant: string;
}

export interface ThemeTypography {
  displayFont: string;
  bodyFont: string;
  editorialFont: string;
  monoFont: string;
}

export interface ThemeGeometry {
  radiusPx: number;
  borderWidthPx: number;
  shadowStrength: number; // 0..100
  blurPx: number; // 0..28
  textureOpacity: number; // 0..100
}

export interface EnzimeThemeDefinition {
  id: string;
  name: string;
  author: string;
  description: string;
  category: ThemeCategoryId;
  polarity: 'dark' | 'light';
  material: ThemeMaterialId;
  motion: 'subtle' | 'kinetic' | 'reduced';
  isBuiltIn?: boolean;
  createdAt?: string;
  colors: ThemeColors;
  typography: ThemeTypography;
  geometry: ThemeGeometry;
}

export type ColorThemeId = string;
export type AccentColorId = 'teal' | 'amber' | 'emerald' | 'indigo';

export interface EnzimePreferences {
  deviceBudgetGib: number;
  budgetUnlimited: boolean;
  totalDriveGib: number;
  readerFontSizePx: number;
  readerMeasure: 'standard' | 'wide';
  colorTheme: ColorThemeId;
  accentColor: AccentColorId;
  themePolarityOverride?: 'auto' | 'light' | 'dark';
  customThemes: EnzimeThemeDefinition[];
  ttsEngine?: 'kokoro';
  ttsKokoroVoice?: string;
  ttsVoiceUri?: string;
  ttsRate: number;
  ttsPitch: number;
  ttsVolume?: number;
  ttsContinuous?: boolean;
  ttsKaraokeGlow: boolean;
  ttsAutoScroll: boolean;
  localAiModel: string;
  hostedAiModel: string;
  synthesisProvider: SynthesisProviderId;
  localAiEnabled: boolean;
  diagramZoomPercent: number;
  mediaDetailPolicy: 'diagrams-compress-photos' | 'full' | 'diagrams-only';
  autoVerifyChecksums: boolean;
}
