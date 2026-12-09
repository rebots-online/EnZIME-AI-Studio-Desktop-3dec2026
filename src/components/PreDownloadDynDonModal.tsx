import React, { useEffect, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { formatBytes } from '../lib/storageDb';
import { CatalogCollection } from '../types/enzime';

export interface KiwixDynDonTier {
  id: string;
  title: string;
  filename: string;
  language: string;
  publisher: string;
  description: string;
  acquisitionUrl: string;
  sizeBytes: number;
  articleCount: number;
  flavour: string;
  mediaBadge: string;
  depthRank: number;
  depthLabel: string;
  coverageSummary: string;
  fitsBudget: boolean;
  matchesMedia: boolean;
}

export interface KiwixPriorityCompanion {
  id: string;
  title: string;
  filename: string;
  language: string;
  publisher: string;
  description: string;
  acquisitionUrl: string;
  sizeBytes: number;
  articleCount: number;
  flavour: string;
  mediaBadge: string;
  priorityRole: string;
}

interface DynDonPlanResponse {
  family: string;
  budgetBytes: number;
  mode: string;
  media: string;
  tiers: KiwixDynDonTier[];
  recommendedFilename: string | null;
  priorityCompanions: KiwixPriorityCompanion[];
  error?: string;
}

interface LiveRemapPreviewResponse {
  ok: boolean;
  mirror: string;
  sourceFilename: string;
  outFilename: string;
  originalBytes: number;
  originalEntries: number;
  originalClusters: number;
  remappedBytes: number;
  remappedEntries: number;
  remappedClusters: number;
  mode: string;
  targetBytes: number;
  error?: string;
}

export interface PreDownloadDynDonConfig {
  budgetGib: number; // 0 = auto device free space
  safetyReservePct: 5 | 10 | 20;
  mode: 'uniform' | 'weighted';
  media: 'auto' | 'text' | 'images';
}

const REMAP_TARGET_PRESETS: Array<{ label: string; bytes: number; note: string }> = [
  { label: '10 MiB', bytes: 10 * 1024 * 1024, note: 'Instant in-app' },
  { label: '25 MiB', bytes: 25 * 1024 * 1024, note: 'Instant in-app' },
  { label: '64 MiB', bytes: 64 * 1024 * 1024, note: 'Instant in-app' },
  { label: '120 MiB', bytes: 120 * 1024 * 1024, note: 'Instant in-app' },
  { label: '500 MiB', bytes: 500 * 1024 * 1024, note: 'Stream to disk' },
  { label: '2 GiB', bytes: 2 * 1024 * 1024 * 1024, note: 'Stream to disk' },
];

const EDITION_BUDGET_PRESETS_GIB: Array<{ label: string; gib: number }> = [
  { label: 'Auto Free Space', gib: 0 },
  { label: '500 MiB', gib: 0.5 },
  { label: '2 GiB', gib: 2 },
  { label: '8 GiB', gib: 8 },
  { label: '16 GiB', gib: 16 },
  { label: '64 GiB', gib: 64 },
  { label: '128 GiB', gib: 128 },
];

function extractMirrorHost(url: string): string {
  try {
    return new URL(url).hostname;
  } catch {
    return 'kiwix mirror';
  }
}

export const PreDownloadDynDonModal: React.FC<{
  item: CatalogCollection;
  deviceFreeBytes: number | null;
  config: PreDownloadDynDonConfig;
  onConfigChange: (next: PreDownloadDynDonConfig) => void;
  onClose: () => void;
  onStartDownload: (targetItem: CatalogCollection) => void;
}> = ({
  item,
  deviceFreeBytes,
  config,
  onConfigChange,
  onClose,
  onStartDownload,
}) => {
  const { isProActive, entitlement, openUpgradeModal } = useEnzime();
  const isLifetimeMember =
    entitlement.productId?.toLowerCase().includes('lifetime') ||
    entitlement.productId?.toLowerCase().includes('field_pass');
  const [kiwixMethod, setKiwixMethod] = useState<'live_remap' | 'editions'>('live_remap');

  // On-the-fly cluster remapping target bytes (defaults to 25 MiB for fast instant in-app mounting,
  // or user's chosen smaller budget if <= 2 GiB)
  const initialRemapBytes = (() => {
    if (config.budgetGib > 0) {
      const configured = Math.round(config.budgetGib * 1024 * 1024 * 1024 * (1 - config.safetyReservePct / 100));
      if (configured >= 4 * 1024 * 1024 && configured <= 2 * 1024 * 1024 * 1024) {
        return configured;
      }
    }
    return 25 * 1024 * 1024;
  })();

  const [remapTargetBytes, setRemapTargetBytes] = useState<number>(initialRemapBytes);
  const [remapLoading, setRemapLoading] = useState(false);
  const [remapError, setRemapError] = useState<string | null>(null);
  const [remapPreview, setRemapPreview] = useState<LiveRemapPreviewResponse | null>(null);

  const [editionsLoading, setEditionsLoading] = useState(false);
  const [editionsError, setEditionsError] = useState<string | null>(null);
  const [plan, setPlan] = useState<DynDonPlanResponse | null>(null);
  const [selectedFilename, setSelectedFilename] = useState<string | null>(null);

  const [enzimeDepthPct, setEnzimeDepthPct] = useState<number>(75);

  const rawBudgetBytes =
    config.budgetGib > 0
      ? Math.round(config.budgetGib * 1024 * 1024 * 1024)
      : deviceFreeBytes ?? 16 * 1024 * 1024 * 1024;
  const usableBudgetBytes = Math.round(rawBudgetBytes * (1 - config.safetyReservePct / 100));

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [onClose]);

  // Live HTTP 206 Range cluster-remapping dry-run preview
  useEffect(() => {
    if (item.source !== 'kiwix' || kiwixMethod !== 'live_remap' || !item.acquisitionUrl) return;
    let cancelled = false;
    setRemapLoading(true);
    setRemapError(null);

    const previewUrl = `/api/catalog/kiwix/dyndon-stream?url=${encodeURIComponent(
      item.acquisitionUrl
    )}&targetBytes=${remapTargetBytes}&mode=${encodeURIComponent(config.mode)}&preview=1`;

    fetch(previewUrl)
      .then((r) => r.json())
      .then((data: LiveRemapPreviewResponse) => {
        if (cancelled) return;
        if (!data.ok || data.error) {
          setRemapError(data.error || 'Mirror did not return a live cluster map.');
          setRemapPreview(null);
        } else {
          setRemapPreview(data);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setRemapError(
            err instanceof Error ? err.message : 'Unable to probe Kiwix mirror for cluster remapping.'
          );
          setRemapPreview(null);
        }
      })
      .finally(() => {
        if (!cancelled) setRemapLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item, kiwixMethod, remapTargetBytes, config.mode]);

  // Official pre-built Kiwix depth editions query
  useEffect(() => {
    if (item.source !== 'kiwix' || kiwixMethod !== 'editions') return;
    let cancelled = false;
    setEditionsLoading(true);
    setEditionsError(null);

    const url = `/api/catalog/kiwix/dyndon-plan?filename=${encodeURIComponent(
      item.filename
    )}&title=${encodeURIComponent(item.title)}&lang=${encodeURIComponent(
      item.language || 'en'
    )}&budgetBytes=${usableBudgetBytes}&media=${encodeURIComponent(
      config.media
    )}&mode=${encodeURIComponent(config.mode)}`;

    fetch(url)
      .then((r) => r.json())
      .then((data: DynDonPlanResponse) => {
        if (cancelled) return;
        if (data.error) {
          setEditionsError(data.error);
          setPlan(null);
        } else {
          setPlan(data);
          setSelectedFilename(data.recommendedFilename ?? data.tiers[0]?.filename ?? null);
        }
      })
      .catch((err) => {
        if (!cancelled) {
          setEditionsError(err instanceof Error ? err.message : 'Unable to fetch depth options.');
        }
      })
      .finally(() => {
        if (!cancelled) setEditionsLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [item, kiwixMethod, usableBudgetBytes, config.media, config.mode]);

  const selectedTier =
    plan?.tiers.find((t) => t.filename === selectedFilename) ??
    plan?.tiers.find((t) => t.filename === plan?.recommendedFilename) ??
    plan?.tiers[0] ??
    null;

  const handleConfirmLiveRemap = () => {
    if (!item.acquisitionUrl) return;
    const streamUrl = `/api/catalog/kiwix/dyndon-stream?url=${encodeURIComponent(
      item.acquisitionUrl
    )}&targetBytes=${remapTargetBytes}&mode=${encodeURIComponent(config.mode)}`;

    const remappedBytes = remapPreview?.remappedBytes ?? remapTargetBytes;
    const outFilename =
      remapPreview?.outFilename ??
      item.filename.replace(
        /\.zim$/i,
        `_dyndon_${Math.max(1, Math.round(remappedBytes / (1024 * 1024)))}mb.zim`
      );

    const remappedItem: CatalogCollection = {
      ...item,
      filename: outFilename,
      title: `${item.title} (DynDon ${formatBytes(remappedBytes)})`,
      sizeBytes: remappedBytes,
      sizeGib: Number((remappedBytes / (1024 * 1024 * 1024)).toFixed(4)),
      articleCount: remapPreview?.remappedEntries ?? item.articleCount,
      downloadUrl: streamUrl,
    };

    onStartDownload(remappedItem);
    onClose();
  };

  const handleConfirmKiwixEdition = () => {
    if (!selectedTier) {
      onStartDownload(item);
      onClose();
      return;
    }
    const tailoredCollection: CatalogCollection = {
      id: item.id,
      source: 'kiwix',
      filename: selectedTier.filename,
      title: selectedTier.title,
      language: selectedTier.language,
      tier: 'free',
      publisher: selectedTier.publisher,
      sizeBytes: selectedTier.sizeBytes,
      sizeGib: Number((selectedTier.sizeBytes / (1024 * 1024 * 1024)).toFixed(4)),
      articleCount: selectedTier.articleCount,
      description: selectedTier.description,
      acquisitionUrl: selectedTier.acquisitionUrl,
      flavour: selectedTier.flavour,
      mediaBadge: selectedTier.mediaBadge,
    };
    onStartDownload(tailoredCollection);
    onClose();
  };

  const handleConfirmEnzime = () => {
    const baseUrl =
      item.downloadUrl || `/api/catalog/download?source=enzime&id=${encodeURIComponent(item.id)}`;
    const sep = baseUrl.includes('?') ? '&' : '?';
    const tailoredUrl =
      enzimeDepthPct < 100
        ? `${baseUrl}${sep}depthPct=${enzimeDepthPct}${
            config.mode === 'weighted' ? '&priorityDomains=medicine,water,trauma' : ''
          }`
        : baseUrl;

    const tailoredItem: CatalogCollection = {
      ...item,
      filename:
        enzimeDepthPct < 100
          ? item.filename.replace(/\.zim$/i, `_dyndon_${enzimeDepthPct}pct.zim`)
          : item.filename,
      title: enzimeDepthPct < 100 ? `${item.title} (DynDon ${enzimeDepthPct}%)` : item.title,
      sizeBytes: Math.round((item.sizeBytes * enzimeDepthPct) / 100),
      downloadUrl: tailoredUrl,
    };
    onStartDownload(tailoredItem);
    onClose();
  };

  const handleDownloadCompanion = (comp: KiwixPriorityCompanion) => {
    onStartDownload({
      id: item.id,
      source: 'kiwix',
      filename: comp.filename,
      title: comp.title,
      language: comp.language,
      tier: 'free',
      publisher: comp.publisher,
      sizeBytes: comp.sizeBytes,
      sizeGib: Number((comp.sizeBytes / (1024 * 1024 * 1024)).toFixed(4)),
      articleCount: comp.articleCount,
      description: comp.description,
      acquisitionUrl: comp.acquisitionUrl,
      flavour: comp.flavour,
      mediaBadge: comp.mediaBadge,
    });
    onClose();
  };

  const savingsPct =
    remapPreview && remapPreview.originalBytes > 0
      ? Math.max(
          0,
          Math.min(
            99.99,
            ((remapPreview.originalBytes - remapPreview.remappedBytes) /
              remapPreview.originalBytes) *
              100
          )
        )
      : null;

  const mountsInApp = (remapPreview?.remappedBytes ?? remapTargetBytes) <= 256 * 1024 * 1024;

  return (
    <div
      className="fixed inset-0 z-[110] flex items-center justify-center p-3 sm:p-gutter-lg bg-black/75 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-label="Tailor download depth with DynDon"
        onClick={(e) => e.stopPropagation()}
        className="bg-surface-container-low border border-primary rounded-lg w-full max-w-2xl max-h-[90vh] overflow-y-auto p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg shadow-2xl"
      >
        <header className="flex items-start justify-between gap-gutter-sm border-b border-outline-variant pb-gutter-md">
          <div className="min-w-0">
            <span className="inline-flex items-center gap-1.5 font-label text-label-sm font-semibold uppercase text-primary">
              <span className="material-symbols-outlined text-[16px]" aria-hidden="true">
                tune
              </span>
              <span>Pre-Download DynDon</span>
            </span>
            <h2 className="font-headline text-headline-sm text-on-surface mt-0.5 break-words">
              Remap clusters on the fly to fit your space
            </h2>
            <p className="text-body-sm text-on-surface-variant mt-0.5">
              {item.title} · Full archive{' '}
              <strong className="text-on-surface tabular-nums">{formatBytes(item.sizeBytes)}</strong>
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close DynDon planner"
            className="w-[36px] h-[36px] rounded bg-surface-container text-on-surface-variant hover:text-on-surface border border-outline-variant flex items-center justify-center shrink-0"
          >
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              close
            </span>
          </button>
        </header>

        {/* Kiwix Method Switcher: Live On-the-Fly Cluster Remapping (Default USP) vs Pre-Built Editions */}
        {item.source === 'kiwix' && (
          <div
            role="tablist"
            aria-label="DynDon sizing method"
            className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-xs"
          >
            <button
              type="button"
              role="tab"
              aria-selected={kiwixMethod === 'live_remap'}
              onClick={() => setKiwixMethod('live_remap')}
              className={`min-h-[42px] px-gutter-md py-1.5 rounded text-left transition-colors ${
                kiwixMethod === 'live_remap'
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="block font-label text-label-md">
                On-the-Fly Cluster Remap (DynDon)
              </span>
              <span className="block text-[11px] opacity-85">
                Fetches only the clusters that fit — never downloads full size
              </span>
            </button>
            <button
              type="button"
              role="tab"
              aria-selected={kiwixMethod === 'editions'}
              onClick={() => setKiwixMethod('editions')}
              className={`min-h-[42px] px-gutter-md py-1.5 rounded text-left transition-colors ${
                kiwixMethod === 'editions'
                  ? 'bg-primary-container text-on-primary-container font-semibold'
                  : 'text-on-surface-variant hover:text-on-surface'
              }`}
            >
              <span className="block font-label text-label-md">Pre-Built Depth Editions</span>
              <span className="block text-[11px] opacity-85">
                Compare official Full, Text-Only, Summary &amp; Top 100k editions
              </span>
            </button>
          </div>
        )}

        {/* KIWIX MODE 1: REAL ON-THE-FLY HTTP RANGE CLUSTER REMAPPING */}
        {item.source === 'kiwix' && kiwixMethod === 'live_remap' && (
          <>
            <section className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block font-label text-label-md font-semibold text-on-surface">
                    1. Choose Your Target Book Size
                  </span>
                  <span className="block text-[12px] text-on-surface-variant">
                    EnZIME reads the remote ZIM cluster table via HTTP Range and streams only what
                    fits
                  </span>
                </div>
                <span className="font-mono text-mono-sm font-semibold text-primary bg-success-container px-gutter-sm py-0.5 rounded-sm tabular-nums whitespace-nowrap">
                  Cap: {formatBytes(remapTargetBytes)}
                </span>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-3 gap-1.5">
                {REMAP_TARGET_PRESETS.map((preset) => {
                  const active = remapTargetBytes === preset.bytes;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => setRemapTargetBytes(preset.bytes)}
                      className={`min-h-[44px] px-2.5 py-1.5 rounded border text-left transition-colors ${
                        active
                          ? 'bg-primary-container text-on-primary-container border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      <span className="block font-mono text-mono-sm tabular-nums">
                        {preset.label}
                      </span>
                      <span className="block text-[10px] opacity-80">{preset.note}</span>
                    </button>
                  );
                })}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-gutter-sm pt-2 border-t border-outline-variant">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase text-outline">
                    Cluster Selection Strategy
                  </span>
                  <div className="flex items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, mode: 'uniform' })}
                      className={`min-h-[34px] px-3 rounded border font-label text-label-sm ${
                        config.mode === 'uniform'
                          ? 'bg-secondary-container text-primary border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      Uniform (Even across A–Z)
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, mode: 'weighted' })}
                      className={`min-h-[34px] px-3 rounded border font-label text-label-sm ${
                        config.mode === 'weighted'
                          ? 'bg-secondary-container text-primary border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      Weighted (Front-Loaded Core)
                    </button>
                  </div>
                </div>
                {deviceFreeBytes !== null && (
                  <span className="font-mono text-[11px] text-outline tabular-nums">
                    Free vault space: {formatBytes(deviceFreeBytes)}
                  </span>
                )}
              </div>
            </section>

            <section className="bg-surface-container-lowest border border-primary/50 rounded-md p-gutter-md flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label text-label-md font-semibold text-on-surface">
                  2. Live Cluster Remapping Preview
                </span>
                {remapPreview && (
                  <span className="font-mono text-[11px] text-primary bg-success-container px-2 py-0.5 rounded-sm">
                    HTTP 206 Range Verified · {extractMirrorHost(remapPreview.mirror)}
                  </span>
                )}
              </div>

              {remapLoading && (
                <p className="font-mono text-mono-sm text-primary py-2">
                  Probing remote ZIM header &amp; cluster offsets via HTTP Range...
                </p>
              )}

              {remapError && (
                <div className="bg-surface-container border border-tertiary rounded p-gutter-sm text-body-sm text-tertiary">
                  {remapError}{' '}
                  <button
                    type="button"
                    onClick={() => setKiwixMethod('editions')}
                    className="underline font-semibold ml-1"
                  >
                    Switch to Pre-Built Depth Editions
                  </button>
                </div>
              )}

              {!remapLoading && remapPreview && (
                <>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-sm">
                    <div className="bg-surface-container border border-outline-variant rounded p-gutter-sm">
                      <span className="block font-label text-[11px] uppercase text-outline">
                        Remote Source Archive
                      </span>
                      <span className="block font-mono text-mono-md font-semibold text-on-surface tabular-nums mt-0.5">
                        {formatBytes(remapPreview.originalBytes)}
                      </span>
                      <span className="block font-mono text-[11px] text-on-surface-variant tabular-nums">
                        {remapPreview.originalClusters.toLocaleString()} clusters ·{' '}
                        {remapPreview.originalEntries.toLocaleString()} entries
                      </span>
                    </div>

                    <div className="bg-secondary-container/70 border border-primary rounded p-gutter-sm">
                      <span className="block font-label text-[11px] uppercase text-primary font-semibold">
                        Remapped Output Stream
                      </span>
                      <span className="block font-mono text-mono-md font-semibold text-primary tabular-nums mt-0.5">
                        {formatBytes(remapPreview.remappedBytes)}
                        {savingsPct !== null && (
                          <span className="ml-1.5 text-[11px] font-normal text-on-surface-variant">
                            ({savingsPct.toFixed(1)}% smaller)
                          </span>
                        )}
                      </span>
                      <span className="block font-mono text-[11px] text-on-surface tabular-nums">
                        {remapPreview.remappedClusters.toLocaleString()} remapped clusters ·{' '}
                        {remapPreview.remappedEntries.toLocaleString()} indexed entries
                      </span>
                    </div>
                  </div>

                  <p className="text-[12px] leading-relaxed text-on-surface-variant">
                    {mountsInApp ? (
                      <>
                        <strong className="text-primary">Mounts directly in EnZIME Library:</strong>{' '}
                        Only the {remapPreview.remappedClusters} selected clusters are fetched over
                        the network, cluster pointers are rewritten on the fly, and the finished
                        book saves straight to your offline Library — bypassing Chrome Downloads.
                      </>
                    ) : (
                      <>
                        <strong className="text-on-surface">Streams directly to your drive:</strong>{' '}
                        Only the {remapPreview.remappedClusters} selected clusters are fetched and
                        remapped on the fly into a {formatBytes(remapPreview.remappedBytes)} book
                        (never downloading the full {formatBytes(remapPreview.originalBytes)}). Once
                        saved, open it zero-copy via <strong>Open Downloaded Book</strong>.
                      </>
                    )}
                  </p>
                </>
              )}
            </section>
          </>
        )}

        {/* KIWIX MODE 2: OFFICIAL PRE-BUILT DEPTH EDITIONS */}
        {item.source === 'kiwix' && kiwixMethod === 'editions' && (
          <>
            <section className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <span className="block font-label text-label-md font-semibold text-on-surface">
                    1. Target Storage Space
                  </span>
                  <span className="block text-[12px] text-on-surface-variant">
                    {deviceFreeBytes !== null
                      ? `Detected free browser vault space: ${formatBytes(deviceFreeBytes)}`
                      : 'Choose how much storage space this edition may use'}
                  </span>
                </div>
                <span className="font-mono text-mono-sm font-semibold text-primary bg-success-container px-gutter-sm py-0.5 rounded-sm tabular-nums whitespace-nowrap">
                  Usable: {formatBytes(usableBudgetBytes)}
                </span>
              </div>

              <div className="flex flex-wrap gap-1.5">
                {EDITION_BUDGET_PRESETS_GIB.map((preset) => {
                  const active = config.budgetGib === preset.gib;
                  return (
                    <button
                      key={preset.label}
                      type="button"
                      onClick={() => onConfigChange({ ...config, budgetGib: preset.gib })}
                      className={`min-h-[34px] px-2.5 rounded border font-label text-label-sm transition-colors ${
                        active
                          ? 'bg-primary-container text-on-primary-container border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant hover:text-on-surface'
                      }`}
                    >
                      {preset.label}
                    </button>
                  );
                })}
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-gutter-sm pt-2 border-t border-outline-variant">
                <div className="flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase text-outline">
                    Safety Reserve
                  </span>
                  <div className="flex items-center gap-1">
                    {([5, 10, 20] as const).map((pct) => (
                      <button
                        key={pct}
                        type="button"
                        onClick={() => onConfigChange({ ...config, safetyReservePct: pct })}
                        className={`flex-1 min-h-[32px] rounded border font-mono text-[11px] ${
                          config.safetyReservePct === pct
                            ? 'bg-secondary-container text-primary border-primary font-semibold'
                            : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                        }`}
                      >
                        {pct}%
                      </button>
                    ))}
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase text-outline">
                    Depth Strategy
                  </span>
                  <div className="grid grid-cols-2 gap-1">
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, mode: 'uniform' })}
                      className={`min-h-[32px] px-2 rounded border font-label text-[11px] ${
                        config.mode === 'uniform'
                          ? 'bg-secondary-container text-primary border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      Uniform
                    </button>
                    <button
                      type="button"
                      onClick={() => onConfigChange({ ...config, mode: 'weighted' })}
                      className={`min-h-[32px] px-2 rounded border font-label text-[11px] ${
                        config.mode === 'weighted'
                          ? 'bg-secondary-container text-primary border-primary font-semibold'
                          : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                      }`}
                    >
                      Weighted
                    </button>
                  </div>
                </div>

                <div className="flex flex-col gap-1">
                  <span className="font-label text-[11px] uppercase text-outline">
                    Images &amp; Media
                  </span>
                  <div className="grid grid-cols-3 gap-1">
                    {(
                      [
                        ['auto', 'Auto'],
                        ['text', 'Text'],
                        ['images', 'Images'],
                      ] as const
                    ).map(([val, label]) => (
                      <button
                        key={val}
                        type="button"
                        onClick={() => onConfigChange({ ...config, media: val })}
                        className={`min-h-[32px] px-1.5 rounded border font-label text-[11px] ${
                          config.media === val
                            ? 'bg-secondary-container text-primary border-primary font-semibold'
                            : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                        }`}
                      >
                        {label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>
            </section>

            <section className="flex flex-col gap-gutter-sm">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label text-label-md font-semibold text-on-surface">
                  2. Official Pre-Built Depth Editions
                </span>
                {plan && (
                  <span className="font-mono text-[11px] text-outline">
                    {plan.tiers.length} edition{plan.tiers.length === 1 ? '' : 's'} available
                  </span>
                )}
              </div>

              {editionsLoading && (
                <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md font-mono text-mono-sm text-primary">
                  Checking official {item.title} depth editions against{' '}
                  {formatBytes(usableBudgetBytes)}...
                </div>
              )}

              {editionsError && (
                <div className="bg-surface-container border border-tertiary rounded-md p-gutter-md text-body-sm text-tertiary">
                  {editionsError}
                </div>
              )}

              {!editionsLoading && plan && plan.tiers.length > 0 && (
                <div className="flex flex-col gap-1.5">
                  {plan.tiers.map((tier) => {
                    const isRecommended = tier.filename === plan.recommendedFilename;
                    const isSelected = tier.filename === selectedTier?.filename;
                    return (
                      <button
                        key={tier.filename}
                        type="button"
                        onClick={() => setSelectedFilename(tier.filename)}
                        className={`w-full text-left rounded-md border p-gutter-md transition-colors flex flex-col gap-1 ${
                          isSelected
                            ? 'bg-secondary-container border-primary ring-1 ring-primary/50'
                            : tier.fitsBudget
                            ? 'bg-surface-container-lowest border-outline-variant hover:border-primary/60'
                            : 'bg-surface-container-lowest/60 border-outline-variant/60 opacity-75 hover:opacity-100'
                        }`}
                      >
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-label text-label-md font-semibold text-on-surface">
                            {tier.depthLabel}
                          </span>
                          <div className="flex flex-wrap items-center gap-1.5">
                            {isRecommended && (
                              <span className="font-mono text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded-sm bg-primary-container text-on-primary-container">
                                Best Fit
                              </span>
                            )}
                            <span
                              className={`font-mono text-[11px] font-semibold px-1.5 py-0.5 rounded-sm tabular-nums ${
                                tier.fitsBudget
                                  ? 'text-primary bg-success-container'
                                  : 'text-tertiary bg-tertiary-container'
                              }`}
                            >
                              {formatBytes(tier.sizeBytes)} ·{' '}
                              {tier.fitsBudget ? 'Fits' : 'Too large'}
                            </span>
                          </div>
                        </div>
                        <p className="text-[12px] text-on-surface-variant">
                          {tier.coverageSummary}
                        </p>
                        {tier.articleCount > 0 && (
                          <span className="font-mono text-[11px] text-outline tabular-nums">
                            {tier.articleCount.toLocaleString()} articles
                          </span>
                        )}
                      </button>
                    );
                  })}
                </div>
              )}

              {!editionsLoading &&
                config.mode === 'weighted' &&
                plan &&
                plan.priorityCompanions.length > 0 && (
                  <div className="bg-surface-container border border-secondary/50 rounded-md p-gutter-md flex flex-col gap-2 mt-1">
                    <span className="font-label text-label-sm font-semibold text-secondary uppercase">
                      Weighted Priority Add-Ons (100% Subject Depth)
                    </span>
                    <div className="flex flex-col gap-1.5">
                      {plan.priorityCompanions.map((comp) => (
                        <div
                          key={comp.filename}
                          className="flex flex-wrap items-center justify-between gap-2 bg-surface-container-lowest border border-outline-variant rounded p-2"
                        >
                          <div className="min-w-0 flex-1">
                            <span className="block font-label text-label-sm font-semibold text-on-surface">
                              {comp.title}
                            </span>
                            <span className="block font-mono text-[11px] text-primary tabular-nums">
                              {comp.priorityRole} · {formatBytes(comp.sizeBytes)}
                            </span>
                          </div>
                          <button
                            type="button"
                            onClick={() => handleDownloadCompanion(comp)}
                            className="min-h-[32px] px-2.5 rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:border-primary font-label text-label-sm font-semibold shrink-0"
                          >
                            Download Add-On
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
            </section>
          </>
        )}

        {/* EnZIME Library Server-Side Pre-Download Depth Trimming */}
        {item.source === 'enzime' && (
          <section className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-md">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-label text-label-md font-semibold text-on-surface">
                Server-Side DynDon Depth Before Download
              </span>
              <span className="font-mono text-mono-sm text-primary font-semibold tabular-nums">
                {enzimeDepthPct}% depth (~
                {formatBytes(Math.round((item.sizeBytes * enzimeDepthPct) / 100))})
              </span>
            </div>
            <div className="flex items-center gap-3">
              <span className="font-mono text-[11px] text-outline">35%</span>
              <input
                type="range"
                min={35}
                max={100}
                step={5}
                value={enzimeDepthPct}
                onChange={(e) => setEnzimeDepthPct(Number(e.target.value))}
                className="flex-1 h-2 bg-surface-container rounded-full appearance-none cursor-pointer"
              />
              <span className="font-mono text-[11px] text-outline">100%</span>
            </div>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => onConfigChange({ ...config, mode: 'uniform' })}
                className={`min-h-[32px] px-3 rounded border font-label text-[11px] ${
                  config.mode === 'uniform'
                    ? 'bg-secondary-container text-primary border-primary font-semibold'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                }`}
              >
                Uniform Depth
              </button>
              <button
                type="button"
                onClick={() => onConfigChange({ ...config, mode: 'weighted' })}
                className={`min-h-[32px] px-3 rounded border font-label text-[11px] ${
                  config.mode === 'weighted'
                    ? 'bg-secondary-container text-primary border-primary font-semibold'
                    : 'bg-surface-container-lowest text-on-surface-variant border-outline-variant'
                }`}
              >
                Weighted (Keep Medical &amp; Water 100%)
              </button>
            </div>
            <p className="text-[12px] text-on-surface-variant">
              EnZIME repacks this book to {enzimeDepthPct}% depth before sending it — preserving all
              safety cautions and headings
              {config.mode === 'weighted' ? ' while keeping Medical & Water topics at 100%.' : '.'}
            </p>
          </section>
        )}

        {/* Contextual RevenueCat Upsell / Cross-Sell Strip */}
        {!isProActive ? (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container border border-outline-variant rounded-md px-gutter-md py-2.5">
            <p className="text-[12px] text-on-surface-variant">
              <strong className="text-on-surface">Need per-topic depth sliders after download?</strong>{' '}
              Pro Lite unlocks on-device DynDon repacking, custom excerpts, and curated survival packs.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                openUpgradeModal(
                  'Unlock on-device DynDon topic trimming, multi-book stitching, and curated Prepper libraries.',
                  { placement: 'catalog_pre_dyndon' }
                );
              }}
              className="min-h-[32px] px-3 rounded bg-secondary-container text-primary border border-primary/50 hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
            >
              See Pro Lite
            </button>
          </div>
        ) : !isLifetimeMember ? (
          <div className="flex flex-wrap items-center justify-between gap-2 bg-surface-container border border-outline-variant rounded-md px-gutter-md py-2">
            <p className="text-[12px] text-on-surface-variant">
              <strong className="text-on-surface">Building a long-term bunker vault?</strong>{' '}
              Switch to the one-time Lifetime Field Pass with zero recurring renewals.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                openUpgradeModal('Lock in permanent Pro Lite access with a single Lifetime Field Pass.', {
                  placement: 'lifetime_cross_sell',
                  focusTab: 'cross_sell',
                });
              }}
              className="min-h-[30px] px-2.5 rounded bg-surface-container-lowest text-primary border border-outline-variant hover:border-primary font-label text-label-sm font-semibold whitespace-nowrap shrink-0"
            >
              Lifetime Pass
            </button>
          </div>
        ) : null}

        <footer className="flex flex-wrap items-center justify-end gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
          <button
            type="button"
            onClick={onClose}
            className="min-h-[42px] px-gutter-lg rounded bg-surface-container text-on-surface-variant border border-outline-variant font-label text-label-md"
          >
            Cancel
          </button>
          {item.source === 'kiwix' && kiwixMethod === 'live_remap' ? (
            <button
              type="button"
              disabled={remapLoading || !remapPreview}
              onClick={handleConfirmLiveRemap}
              className="min-h-[42px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold disabled:opacity-50"
            >
              {remapPreview
                ? `Stream Remapped Book (${formatBytes(remapPreview.remappedBytes)})`
                : 'Probing Clusters...'}
            </button>
          ) : item.source === 'kiwix' ? (
            <button
              type="button"
              disabled={editionsLoading || !selectedTier}
              onClick={handleConfirmKiwixEdition}
              className="min-h-[42px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold disabled:opacity-50"
            >
              {selectedTier
                ? `Download Edition (${formatBytes(selectedTier.sizeBytes)})`
                : 'Download'}
            </button>
          ) : (
            <button
              type="button"
              onClick={handleConfirmEnzime}
              className="min-h-[42px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold"
            >
              Download at {enzimeDepthPct}% Depth
            </button>
          )}
        </footer>
      </div>
    </div>
  );
};
