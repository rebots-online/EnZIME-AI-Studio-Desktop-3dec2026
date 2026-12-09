/**
 * DynDon Storage-Keyed Allocation Solver
 *
 * Keying offline ZIM depth directly to available device storage with two modes:
 * 1. Uniform Distribution — scales every included topic to the same depth %
 *    so the full collection fits inside the usable storage budget.
 * 2. Weighted by Topic — water-filling priority solver that preserves Essential
 *    (100%) and High-priority topics first, then allocates remaining storage
 *    proportionally across Normal and Light topics with zero wasted headroom.
 */

export type DynDonDistributionMode = 'uniform' | 'weighted';

export type TopicPriorityWeight = 0 | 1 | 2 | 3 | 4;

export const PRIORITY_LABELS: Record<TopicPriorityWeight, string> = {
  0: 'Off',
  1: 'Light',
  2: 'Normal',
  3: 'High',
  4: 'Essential',
};

export interface SolverTopicInput {
  key: string;
  domain: string;
  topic: string;
  byteLength: number;
  articleCount: number;
  weight: TopicPriorityWeight;
}

export type DepthTierLabel = 'Full' | 'Standard' | 'Core Summaries' | 'Quick-Ref' | 'Excluded';

export interface SolvedTopicAllocation {
  key: string;
  domain: string;
  topic: string;
  weight: TopicPriorityWeight;
  sourceBytes: number;
  allocatedBytes: number;
  retentionPct: number; // 0..100
  depthTier: DepthTierLabel;
  articleCount: number;
  estimatedRetainedArticles: number;
}

export interface DynDonSolveResult {
  mode: DynDonDistributionMode;
  targetBytes: number;
  sourceTotalBytes: number;
  estimatedOutputBytes: number;
  estimatedRecoveredBytes: number;
  overallRetentionPct: number;
  fitsWithoutTrimming: boolean;
  allocations: SolvedTopicAllocation[];
  topicRetentionMap: Record<string, number>;
}

/**
 * Maps a numeric retention percentage (0..100) to a human-readable depth tier.
 */
export function getDepthTierLabel(retentionPct: number): DepthTierLabel {
  if (retentionPct <= 0) return 'Excluded';
  if (retentionPct >= 90) return 'Full';
  if (retentionPct >= 60) return 'Standard';
  if (retentionPct >= 30) return 'Core Summaries';
  return 'Quick-Ref';
}

/**
 * Default prepper-informed priority weight for a domain/topic when the user
 * chooses "Prioritize Medicine & Water" or switches to Weighted mode.
 */
export function getPrepperRecommendedWeight(domain: string, topic: string): TopicPriorityWeight {
  const hay = `${domain} ${topic}`.toLowerCase();
  if (/(medic|wound|trauma|hydrat|water|sanitat|filtrat|first aid|poison|obstet)/.test(hay)) {
    return 4; // Essential
  }
  if (/(power|solar|battery|food|shelter|radio|disaster|survival|emerg|fire|agri)/.test(hay)) {
    return 3; // High
  }
  if (/(aviat|navigat|weather|mechanic|tool|repair|engineer|science|chem)/.test(hay)) {
    return 2; // Normal
  }
  return 1; // Light
}

/**
 * Solves exact per-topic byte allocations and depth percentages to fit within
 * `targetBytes` under either Uniform Distribution or Weighted-by-Topic Priority.
 */
