import React, { useEffect, useMemo, useState } from 'react';
import { useEnzime } from '../context/EnzimeContext';
import { formatBytes } from '../lib/storageDb';
import {
  DynDonDistributionMode,
  getPrepperRecommendedWeight,
  PRIORITY_LABELS,
  solveDynDonAllocation,
  TopicPriorityWeight,
} from '../lib/dyndonSolver';
import { resolveDerivativeLicense } from '../lib/zimLicense';

interface DomainGroup {
  domain: string;
  topics: Array<{
    key: string;
    topic: string;
    articleCount: number;
    byteLength: number;
  }>;
  totalBytes: number;
  articleCount: number;
}

const DOMAIN_BAR_COLORS = [
  'bg-primary',
  'bg-secondary',
  'bg-tertiary',
  'bg-emerald-400',
  'bg-indigo-400',
  'bg-amber-400',
];

const PRIORITY_LEVELS: TopicPriorityWeight[] = [0, 1, 2, 3, 4];

export const DynDonView: React.FC = () => {
  const {
    navigate,
    archives,
    articles,
    dyndonSourceZims,
    toggleDyndonSourceZim,
    applyDynDonSelection,
    lastDynDonReport,
    preferences,
    updatePreferences,
    isProActive,
    entitlement,
    openUpgradeModal,
  } = useEnzime();
  const isLifetimeMember =
    entitlement.productId?.toLowerCase().includes('lifetime') ||
    entitlement.productId?.toLowerCase().includes('field_pass');

  const [reviewModalOpen, setReviewModalOpen] = useState(false);
  const [replaceSources, setReplaceSources] = useState(true);
  const [isApplying, setIsApplying] = useState(false);

  // Live device free storage telemetry via StorageManager API
  const [deviceStorage, setDeviceStorage] = useState<{
    usageBytes: number;
    quotaBytes: number;
    freeBytes: number;
  } | null>(null);

  // Core DynDon USP Controls:
  // 1) Keyed to available storage vs manual budget + safety headroom
  const [keyedToDeviceFree, setKeyedToDeviceFree] = useState(true);
  const [safetyReservePct, setSafetyReservePct] = useState<5 | 10 | 20>(10);
  // 2) Distribution mode: Uniform vs Weighted by Topic Priority
  const [distributionMode, setDistributionMode] = useState<DynDonDistributionMode>('uniform');
  // Below the desktop breakpoint the planner shows one step at a time.
  const [phoneStep, setPhoneStep] = useState<1 | 2 | 3 | 4>(1);
  const onStep = (...steps: number[]) => (steps.includes(phoneStep) ? '' : 'max-lg:hidden');
  const goToStep = (step: 1 | 2 | 3 | 4) => {
    setPhoneStep(step);
    window.scrollTo({ top: 0, behavior: 'auto' });
  };
  // 3) Target compression fit ratio (auto-calculated from storage budget when collection > budget,
  //    or manually adjustable to test/compress collections that already fit inside device storage)
  const [manualFitPct, setManualFitPct] = useState<number | null>(null);
  // 4) Per-topic priority weights (0 = Off, 1 = Light, 2 = Normal, 3 = High, 4 = Essential 100%)
  const [topicWeights, setTopicWeights] = useState<Record<string, TopicPriorityWeight>>({});

  // Poll live device free space
  useEffect(() => {
    let active = true;
    const readQuota = async () => {
      try {
        if (navigator.storage?.estimate) {
          const est = await navigator.storage.estimate();
          const quota = est.quota ?? 0;
          const usage = est.usage ?? 0;
          if (active && quota > 0) {
            setDeviceStorage({
              usageBytes: usage,
              quotaBytes: quota,
              freeBytes: Math.max(0, quota - usage),
            });
          }
        }
      } catch {
        // Ignore browsers without StorageManager.estimate
      }
    };
    readQuota();
    return () => {
      active = false;
    };
  }, [archives.length]);

  const effectiveSourceIds = useMemo(
    () => (dyndonSourceZims.length > 0 ? dyndonSourceZims : archives.slice(0, 1).map((a) => a.id)),
    [dyndonSourceZims, archives]
  );

  const sourceArchives = useMemo(
    () => archives.filter((a) => effectiveSourceIds.includes(a.id)),
    [archives, effectiveSourceIds]
  );

  const sourceArticles = useMemo(
    () => articles.filter((a) => effectiveSourceIds.includes(a.zimId)),
    [articles, effectiveSourceIds]
  );

  const licenseResolution = useMemo(
    () =>
      resolveDerivativeLicense(
        sourceArchives.map((a) => ({
          id: a.id,
          title: a.title,
          filename: a.filename,
          license: a.license,
        }))
      ),
    [sourceArchives]
  );

  // Build hierarchical Domain -> Topic tree from real mounted articles
  const domainGroups = useMemo<DomainGroup[]>(() => {
    const map = new Map<string, DomainGroup>();
    for (const art of sourceArticles) {
      let group = map.get(art.domain);
      if (!group) {
        group = { domain: art.domain, topics: [], totalBytes: 0, articleCount: 0 };
        map.set(art.domain, group);
      }
      const key = `${art.domain}::${art.topic}`;
      const artBytes = art.byteLength ?? 2048;
      group.totalBytes += artBytes;
      group.articleCount += 1;
      const existingTopic = group.topics.find((t) => t.key === key);
      if (existingTopic) {
        existingTopic.articleCount += 1;
        existingTopic.byteLength += artBytes;
      } else {
        group.topics.push({
          key,
          topic: art.topic,
          articleCount: 1,
          byteLength: artBytes,
        });
      }
    }
    return [...map.values()].sort((a, b) => b.totalBytes - a.totalBytes);
  }, [sourceArticles]);

  const allTopicEntries = useMemo(
    () => domainGroups.flatMap((g) => g.topics.map((t) => ({ ...t, domain: g.domain }))),
    [domainGroups]
  );

  // Initialize topic weights whenever mounted source topics change
  useEffect(() => {
    setTopicWeights((prev) => {
      const next: Record<string, TopicPriorityWeight> = {};
      for (const t of allTopicEntries) {
        next[t.key] = prev[t.key] ?? 2; // Default Normal (2)
      }
      return next;
    });
  }, [allTopicEntries.map((t) => t.key).join('|')]);

  const totalSourceBytes = useMemo(
    () => sourceArchives.reduce((s, a) => s + a.sizeBytes, 0),
    [sourceArchives]
  );

  const totalArticleContentBytes = useMemo(
    () => sourceArticles.reduce((s, a) => s + (a.byteLength ?? 2048), 0),
    [sourceArticles]
  );

  // Usable device storage budget in bytes (live device free space OR user budget, minus safety reserve)
  const rawDeviceFreeBytes = deviceStorage
    ? deviceStorage.freeBytes
    : preferences.deviceBudgetGib * 1024 * 1024 * 1024;

  const selectedBudgetBytes = preferences.budgetUnlimited
    ? rawDeviceFreeBytes
    : preferences.deviceBudgetGib * 1024 * 1024 * 1024;

  const baseBudgetBytes = keyedToDeviceFree
    ? Math.min(rawDeviceFreeBytes, selectedBudgetBytes)
    : selectedBudgetBytes;

  const usableBudgetBytes = Math.max(
    1024,
    Math.round(baseBudgetBytes * (1 - safetyReservePct / 100))
  );

  const collectionExceedsDeviceBudget = totalSourceBytes > usableBudgetBytes;

  // Target byte budget passed to the DynDon solver:
  // - If mounted books exceed usable device storage, automatically key targetBytes directly to usableBudgetBytes
  // - Otherwise, if user dragged the target-fit slider, solve to that exact target footprint; else 100%
  const activeTargetBytes = useMemo(() => {
    if (manualFitPct !== null) {
      return Math.max(512, Math.round(totalArticleContentBytes * (manualFitPct / 100)));
    }
    if (collectionExceedsDeviceBudget && totalSourceBytes > 0) {
      const ratio = Math.max(0.08, Math.min(1, usableBudgetBytes / totalSourceBytes));
      return Math.max(512, Math.round(totalArticleContentBytes * ratio));
    }
    return Math.max(512, totalArticleContentBytes);
  }, [
    manualFitPct,
    collectionExceedsDeviceBudget,
    totalSourceBytes,
    usableBudgetBytes,
    totalArticleContentBytes,
  ]);

  const effectiveFitPct =
    totalArticleContentBytes > 0
      ? Math.max(10, Math.min(100, Math.round((activeTargetBytes / totalArticleContentBytes) * 100)))
      : 100;

  // Run the real mathematical DynDon solver (Uniform vs Weighted-by-Topic water-filling)
  const solveResult = useMemo(() => {
    return solveDynDonAllocation({
      mode: distributionMode,
      targetBytes: activeTargetBytes,
      overheadBytes: Math.round(totalArticleContentBytes * 0.06),
      topics: allTopicEntries.map((t) => ({
        key: t.key,
        domain: t.domain,
        topic: t.topic,
        byteLength: t.byteLength,
        articleCount: t.articleCount,
        weight: topicWeights[t.key] ?? 2,
      })),
    });
  }, [distributionMode, activeTargetBytes, totalArticleContentBytes, allTopicEntries, topicWeights]);

  const allocationByKey = useMemo(() => {
    const map = new Map(solveResult.allocations.map((a) => [a.key, a]));
    return map;
  }, [solveResult.allocations]);

  // Scale estimated binary output proportionally to real source .zim size
  const contentRatio =
    solveResult.sourceTotalBytes > 0
      ? solveResult.estimatedOutputBytes / solveResult.sourceTotalBytes
      : 1;
  const estimatedAfterBytes =
    solveResult.overallRetentionPct <= 0
      ? 0
      : Math.max(1024, Math.round(totalSourceBytes * (0.14 + 0.86 * contentRatio)));
  const estimatedRecoveredBytes = Math.max(0, totalSourceBytes - estimatedAfterBytes);

  const retainedTopicAllocations = solveResult.allocations.filter((a) => a.retentionPct > 0);
  const keptDomains = [...new Set(retainedTopicAllocations.map((a) => a.domain))];
  const keptTopicKeys = retainedTopicAllocations.map((a) => a.key);
  const estimatedRetainedArticleCount = retainedTopicAllocations.reduce(
    (s, a) => s + a.estimatedRetainedArticles,
    0
  );

  // Domain-level summary for stacked allocation visualization
  const domainSummaries = useMemo(() => {
    return domainGroups.map((g, idx) => {
      const allocs = g.topics
        .map((t) => allocationByKey.get(t.key))
        .filter((x): x is NonNullable<typeof x> => Boolean(x));
      const srcBytes = allocs.reduce((s, a) => s + a.sourceBytes, 0);
      const allocBytes = allocs.reduce((s, a) => s + a.allocatedBytes, 0);
      const pct = srcBytes > 0 ? Math.round((allocBytes / srcBytes) * 100) : 0;
      const allOff = allocs.every((a) => a.weight === 0);
      const colorClass = DOMAIN_BAR_COLORS[idx % DOMAIN_BAR_COLORS.length];
      return {
        domain: g.domain,
        srcBytes,
        allocBytes,
        pct,
        allOff,
        colorClass,
      };
    });
  }, [domainGroups, allocationByKey]);

  // Quick actions
  const handleSelectDistributionMode = (mode: DynDonDistributionMode) => {
    setDistributionMode(mode);
    if (mode === 'weighted') {
      // If all topics are still at default Normal (2), seed helpful prepper weights so the difference is immediately clear
      const allDefault = allTopicEntries.every((t) => (topicWeights[t.key] ?? 2) === 2);
      if (allDefault) {
        const next: Record<string, TopicPriorityWeight> = {};
        for (const t of allTopicEntries) {
          next[t.key] = getPrepperRecommendedWeight(t.domain, t.topic);
        }
        setTopicWeights(next);
      }
      // If user hasn't dialed a tighter budget yet and books fit at 100%, set a clear 65% target so they can see priority allocation in action
      if (!collectionExceedsDeviceBudget && manualFitPct === null) {
        setManualFitPct(65);
      }
    }
  };

  const applyPrepperPreset = () => {
    setDistributionMode('weighted');
    const next: Record<string, TopicPriorityWeight> = {};
    for (const t of allTopicEntries) {
      next[t.key] = getPrepperRecommendedWeight(t.domain, t.topic);
    }
    setTopicWeights(next);
    if (!collectionExceedsDeviceBudget && (manualFitPct === null || manualFitPct >= 95)) {
      setManualFitPct(65);
    }
  };

  const equalizeAllTopics = () => {
    const next: Record<string, TopicPriorityWeight> = {};
    for (const t of allTopicEntries) {
      next[t.key] = 2;
    }
    setTopicWeights(next);
  };

  const setTopicWeight = (key: string, weight: TopicPriorityWeight) => {
    setTopicWeights((prev) => ({ ...prev, [key]: weight }));
  };

  const setDomainWeight = (domain: string, weight: TopicPriorityWeight) => {
    const group = domainGroups.find((g) => g.domain === domain);
    if (!group) return;
    setTopicWeights((prev) => {
      const next = { ...prev };
      for (const t of group.topics) {
        next[t.key] = weight;
      }
      return next;
    });
  };

  const keepOnlyDomain = (domain: string) => {
    const next: Record<string, TopicPriorityWeight> = {};
    for (const t of allTopicEntries) {
      next[t.key] = t.domain === domain ? 4 : 0;
    }
    setDistributionMode('weighted');
    setTopicWeights(next);
    setManualFitPct(100);
  };

  const handleFitToDeviceStorage = () => {
    setKeyedToDeviceFree(true);
    setManualFitPct(null);
  };

  const handleConfirmApply = async () => {
    setIsApplying(true);
    const report = await applyDynDonSelection({
      mode: 'resize',
      targetZimIds: effectiveSourceIds,
      keepDomains: keptDomains,
      keepTopicKeys: keptTopicKeys,
      topicRetentionMap: solveResult.topicRetentionMap,
      distributionMode,
      replaceSources,
    });
    setIsApplying(false);
    if (report) {
      setReviewModalOpen(false);
    }
  };

  const circ = 301.59;
  const retainedArc = Math.min(circ, Math.max(8, (solveResult.overallRetentionPct / 100) * circ));

  const formatBudgetLabel = (gib: number, unlimited: boolean) => {
    if (unlimited) return 'Unlimited';
    if (gib >= 1024) return `${(gib / 1024).toFixed(2).replace(/\.00$/, '')} TiB (${gib} GiB)`;
    return `${gib} GiB`;
  };

  return (
    <div className="px-gutter-lg lg:px-gutter-xl py-gutter-xl lg:py-section max-w-[1200px] w-full mx-auto flex flex-col gap-gutter-xl">
      {/* Screen Heading & Live Savings Summary */}
      <section className="flex flex-col md:flex-row md:items-end justify-between gap-gutter-lg">
        <div className="flex flex-col gap-gutter-xs">
          <span className="font-label text-label-sm text-secondary uppercase">
            DynDon · dynamic download
          </span>
          <h1 className="font-headline text-headline-lg-mobile lg:text-headline-lg text-on-surface">
            Fit your library to your storage
          </h1>
          <p className="text-body-md text-on-surface-variant max-w-prose text-pretty">
            Tell DynDon how much room you have. It shrinks your books to fit, and you choose what
            stays whole.
          </p>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-gutter-sm sm:gap-gutter-md bg-surface-container-low border border-outline-variant rounded-md px-gutter-lg py-gutter-md w-full lg:w-auto lg:shrink-0">
          <div className="flex flex-col min-w-0">
            <span className="font-label text-label-sm text-on-surface-variant uppercase">
              Planned footprint
            </span>
            <span className="font-mono text-mono-md text-on-surface tabular-nums flex flex-wrap items-baseline gap-x-1">
              <span className="text-outline line-through whitespace-nowrap">{formatBytes(totalSourceBytes)}</span>
              <span className="text-outline" aria-hidden="true">
                →
              </span>
              <span className="text-primary font-semibold whitespace-nowrap">{formatBytes(estimatedAfterBytes)}</span>
            </span>
          </div>
          <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-gutter-xs rounded-sm tabular-nums whitespace-nowrap shrink-0">
            -{formatBytes(estimatedRecoveredBytes)}
          </span>
        </div>
      </section>

      {/* One step per page below the desktop breakpoint */}
      <nav
        aria-label="DynDon steps"
        className="lg:hidden sticky top-[56px] z-10 -mx-gutter-lg px-gutter-lg py-gutter-sm bg-background border-b border-outline-variant grid grid-cols-4 gap-gutter-xs"
      >
        {(
          [
            [1, 'Room'],
            [2, 'Keep'],
            [3, 'Topics'],
            [4, 'Result'],
          ] as Array<[1 | 2 | 3 | 4, string]>
        ).map(([step, label]) => (
          <button
            key={step}
            type="button"
            aria-current={phoneStep === step ? 'step' : undefined}
            onClick={() => goToStep(step)}
            className={`flex flex-col items-center justify-center gap-0.5 min-h-[48px] rounded border font-label text-label-sm transition-colors ${
              phoneStep === step
                ? 'bg-primary text-on-primary border-primary font-semibold'
                : step < phoneStep
                ? 'bg-secondary-container text-on-surface border-outline-variant'
                : 'bg-surface-container text-on-surface-variant border-outline-variant'
            }`}
          >
            <span className="font-mono text-mono-sm tabular-nums">{step}</span>
            <span>{label}</span>
          </button>
        ))}
      </nav>

      {/* Step 1: Key to Available Device Storage */}
      <section className={`bg-surface-container-low border border-primary/50 rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-md ${onStep(1)}`}>
        <div className="flex flex-wrap items-start justify-between gap-gutter-md">
          <div className="flex flex-col gap-1">
            <span className="font-label text-label-sm text-primary uppercase font-semibold">
              1. How much room
            </span>
            <h2 className="font-title text-title-md text-on-surface">
              {keyedToDeviceFree
                ? 'Using the free space on this device'
                : 'Using the limit you set'}
            </h2>
            <p className="text-body-sm text-on-surface-variant max-w-2xl">
              For scale: all of English Wikipedia with pictures is about 115 GiB, text only about
              55 GiB. A slice is kept free so the device never fills up.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={handleFitToDeviceStorage}
              className={`inline-flex items-center gap-gutter-xs min-h-[40px] px-gutter-md rounded border font-label text-label-md font-semibold transition-colors ${
                keyedToDeviceFree && manualFitPct === null
                  ? 'bg-primary-container text-on-primary-container border-primary'
                  : 'bg-surface-container text-on-surface border-outline-variant hover:border-primary'
              }`}
            >
              <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                auto_fix_high
              </span>
              <span>Fit to free space</span>
            </button>
          </div>
        </div>

        {/* Live Storage Telemetry Strip */}
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-gutter-sm bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md font-mono text-mono-sm tabular-nums">
          <div>
            <span className="block text-outline uppercase text-[11px]">Device Free Space</span>
            <span className="text-on-surface text-title-sm font-semibold">
              {deviceStorage ? formatBytes(deviceStorage.freeBytes) : formatBudgetLabel(preferences.deviceBudgetGib, preferences.budgetUnlimited)}
            </span>
          </div>
          <div>
            <span className="block text-outline uppercase text-[11px]">Safety Reserve</span>
            <div className="flex items-center gap-1 mt-0.5">
              {([5, 10, 20] as const).map((pct) => (
                <button
                  key={pct}
                  type="button"
                  onClick={() => setSafetyReservePct(pct)}
                  className={`px-1.5 py-0.5 rounded text-[11px] border ${
                    safetyReservePct === pct
                      ? 'bg-secondary-container text-primary border-primary font-semibold'
                      : 'bg-surface-container text-on-surface-variant border-outline-variant'
                  }`}
                >
                  {pct}%
                </button>
              ))}
            </div>
          </div>
          <div>
            <span className="block text-outline uppercase text-[11px]">Usable Library Budget</span>
            <span className="text-primary text-title-sm font-semibold">
              {formatBytes(usableBudgetBytes)}
            </span>
          </div>
          <div>
            <span className="block text-outline uppercase text-[11px]">Fit Status</span>
            <span
              className={`text-title-sm font-semibold ${
                collectionExceedsDeviceBudget ? 'text-tertiary' : 'text-primary'
              }`}
            >
              {collectionExceedsDeviceBudget
                ? `Auto-scaling to ${effectiveFitPct}%`
                : manualFitPct !== null && manualFitPct < 100
                ? `Target fit: ${manualFitPct}%`
                : 'Fits at 100%'}
            </span>
          </div>
        </div>

        {/* Budget Cap Presets + Slider */}
        <div className="flex flex-col gap-gutter-sm">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <span className="font-label text-label-sm text-on-surface-variant">
              Most space books may use
            </span>
            <span className="font-mono text-mono-sm text-primary font-semibold tabular-nums">
              {formatBudgetLabel(preferences.deviceBudgetGib, preferences.budgetUnlimited)}
            </span>
          </div>
          <div className="flex items-center gap-gutter-xs overflow-x-auto md:flex-wrap md:overflow-visible -mx-gutter-lg px-gutter-lg md:mx-0 md:px-0 pb-1 [scrollbar-width:none]">
            {[
              { label: '32 GiB Phone', gib: 32, unlimited: false },
              { label: '64 GiB SD', gib: 64, unlimited: false },
              { label: '128 GiB (Full Wiki)', gib: 128, unlimited: false },
              { label: '256 GiB', gib: 256, unlimited: false },
              { label: '512 GiB', gib: 512, unlimited: false },
              { label: '1 TiB', gib: 1024, unlimited: false },
              { label: '2 TiB', gib: 2048, unlimited: false },
              { label: 'Unlimited', gib: preferences.deviceBudgetGib, unlimited: true },
            ].map((preset) => {
              const active = preset.unlimited
                ? preferences.budgetUnlimited
                : !preferences.budgetUnlimited && preferences.deviceBudgetGib === preset.gib;
              return (
                <button
                  key={preset.label}
                  type="button"
                  onClick={() => {
                    setKeyedToDeviceFree(false);
                    updatePreferences({
                      deviceBudgetGib: preset.gib,
                      budgetUnlimited: preset.unlimited,
                    });
                  }}
                  className={`min-h-[44px] md:min-h-[34px] px-gutter-md md:px-gutter-sm shrink-0 whitespace-nowrap rounded border font-mono text-mono-sm transition-colors ${
                    active
                      ? 'bg-secondary-container text-primary border-primary font-semibold'
                      : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                  }`}
                >
                  {preset.label}
                </button>
              );
            })}
          </div>

          {!preferences.budgetUnlimited && (
            <div className="flex items-center gap-gutter-md pt-1">
              <input
                type="range"
                min={16}
                max={2048}
                step={16}
                value={Math.min(2048, Math.max(16, preferences.deviceBudgetGib))}
                onInput={(e) => {
                  setKeyedToDeviceFree(false);
                  updatePreferences({
                    deviceBudgetGib: Number(e.currentTarget.value),
                    budgetUnlimited: false,
                  });
                }}
                onChange={(e) => {
                  setKeyedToDeviceFree(false);
                  updatePreferences({
                    deviceBudgetGib: Number(e.target.value),
                    budgetUnlimited: false,
                  });
                }}
                className="flex-1 h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
              />
              <input
                type="number"
                min={16}
                max={16384}
                step={16}
                aria-label="Custom storage budget in GiB"
                value={preferences.deviceBudgetGib}
                onChange={(e) => {
                  setKeyedToDeviceFree(false);
                  const v = Math.max(16, Math.min(16384, Number(e.target.value) || 128));
                  updatePreferences({ deviceBudgetGib: v, budgetUnlimited: false });
                }}
                className="w-24 min-h-[36px] px-gutter-sm rounded bg-surface-container-lowest border border-outline-variant text-on-surface font-mono text-mono-sm text-right"
              />
              <span className="font-mono text-mono-sm text-outline">GiB</span>
            </div>
          )}
        </div>

        {/* Target Footprint Fit Slider — lets you immediately dial exact target size for mounted books */}
        <div className="bg-surface-container border border-outline-variant rounded-md p-gutter-md flex flex-col gap-gutter-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <span className="block font-label text-label-md text-on-surface font-semibold">
                Keep {effectiveFitPct}% of the original
              </span>
              <span className="text-body-sm text-on-surface-variant">
                {collectionExceedsDeviceBudget
                  ? 'Shrunk to fit the room you have. Drag to change it.'
                  : 'Your books fit as they are. Drag left to make them smaller.'}
              </span>
            </div>
            <span className="font-mono text-mono-md text-primary tabular-nums font-semibold">
              {formatBytes(estimatedAfterBytes)} / {formatBytes(totalSourceBytes)}
            </span>
          </div>
          <div className="flex items-center gap-gutter-md min-h-[38px]">
            <span className="font-mono text-mono-sm text-outline">20%</span>
            <input
              type="range"
              min={20}
              max={100}
              step={5}
              value={effectiveFitPct}
              onInput={(e) => setManualFitPct(Number(e.currentTarget.value))}
              onChange={(e) => setManualFitPct(Number(e.target.value))}
              className="flex-1 h-2 bg-surface-container-lowest rounded-full appearance-none cursor-pointer"
            />
            <span className="font-mono text-mono-sm text-outline">100%</span>
          </div>
          <div className="flex flex-wrap items-center justify-between gap-gutter-xs font-mono text-mono-sm text-outline">
            <button type="button" onClick={() => setManualFitPct(35)} className="hover:text-primary">
              Smallest (35%)
            </button>
            <button type="button" onClick={() => setManualFitPct(55)} className="hover:text-primary">
              Travel (55%)
            </button>
            <button type="button" onClick={() => setManualFitPct(75)} className="hover:text-primary">
              Balanced (75%)
            </button>
            <button
              type="button"
              onClick={() => setManualFitPct(null)}
              className="text-primary hover:underline"
            >
              Auto ({collectionExceedsDeviceBudget ? 'fit free space' : 'keep everything'})
            </button>
          </div>
        </div>
      </section>

      {/* Pro Lite Banner if on Free Plan */}
      {!isProActive && (
        <div className={`bg-surface-container border border-secondary/60 rounded-lg p-gutter-lg flex flex-wrap items-center justify-between gap-gutter-md ${onStep(4)}`}>
          <div className="flex flex-col gap-1">
            <span className="font-mono text-mono-sm text-secondary uppercase">
              Pro-Prepper Pro Lite
            </span>
            <p className="text-body-sm text-on-surface">
              Planning here costs nothing. Saving the shrunken book to this device is part of
              Pro-Prepper Pro Lite.
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              openUpgradeModal(
                'DynDon storage-keyed repacking is included in Pro-Prepper Pro Lite.',
                { placement: 'dyndon_planner' }
              )
            }
            className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold"
          >
            Unlock Pro Lite
          </button>
        </div>
      )}

      {/* Measured Storage Recovery Report (after a real DynDon run) */}
      {lastDynDonReport && (
        <section
          aria-label="Last DynDon measured recovery report"
          className={`bg-surface-container-low border border-primary rounded-lg p-gutter-xl flex flex-col gap-gutter-md ${onStep(4)}`}
        >
          <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
            <div className="flex items-center gap-gutter-sm">
              <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
                verified
              </span>
              <h2 className="font-title text-title-md text-on-surface">
                Resized Offline Book Ready · {lastDynDonReport.outputZimId}
              </h2>
            </div>
            <div className="flex items-center gap-gutter-xs">
              {lastDynDonReport.distributionMode && (
                <span className="font-mono text-mono-sm text-secondary bg-secondary-container px-gutter-sm py-0.5 rounded-sm uppercase">
                  {lastDynDonReport.distributionMode === 'weighted'
                    ? 'Weighted by Topic'
                    : 'Uniform Distribution'}
                </span>
              )}
              <span className="font-mono text-mono-sm text-primary bg-success-container px-gutter-sm py-0.5 rounded-sm tabular-nums">
                Saved {formatBytes(lastDynDonReport.recoveredBytes)}
              </span>
            </div>
          </div>

          <div className="grid grid-cols-2 md:grid-cols-4 gap-gutter-md bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-md font-mono text-mono-sm tabular-nums">
            <div>
              <span className="block text-outline uppercase">Before</span>
              <span className="text-on-surface text-title-md">
                {formatBytes(lastDynDonReport.beforeBytes)}
              </span>
            </div>
            <div>
              <span className="block text-outline uppercase">After</span>
              <span className="text-primary text-title-md">
                {formatBytes(lastDynDonReport.afterBytes)}
              </span>
            </div>
            <div>
              <span className="block text-outline uppercase">Articles Kept</span>
              <span className="text-on-surface text-title-md">
                {lastDynDonReport.retainedArticleCount} kept · {lastDynDonReport.excludedArticleCount}{' '}
                trimmed
              </span>
            </div>
            <div>
              <span className="block text-outline uppercase">Your Note Links</span>
              <span className="text-secondary text-title-md">
                {lastDynDonReport.survivingNoteAnchors} preserved
              </span>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-gutter-sm">
            <button
              type="button"
              onClick={() => navigate('R05', { zimId: lastDynDonReport.outputZimId })}
              className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-md font-semibold"
            >
              Open Resized Book in Reader
            </button>
            <button
              type="button"
              onClick={() => navigate('R06')}
              className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high font-label text-label-md"
            >
              Check Saved Notes
            </button>
            {isProActive && !isLifetimeMember && (
              <button
                type="button"
                onClick={() =>
                  openUpgradeModal(
                    'Keep permanent DynDon access with no renewals via the one-time Lifetime Field Pass.',
                    { placement: 'lifetime_cross_sell', focusTab: 'cross_sell' }
                  )
                }
                className="min-h-[40px] px-gutter-md rounded text-primary hover:underline font-label text-label-sm font-semibold ml-auto"
              >
                Switch to Lifetime Field Pass →
              </button>
            )}
          </div>
        </section>
      )}

      {/* Primary 12-Col Grid */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-gutter-xl items-start">
        {/* Left Column: Distribution Strategy, Source Books & Topic Depth Table (7 cols) */}
        <div className={`lg:col-span-7 min-w-0 flex flex-col gap-gutter-xl ${onStep(2, 3)}`}>
          {/* Step 2: Uniform Distribution vs Weighted by Topic */}
          <section className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg lg:p-gutter-xl flex flex-col gap-gutter-lg">
            <div className={`flex flex-col gap-gutter-xs ${onStep(2)}`}>
              <span className="font-label text-label-sm text-primary uppercase font-semibold">
                2. What stays whole
              </span>
              <h2 className="font-title text-title-md text-on-surface">
                How should DynDon share the space between your books?
              </h2>
            </div>

            <div className={`grid grid-cols-1 sm:grid-cols-2 gap-gutter-md ${onStep(2)}`} role="radiogroup" aria-label="Storage distribution mode">
              <button
                type="button"
                role="radio"
                aria-checked={distributionMode === 'uniform'}
                onClick={() => handleSelectDistributionMode('uniform')}
                className={`flex flex-col items-start gap-gutter-xs p-gutter-lg rounded-md border text-left transition-all ${
                  distributionMode === 'uniform'
                    ? 'border-primary bg-secondary-container ring-2 ring-primary/40'
                    : 'border-outline-variant bg-surface-container hover:border-primary/60'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface font-semibold">
                    <span className="material-symbols-outlined text-primary text-[20px]" aria-hidden="true">
                      balance
                    </span>
                    <span>Trim everything evenly</span>
                  </span>
                  {distributionMode === 'uniform' && (
                    <span className="font-mono text-[11px] text-primary bg-success-container px-1.5 py-0.5 rounded-sm">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="text-body-sm text-on-surface-variant">
                  Every topic loses the same share, so nothing is cut deeper than anything else.
                </p>
              </button>

              <button
                type="button"
                role="radio"
                aria-checked={distributionMode === 'weighted'}
                onClick={() => handleSelectDistributionMode('weighted')}
                className={`flex flex-col items-start gap-gutter-xs p-gutter-lg rounded-md border text-left transition-all ${
                  distributionMode === 'weighted'
                    ? 'border-primary bg-secondary-container ring-2 ring-primary/40'
                    : 'border-outline-variant bg-surface-container hover:border-primary/60'
                }`}
              >
                <div className="flex items-center justify-between w-full">
                  <span className="inline-flex items-center gap-gutter-xs font-label text-label-lg text-on-surface font-semibold">
                    <span className="material-symbols-outlined text-secondary text-[20px]" aria-hidden="true">
                      tune
                    </span>
                    <span>Protect what matters most</span>
                  </span>
                  {distributionMode === 'weighted' && (
                    <span className="font-mono text-[11px] text-primary bg-success-container px-1.5 py-0.5 rounded-sm">
                      ACTIVE
                    </span>
                  )}
                </div>
                <p className="text-body-sm text-on-surface-variant">
                  Medicine, water and whatever you rank first stay whole. The rest shrinks to fit
                  what is left.
                </p>
              </button>
            </div>

            {/* Source Books Selector */}
            <div className={`flex flex-col gap-gutter-xs pt-gutter-sm border-t border-outline-variant ${onStep(2)}`}>
              <div className="flex items-center justify-between gap-gutter-md">
                <span className="font-label text-label-md text-on-surface">
                  Books in this plan
                </span>
                <span className="font-mono text-mono-sm text-primary tabular-nums">
                  {effectiveSourceIds.length} of {archives.length} selected
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-gutter-xs">
                {archives.map((archive) => {
                  const checked = effectiveSourceIds.includes(archive.id);
                  return (
                    <label
                      key={archive.id}
                      className="flex items-center justify-between gap-gutter-sm px-gutter-md min-h-[44px] rounded bg-surface-container-lowest border border-outline-variant cursor-pointer hover:bg-surface-container transition-colors"
                    >
                      <span className="flex items-center gap-gutter-sm min-w-0">
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={() => toggleDyndonSourceZim(archive.id)}
                          className="rounded border-outline shrink-0 accent-[#34E0D4]"
                        />
                        <span className="text-body-sm text-on-surface truncate">
                          {archive.shortLabel}
                        </span>
                      </span>
                      <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums shrink-0">
                        {formatBytes(archive.sizeBytes)}
                      </span>
                    </label>
                  );
                })}
              </div>
            </div>

            {/* Step 3: Per-Domain & Per-Topic Allocation Controls */}
            <div className={`flex flex-col gap-gutter-md lg:pt-gutter-sm lg:border-t border-outline-variant ${onStep(3)}`}>
              <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                <div>
                  <span className="block font-label text-label-sm text-primary uppercase font-semibold">
                    3. Topic by topic
                  </span>
                  <h3 className="font-title text-title-md text-on-surface">
                    {distributionMode === 'uniform'
                      ? 'Every topic trimmed by the same amount'
                      : 'The topics you rank highest stay whole'}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-gutter-xs">
                  {distributionMode === 'weighted' && (
                    <>
                      <button
                        type="button"
                        onClick={applyPrepperPreset}
                        className="min-h-[32px] px-gutter-sm rounded bg-secondary-container text-primary border border-primary/50 hover:border-primary font-label text-label-sm font-semibold"
                      >
                        Prioritize Medicine &amp; Water
                      </button>
                      <button
                        type="button"
                        onClick={equalizeAllTopics}
                        className="min-h-[32px] px-gutter-sm rounded bg-surface-container text-on-surface-variant border border-outline-variant hover:text-on-surface font-label text-label-sm"
                      >
                        Reset equal
                      </button>
                    </>
                  )}
                </div>
              </div>

              {domainGroups.map((group, gIdx) => {
                const summary = domainSummaries[gIdx];
                const domainActive = !summary?.allOff;

                return (
                  <div
                    key={group.domain}
                    className={`border rounded-md overflow-hidden ${
                      domainActive
                        ? 'border-outline-variant bg-surface-container-lowest'
                        : 'border-outline-variant/50 bg-surface-container-lowest/50 opacity-75'
                    }`}
                  >
                    {/* Domain Header Row */}
                    <div className="flex flex-wrap items-center justify-between gap-gutter-sm px-gutter-md py-gutter-sm bg-surface-container border-b border-outline-variant">
                      <label className="flex items-center gap-gutter-sm cursor-pointer min-h-[34px]">
                        <input
                          type="checkbox"
                          checked={domainActive}
                          onChange={() => setDomainWeight(group.domain, domainActive ? 0 : 2)}
                          className="rounded border-outline accent-[#34E0D4] w-4 h-4"
                        />
                        <span
                          className={`w-2.5 h-2.5 rounded-full shrink-0 ${summary?.colorClass ?? 'bg-primary'}`}
                          aria-hidden="true"
                        />
                        <span className="font-label text-label-lg text-on-surface font-semibold">
                          {group.domain}
                        </span>
                        <span className="font-mono text-mono-sm text-primary tabular-nums">
                          {summary?.pct ?? 0}% depth
                        </span>
                      </label>
                      <button
                        type="button"
                        onClick={() => keepOnlyDomain(group.domain)}
                        className="min-h-[30px] px-gutter-sm rounded bg-secondary-container text-primary border border-outline-variant hover:border-primary font-mono text-mono-sm"
                      >
                        Keep only this subject
                      </button>
                    </div>

                    {/* Nested Topics */}
                    <div className="divide-y divide-outline-variant">
                      {group.topics.map((topic) => {
                        const alloc = allocationByKey.get(topic.key);
                        const weight = topicWeights[topic.key] ?? 2;
                        const pct = alloc?.retentionPct ?? 0;
                        const tier = alloc?.depthTier ?? 'Excluded';
                        const isIncluded = weight > 0 && pct > 0;

                        return (
                          <div
                            key={topic.key}
                            className="flex flex-col gap-gutter-xs px-gutter-md py-gutter-sm hover:bg-surface-container/60 transition-colors"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-gutter-sm">
                              <div className="flex items-center gap-gutter-sm min-w-0">
                                {distributionMode === 'uniform' && (
                                  <input
                                    type="checkbox"
                                    checked={weight > 0}
                                    onChange={() => setTopicWeight(topic.key, weight > 0 ? 0 : 2)}
                                    className="rounded border-outline accent-[#34E0D4]"
                                  />
                                )}
                                <span
                                  className={`text-body-md font-medium ${
                                    isIncluded ? 'text-on-surface' : 'text-on-surface-variant line-through'
                                  }`}
                                >
                                  {topic.topic}
                                </span>
                                <span
                                  className={`font-mono text-[11px] px-1.5 py-0.5 rounded-sm ${
                                    pct >= 90
                                      ? 'text-primary bg-success-container'
                                      : pct >= 30
                                      ? 'text-secondary bg-secondary-container'
                                      : pct > 0
                                      ? 'text-tertiary bg-tertiary-container'
                                      : 'text-outline bg-surface-container'
                                  }`}
                                >
                                  {pct}% · {tier}
                                </span>
                              </div>

                              <span className="font-mono text-mono-sm text-on-surface-variant tabular-nums">
                                {isIncluded
                                  ? `${formatBytes(alloc?.allocatedBytes ?? 0)} / ${formatBytes(topic.byteLength)}`
                                  : 'Excluded'}
                              </span>
                            </div>

                            {/* Live Allocation Depth Bar */}
                            <div className="w-full h-1.5 bg-surface-container rounded-full overflow-hidden">
                              <div
                                className={`h-full transition-all duration-150 ${
                                  pct >= 90
                                    ? 'bg-primary'
                                    : pct >= 35
                                    ? 'bg-secondary'
                                    : 'bg-tertiary'
                                }`}
                                style={{ width: `${pct}%` }}
                              />
                            </div>

                            {/* Weighted-by-Topic Priority Selector */}
                            {distributionMode === 'weighted' && (
                              <div className="flex flex-wrap items-center gap-1 pt-0.5">
                                <span className="font-label text-[11px] text-outline mr-1">
                                  Priority:
                                </span>
                                {PRIORITY_LEVELS.map((lvl) => {
                                  const selected = weight === lvl;
                                  return (
                                    <button
                                      key={lvl}
                                      type="button"
                                      onClick={() => setTopicWeight(topic.key, lvl)}
                                      className={`px-2 py-0.5 rounded text-[11px] font-label border transition-colors ${
                                        selected
                                          ? lvl === 4
                                            ? 'bg-success-container text-primary border-primary font-semibold'
                                            : lvl === 0
                                            ? 'bg-tertiary-container text-tertiary border-tertiary font-semibold'
                                            : 'bg-secondary-container text-primary border-primary font-semibold'
                                          : 'bg-surface-container text-on-surface-variant border-outline-variant hover:text-on-surface'
                                      }`}
                                    >
                                      {PRIORITY_LABELS[lvl]}
                                    </button>
                                  );
                                })}
                              </div>
                            )}
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Media Detail Policy */}
            <label className={`flex flex-col gap-gutter-xs pt-gutter-sm border-t border-outline-variant ${onStep(3)}`}>
              <span className="font-label text-label-md text-on-surface">Pictures</span>
              <select
                value={preferences.mediaDetailPolicy}
                onChange={(e) =>
                  updatePreferences({
                    mediaDetailPolicy: e.target.value as
                      | 'diagrams-compress-photos'
                      | 'full'
                      | 'diagrams-only',
                  })
                }
                className="w-full min-h-[44px] px-gutter-md rounded bg-surface-container-lowest border border-outline-variant text-on-surface text-body-md focus:border-primary focus:outline-none"
              >
                <option value="diagrams-compress-photos">Keep diagrams sharp, compress photos</option>
                <option value="full">Keep every picture at full size</option>
                <option value="diagrams-only">Text and diagrams only (smallest)</option>
              </select>
            </label>

          </section>
        </div>

        {/* Right Column: Visual Storage Budget Breakdown & Repack Action (5 cols) */}
        <div className={`lg:col-span-5 min-w-0 flex flex-col gap-gutter-xl lg:sticky lg:top-[76px] ${onStep(4)}`}>
          <article className="min-w-0 bg-surface-container-low border border-outline-variant rounded-lg p-gutter-lg sm:p-gutter-xl flex flex-col gap-gutter-lg">
            <header className="flex items-start justify-between gap-gutter-md">
              <div>
                <h2 className="font-title text-title-md text-on-surface">
                  What you end up with
                </h2>
                <p className="text-body-sm text-on-surface-variant">
                  {distributionMode === 'uniform'
                    ? 'Every subject trimmed evenly'
                    : 'Priority-weighted depth by topic'}
                </p>
              </div>
              <span className="font-mono text-mono-sm px-gutter-sm py-gutter-xs rounded-sm text-primary bg-success-container shrink-0 tabular-nums">
                {solveResult.overallRetentionPct}% KEPT
              </span>
            </header>

            {/* Stacked Domain Share Bar */}
            <div className="flex flex-col gap-gutter-xs">
              <div className="flex items-center justify-between text-[12px] font-label text-on-surface-variant">
                <span>Space by subject</span>
                <span className="font-mono text-mono-sm tabular-nums">
                  {formatBytes(estimatedAfterBytes)} planned
                </span>
              </div>
              <div className="w-full h-4 rounded-md bg-surface-container-lowest border border-outline-variant overflow-hidden flex">
                {domainSummaries.map((d) => {
                  const sharePct =
                    solveResult.sourceTotalBytes > 0
                      ? (d.allocBytes / solveResult.sourceTotalBytes) * 100
                      : 0;
                  if (sharePct <= 0) return null;
                  return (
                    <div
                      key={d.domain}
                      className={`${d.colorClass} h-full transition-all duration-150`}
                      style={{ width: `${sharePct}%` }}
                      title={`${d.domain}: ${d.pct}% depth (${formatBytes(d.allocBytes)})`}
                    />
                  );
                })}
              </div>
              <div className="flex flex-wrap gap-x-3 gap-y-1 pt-1">
                {domainSummaries.map((d) => (
                  <span
                    key={d.domain}
                    className="inline-flex items-center gap-1.5 font-mono text-[11px] text-on-surface-variant tabular-nums"
                  >
                    <span className={`w-2 h-2 rounded-full ${d.colorClass}`} />
                    <span>
                      {d.domain}: <strong className="text-on-surface">{d.pct}%</strong>
                    </span>
                  </span>
                ))}
              </div>
            </div>

            {/* Retention Ring + Byte Metrics */}
            <div className="flex flex-col sm:flex-row items-center gap-gutter-lg bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg">
              <div className="relative w-[124px] h-[124px] shrink-0 flex items-center justify-center">
                <svg
                  viewBox="0 0 120 120"
                  className="w-full h-full -rotate-90"
                  role="img"
                  aria-label={`Retention ring: ${solveResult.overallRetentionPct}% of content retained`}
                >
                  <circle cx="60" cy="60" r="48" fill="none" stroke="rgba(148,163,184,0.18)" strokeWidth="14" />
                  <circle
                    cx="60"
                    cy="60"
                    r="48"
                    fill="none"
                    stroke="var(--color-primary)"
                    strokeWidth="14"
                    strokeDasharray={`${retainedArc.toFixed(1)} ${circ}`}
                    strokeDashoffset="0"
                  />
                </svg>
                <div className="absolute inset-0 flex flex-col items-center justify-center text-center">
                  <span className="font-mono text-headline-sm text-on-surface tabular-nums">
                    {solveResult.overallRetentionPct}%
                  </span>
                  <span className="font-mono text-mono-sm text-on-surface-variant">retained</span>
                </div>
              </div>

              <div className="flex-1 w-full grid grid-cols-1 gap-gutter-sm">
                <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
                  <span className="text-label-sm text-on-surface-variant uppercase">Original size</span>
                  <span className="font-mono text-title-md text-on-surface tabular-nums">
                    {formatBytes(totalSourceBytes)}
                  </span>
                </div>
                <div className="flex items-center justify-between border-b border-outline-variant pb-gutter-xs">
                  <span className="text-label-sm text-on-surface-variant uppercase">Resized output</span>
                  <span className="font-mono text-title-md text-primary tabular-nums">
                    {formatBytes(estimatedAfterBytes)}
                  </span>
                </div>
                <div className="flex items-center justify-between">
                  <span className="text-label-sm text-on-surface-variant uppercase">Space saved</span>
                  <span className="font-mono text-title-md text-secondary tabular-nums">
                    {formatBytes(estimatedRecoveredBytes)}
                  </span>
                </div>
              </div>
            </div>

            <p className="text-body-sm text-on-surface-variant">
              Safety cautions and your own highlights and notes are kept at every size.
            </p>

            <footer className="flex flex-col gap-gutter-sm pt-gutter-sm border-t border-outline-variant">
              <button
                type="button"
                disabled={keptTopicKeys.length === 0}
                onClick={() => setReviewModalOpen(true)}
                className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-xl rounded bg-primary-container text-on-primary-container hover:bg-primary transition-colors font-label text-label-lg font-semibold disabled:opacity-40"
              >
                Review and save the smaller book
              </button>
              <button
                type="button"
                onClick={() => navigate('D08')}
                className="w-full inline-flex items-center justify-center min-h-[44px] px-gutter-xl rounded bg-secondary-container text-on-secondary-container border border-outline-variant hover:bg-surface-container-high transition-colors font-label text-label-lg"
              >
                Make an excerpt or join books
              </button>
            </footer>
          </article>
        </div>
      </div>

      {/* Step-to-step controls below the desktop breakpoint */}
      <div className="lg:hidden grid grid-cols-2 gap-gutter-sm">
        <button
          type="button"
          disabled={phoneStep === 1}
          onClick={() => goToStep((phoneStep - 1) as 1 | 2 | 3)}
          className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] rounded bg-surface-container text-on-surface border border-outline-variant font-label text-label-lg disabled:opacity-40"
        >
          <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
            arrow_back
          </span>
          <span>Back</span>
        </button>
        {phoneStep < 4 ? (
          <button
            type="button"
            onClick={() => goToStep((phoneStep + 1) as 2 | 3 | 4)}
            className="inline-flex items-center justify-center gap-gutter-xs min-h-[48px] rounded bg-primary text-on-primary font-label text-label-lg font-semibold"
          >
            <span>{phoneStep === 3 ? 'See the result' : 'Next'}</span>
            <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
              arrow_forward
            </span>
          </button>
        ) : (
          <span className="inline-flex items-center justify-center min-h-[48px] font-mono text-mono-sm text-on-surface-variant">
            Step 4 of 4
          </span>
        )}
      </div>

      {/* Review & Apply Repack Modal */}
      {reviewModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-gutter-lg bg-black/70 backdrop-blur-xs">
          <div className="bg-surface-container-low border border-outline-variant rounded-lg p-gutter-xl max-w-lg w-full flex flex-col gap-gutter-lg max-h-[90vh] overflow-y-auto">
            <header className="flex items-start justify-between gap-gutter-md">
              <div className="flex flex-col gap-gutter-xs">
                <span className="font-label text-label-sm text-primary uppercase">
                  Confirm Storage-Keyed Resize
                </span>
                <h2 className="font-headline text-headline-sm text-on-surface">
                  Build resized offline book
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                aria-label="Close review modal"
                className="w-[36px] h-[36px] rounded bg-surface-container text-on-surface-variant flex items-center justify-center border border-outline-variant"
              >
                <span className="material-symbols-outlined text-[18px]" aria-hidden="true">
                  close
                </span>
              </button>
            </header>

            <div className="bg-surface-container-lowest border border-outline-variant rounded-md p-gutter-lg flex flex-col gap-gutter-sm font-mono text-mono-sm tabular-nums">
              <div className="flex justify-between gap-2">
                <span className="text-on-surface-variant">Distribution mode</span>
                <span className="text-primary font-semibold">
                  {distributionMode === 'weighted' ? 'Weighted by Topic' : 'Uniform Distribution'}
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-on-surface-variant">Kept topics / articles</span>
                <span className="text-on-surface">
                  {keptTopicKeys.length} topics · ~{estimatedRetainedArticleCount} articles
                </span>
              </div>
              <div className="flex justify-between gap-2">
                <span className="text-on-surface-variant">Original size</span>
                <span className="text-on-surface">{formatBytes(totalSourceBytes)}</span>
              </div>
              <div className="flex justify-between gap-2 pt-gutter-xs border-t border-outline-variant">
                <span className="text-on-surface-variant">Estimated space saved</span>
                <span className="text-primary font-semibold">
                  {formatBytes(estimatedRecoveredBytes)} ({solveResult.overallRetentionPct}% kept)
                </span>
              </div>
            </div>

            <div className="flex flex-col gap-1 max-h-40 overflow-y-auto bg-surface-container border border-outline-variant rounded-md p-gutter-md">
              <span className="font-label text-label-sm text-outline uppercase">
                Solved Per-Topic Depth
              </span>
              {solveResult.allocations.map((a) => (
                <div
                  key={a.key}
                  className="flex items-center justify-between text-body-sm font-mono tabular-nums"
                >
                  <span className="text-on-surface truncate pr-2">{a.topic}</span>
                  <span className={a.retentionPct > 0 ? 'text-primary shrink-0' : 'text-outline shrink-0'}>
                    {a.retentionPct}% · {a.depthTier}
                  </span>
                </div>
              ))}
            </div>

            {/* Derivative License Provenance & Compatibility Remarking */}
            <div
              className={`rounded-md border p-gutter-md flex flex-col gap-1.5 ${
                !licenseResolution.compatible
                  ? 'bg-tertiary-container/30 border-tertiary'
                  : 'bg-surface-container border-outline-variant'
              }`}
            >
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-label text-label-sm font-semibold text-on-surface">
                  Derivative ZIM License Remarking
                </span>
                <span className="font-mono text-[11px] font-semibold text-primary">
                  M/License: {licenseResolution.resolvedSpdx}
                </span>
              </div>
              <p className="text-[12px] text-on-surface-variant leading-snug">
                {licenseResolution.explanation}
              </p>
              {licenseResolution.sourceLicenses.length > 0 && (
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 font-mono text-[11px] text-outline">
                  {licenseResolution.sourceLicenses.map((src) => (
                    <span key={src.zimId}>
                      {src.title}: {src.rawLicense}
                    </span>
                  ))}
                </div>
              )}
              {!licenseResolution.compatible && licenseResolution.warning && (
                <p className="text-[12px] text-tertiary font-medium pt-0.5">
                  {licenseResolution.warning}
                </p>
              )}
            </div>

            <label className="flex items-start gap-gutter-sm cursor-pointer">
              <input
                type="checkbox"
                checked={replaceSources}
                onChange={(e) => setReplaceSources(e.target.checked)}
                className="mt-1 rounded border-outline accent-[#34E0D4]"
              />
              <span className="text-body-sm text-on-surface-variant">
                Replace the original saved file on this device so trimmed content frees up storage
                space right away.
              </span>
            </label>

            <div className="flex flex-wrap items-center justify-end gap-gutter-sm">
              <button
                type="button"
                onClick={() => setReviewModalOpen(false)}
                className="min-h-[40px] px-gutter-lg rounded bg-secondary-container text-on-secondary-container border border-outline-variant font-label text-label-lg"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={isApplying}
                onClick={handleConfirmApply}
                className="min-h-[40px] px-gutter-lg rounded bg-primary-container text-on-primary-container hover:bg-primary font-label text-label-lg font-semibold disabled:opacity-50"
              >
                {isApplying ? 'Resizing book...' : 'Build & save resized book'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
