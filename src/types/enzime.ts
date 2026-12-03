export type RouteId =
  | 'X01' // Home
  | 'R01' // Library
  | 'R05' // Reader
  | 'R06' // Notes & Highlights
  | 'D01' // DynDon Planner / ZIM Editor
  | 'O01' // Research
  | 'S01' // Preferences
  | 'S03' // Help & About
  | 'R04' // Search all archives
  | 'R08' // Bookmarks & History
  | 'R03' // Add local archive / Check offline files
  | 'R02' // Browse offline wiki collections
  | 'D07' // Storage locations
  | 'D08' // Excerpt ZIM builder
  | 'X02'; // Offline readiness verification

export type NoteCaptureKind = 'type' | 'draw' | 'voice' | 'video' | 'snap' | 'image';

export interface ZimArchive {
  id: string;
  title: string;
  shortLabel: string;
  filename: string;
  sizeGib: number;
  originalSizeGib: number;
  articleCount: number;
  language: 'en' | 'es';
  statusBadge: 'VERIFIED' | '68% SCALED' | 'CUSTOM EXCERPT' | 'STITCHED';
  description: string;
  lastOpenedLabel: string;
  lastOpenedRank: number; // smaller = more recent
  retentionPercent: number;
  checksumSha256: string;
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
  headingLevel?: 2;
  content: string;
  /** Optional inline highlighted citation spans inside paragraph or caution */
  citations?: ArticleCitationSpan[];
  diagramCaption?: string;
}

export interface CitationStation {
  stepIndex: number;
  citeId: string;
  title: string;
  sourceRef: string;
  colorToken: 'primary' | 'secondary' | 'tertiary';
  aiNoteText: string;
}

export interface ArticleSynthesis {
  prompt: string;
  latencyLabel: string;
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
  kicker: string;
  title: string;
  readProgressPercent: number;
  lastReadLabel: string;
  blocks: ArticleBlock[];
  synthesis: ArticleSynthesis;
}

export interface AnchoredNote {
  id: string;
  zimId: string;
  articleId: string;
  articleTitle: string;
  semanticAnchor: string;
  semanticLabel: string;
  badges: string[];
  kind: NoteCaptureKind;
  isAiGenerated?: boolean;
  htmlContent: string;
  sketchDataUrl?: string;
  voiceDuration?: string;
  updatedAt: string;
}

export interface DynDonTopic {
  id: string;
  zimId: string;
  name: string;
  gib: number;
  checked: boolean;
}

export interface StorageLocation {
  id: string;
  name: string;
  mountPath: string;
  kind: 'Internal SSD' | 'microSD Card' | 'USB-C Archive Drive';
  totalGib: number;
  usedGib: number;
  isActive: boolean;
}

export interface CatalogCollection {
  id: string;
  filename: string;
  title: string;
  language: 'en' | 'es';
  sizeGib: number;
  articleCount: number;
  description: string;
}

export interface EnzimePreferences {
  deviceBudgetGib: number;
  totalDriveGib: number;
  readerFontSizePx: number;
  readerMeasure: 'standard' | 'wide';
  localAiModel: string;
  localAiEnabled: boolean;
  diagramZoomPercent: number;
  mediaDetailPolicy: 'diagrams-compress-photos' | 'full' | 'diagrams-only';
  autoVerifyChecksums: boolean;
}