export function solveDynDonAllocation(params: {
  topics: SolverTopicInput[];
  targetBytes: number;
  mode: DynDonDistributionMode;
  /** Fixed archive header/index overhead ratio (typically ~10-14% for small ZIMs, negligible for huge ZIMs) */
  overheadBytes?: number;
}): DynDonSolveResult {
  const { topics, mode } = params;
  const sourceTotalBytes = topics.reduce((sum, t) => sum + Math.max(1, t.byteLength), 0);
  const overhead = Math.max(0, Math.min(params.overheadBytes ?? 0, Math.round(sourceTotalBytes * 0.12)));
  const safeTarget = Math.max(1, Math.round(params.targetBytes));

  if (topics.length === 0 || sourceTotalBytes <= 0) {
    return {
      mode,
      targetBytes: safeTarget,
      sourceTotalBytes: 0,
      estimatedOutputBytes: 0,
      estimatedRecoveredBytes: 0,
      overallRetentionPct: 100,
      fitsWithoutTrimming: true,
      allocations: [],
      topicRetentionMap: {},
    };
  }

  // Available content byte budget after fixed container header overhead
  const contentBudget = Math.max(0, safeTarget - overhead);

  // Active topics (weight > 0 in weighted mode, or all topics with weight > 0 in uniform mode)
  const activeTopics = topics.filter((t) => (mode === 'uniform' ? t.weight > 0 : t.weight > 0));
  const activeSourceBytes = activeTopics.reduce((sum, t) => sum + Math.max(1, t.byteLength), 0);

  const allocMap = new Map<string, number>();
  for (const t of topics) allocMap.set(t.key, 0);

  if (activeTopics.length > 0 && contentBudget > 0) {
    if (contentBudget >= activeSourceBytes) {
      // Everything active fits at 100%
      for (const t of activeTopics) {
        allocMap.set(t.key, t.byteLength);
      }
    } else if (mode === 'uniform') {
      // Uniform Distribution: every active topic receives the exact same proportional depth ratio
      const ratio = Math.max(0.05, Math.min(1, contentBudget / activeSourceBytes));
      for (const t of activeTopics) {
        allocMap.set(t.key, Math.min(t.byteLength, Math.max(1, Math.round(t.byteLength * ratio))));
      }
    } else {
      // Weighted by Topic Priority:
      // 1. Essential (weight 4) gets priority protection up to 100% first.
      // 2. Remaining budget is water-filled across remaining active topics weighted by (weight^1.75 * byteLength),
      //    capping any topic at 100% and redistributing overflow so zero budget is wasted.
      let remaining = contentBudget;

      const essentials = activeTopics.filter((t) => t.weight === 4);
      const nonEssentials = activeTopics.filter((t) => t.weight > 0 && t.weight < 4);
      const essentialTotal = essentials.reduce((s, t) => s + t.byteLength, 0);

      if (essentials.length > 0) {
        if (remaining >= essentialTotal) {
          for (const t of essentials) {
            allocMap.set(t.key, t.byteLength);
          }
          remaining -= essentialTotal;
        } else {
          // Even Essentials exceed budget -> scale Essentials uniformly so they fit
          const essRatio = remaining / Math.max(1, essentialTotal);
          for (const t of essentials) {
            allocMap.set(t.key, Math.max(1, Math.round(t.byteLength * essRatio)));
          }
          remaining = 0;
        }
      }

      // Water-fill remaining budget across High (3), Normal (2), and Light (1) topics
      if (remaining > 0 && nonEssentials.length > 0) {
        // Priority multipliers: High gets ~6x share of Light, Normal gets ~2.6x share of Light
        const weightFactor = (w: TopicPriorityWeight) =>
          w === 3 ? 6.0 : w === 2 ? 2.6 : w === 1 ? 1.0 : 0;

        let uncapped = [...nonEssentials];
        let guard = 0;

        while (remaining > 1 && uncapped.length > 0 && guard < 12) {
          guard += 1;
          const totalWeightedNeed = uncapped.reduce(
            (sum, t) => sum + t.byteLength * weightFactor(t.weight),
            0
          );
          if (totalWeightedNeed <= 0) break;

          let spilled = 0;
          const nextUncapped: SolverTopicInput[] = [];

          for (const t of uncapped) {
            const already = allocMap.get(t.key) ?? 0;
            const maxAdd = Math.max(0, t.byteLength - already);
            const share = remaining * ((t.byteLength * weightFactor(t.weight)) / totalWeightedNeed);

            if (share >= maxAdd) {
              allocMap.set(t.key, t.byteLength);
              spilled += share - maxAdd;
            } else {
              allocMap.set(t.key, already + share);
              nextUncapped.push(t);
            }
          }

          if (spilled < 1) {
            remaining = 0;
          } else {
            remaining = spilled;
            uncapped = nextUncapped;
          }
        }

        // Round final integer bytes
        for (const t of nonEssentials) {
          const val = Math.min(t.byteLength, Math.round(allocMap.get(t.key) ?? 0));
          allocMap.set(t.key, val);
        }
      }
    }
  }

  const allocations: SolvedTopicAllocation[] = topics.map((t) => {
    const rawAlloc = Math.min(t.byteLength, Math.max(0, Math.round(allocMap.get(t.key) ?? 0)));
    const retentionPct =
      t.weight === 0 || rawAlloc <= 0
        ? 0
        : Math.max(1, Math.min(100, Math.round((rawAlloc / Math.max(1, t.byteLength)) * 100)));
    const estimatedRetainedArticles =
      retentionPct <= 0
        ? 0
        : Math.max(1, Math.round((retentionPct / 100) * Math.max(1, t.articleCount)));

    return {
      key: t.key,
      domain: t.domain,
      topic: t.topic,
      weight: t.weight,
      sourceBytes: t.byteLength,
      allocatedBytes: rawAlloc,
      retentionPct,
      depthTier: getDepthTierLabel(retentionPct),
      articleCount: t.articleCount,
      estimatedRetainedArticles,
    };
  });

  const allocatedContentBytes = allocations.reduce((s, a) => s + a.allocatedBytes, 0);
  const estimatedOutputBytes =
    allocatedContentBytes > 0 ? Math.min(sourceTotalBytes, allocatedContentBytes + overhead) : 0;
  const estimatedRecoveredBytes = Math.max(0, sourceTotalBytes - estimatedOutputBytes);
  const overallRetentionPct =
    sourceTotalBytes > 0
      ? Math.max(0, Math.min(100, Math.round((allocatedContentBytes / sourceTotalBytes) * 100)))
      : 0;

  const topicRetentionMap: Record<string, number> = {};
  for (const a of allocations) {
    topicRetentionMap[a.key] = a.retentionPct;
  }

  return {
    mode,
    targetBytes: safeTarget,
    sourceTotalBytes,
    estimatedOutputBytes,
    estimatedRecoveredBytes,
    overallRetentionPct,
    fitsWithoutTrimming: contentBudget >= activeSourceBytes,
    allocations,
    topicRetentionMap,
  };
}
