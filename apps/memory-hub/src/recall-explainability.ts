import type {
  MemoryRecallDetail,
  MemoryRecallFactor,
  MemorySearchItem
} from "@openclaw-mission-control/shared";

export type RecallExplainabilityLineage = {
  itemType: MemorySearchItem["itemType"];
  itemId: string;
  sourceKind?: string | null;
  canonicalTarget?: string | null;
  canonicalId?: string | null;
  originalEventType?: string | null;
  originalSource?: string | null;
  ingestionEventKey?: string | null;
  promotionKey?: string | null;
  promotionDecision?: string | null;
  promotionReviewSource?: string | null;
  sourceRef?: string | null;
  taskRef?: string | null;
  artifactRefs?: string[] | null;
  refPolicy?: string | null;
  stableKey?: string | null;
};

type EnrichRecallDetailOptions = {
  providerLabel: string;
  lineages?: RecallExplainabilityLineage[];
};

type CoverageStats = {
  total: number;
  withCanonical: number;
  withPromotion: number;
  withIngestion: number;
};

function buildLineageKey(itemType: MemorySearchItem["itemType"], itemId: string) {
  return `${itemType}:${itemId}`;
}

function normalizeText(value?: string | null) {
  return value && value.trim().length > 0 ? value.trim() : null;
}

function compactRef(value?: string | null) {
  const normalized = normalizeText(value);

  if (!normalized) {
    return null;
  }

  const parts = normalized
    .replace(/^file:\/\//, "")
    .split(/[\\/]/)
    .filter(Boolean);

  if (parts.length === 0) {
    return normalized;
  }

  return parts.slice(-2).join("/");
}

function dedupeStrings(values: Array<string | null | undefined>) {
  const seen = new Set<string>();
  const result: string[] = [];

  for (const value of values) {
    const normalized = normalizeText(value);

    if (!normalized || seen.has(normalized)) {
      continue;
    }

    seen.add(normalized);
    result.push(normalized);
  }

  return result;
}

function buildSourceLabel(
  baseLabel: string,
  lineage?: RecallExplainabilityLineage
) {
  if (!lineage) {
    return baseLabel;
  }

  const bits = dedupeStrings([
    baseLabel,
    lineage.canonicalTarget ? `canonical ${lineage.canonicalTarget}` : null,
    lineage.promotionDecision ? `promotion ${lineage.promotionDecision}` : null,
    lineage.promotionReviewSource ? `via ${lineage.promotionReviewSource}` : null
  ]);

  return bits.join(" | ");
}

function buildExplainabilitySuffix(lineage?: RecallExplainabilityLineage) {
  if (!lineage) {
    return null;
  }

  const eventFragment = lineage.originalEventType
    ? `event=${lineage.originalEventType}/${lineage.originalSource ?? "unknown"}`
    : lineage.originalSource && lineage.originalSource !== "seed-data"
      ? `source=${lineage.originalSource}`
      : null;
  const canonicalFragment =
    lineage.canonicalTarget && lineage.canonicalId
      ? `canonical=${lineage.canonicalTarget}:${lineage.canonicalId}`
      : null;
  const reviewFragment = lineage.promotionDecision
    ? `promotion=${lineage.promotionDecision}${lineage.promotionReviewSource ? ` via ${lineage.promotionReviewSource}` : ""}`
    : lineage.promotionReviewSource
      ? `review=${lineage.promotionReviewSource}`
      : null;
  const taskFragment = lineage.taskRef ? `task=${compactRef(lineage.taskRef)}` : null;
  const sourceFragment =
    lineage.sourceRef && lineage.sourceRef !== lineage.taskRef
      ? `sourceRef=${compactRef(lineage.sourceRef)}`
      : null;
  const artifactFragment =
    lineage.artifactRefs && lineage.artifactRefs.length > 0
      ? lineage.artifactRefs.length === 1
        ? `artifact=${compactRef(lineage.artifactRefs[0] ?? null)}`
        : `artifacts=${lineage.artifactRefs.length}`
      : null;

  const bits = dedupeStrings([
    eventFragment,
    canonicalFragment,
    reviewFragment,
    lineage.ingestionEventKey ? `ingestion=${lineage.ingestionEventKey}` : null,
    taskFragment,
    sourceFragment,
    artifactFragment,
    lineage.refPolicy ? `refPolicy=${lineage.refPolicy}` : null
  ]);

  return bits.length > 0 ? `Explainability: ${bits.join("; ")}.` : null;
}

function enrichSearchItem(
  item: MemorySearchItem,
  lineage?: RecallExplainabilityLineage
): MemorySearchItem {
  const suffix = buildExplainabilitySuffix(lineage);

  return {
    ...item,
    sourceLabel: buildSourceLabel(item.sourceLabel, lineage),
    summary: suffix ? `${item.summary} ${suffix}` : item.summary
  };
}

function buildCoverageStats(
  items: MemorySearchItem[],
  lineageMap: Map<string, RecallExplainabilityLineage>
): CoverageStats {
  return items.reduce<CoverageStats>(
    (stats, item) => {
      const lineage = lineageMap.get(buildLineageKey(item.itemType, item.itemId));

      return {
        total: stats.total + 1,
        withCanonical: stats.withCanonical + (lineage?.canonicalTarget ? 1 : 0),
        withPromotion: stats.withPromotion + (lineage?.promotionDecision ? 1 : 0),
        withIngestion: stats.withIngestion + (lineage?.ingestionEventKey ? 1 : 0)
      };
    },
    {
      total: 0,
      withCanonical: 0,
      withPromotion: 0,
      withIngestion: 0
    }
  );
}

function upsertExplainabilityFactor(
  factors: MemoryRecallFactor[],
  stats: CoverageStats,
  providerLabel: string
) {
  const factor: MemoryRecallFactor = {
    label: "Explainability trace",
    weight: 0.18,
    reason:
      stats.total === 0
        ? `${providerLabel} 当前 recall 没有可解释的 selected items。`
        : stats.withCanonical > 0 || stats.withPromotion > 0 || stats.withIngestion > 0
          ? `${stats.withCanonical}/${stats.total} 个命中项已连到 canonical 记忆，${stats.withPromotion} 个带 promotion 治理线索，${stats.withIngestion} 个保留 ingestion trace。`
          : `${providerLabel} 当前 recall 主要依赖 store-level source label，尚未附带更多 canonical / promotion / ingestion 线索。`
  };

  const filtered = factors.filter((item) => item.label !== factor.label);
  return [...filtered, factor];
}

export function enrichRecallDetail(
  detail: MemoryRecallDetail,
  options: EnrichRecallDetailOptions
): MemoryRecallDetail {
  const lineageMap = new Map<string, RecallExplainabilityLineage>(
    (options.lineages ?? []).map((lineage) => [buildLineageKey(lineage.itemType, lineage.itemId), lineage])
  );

  const selectedItems = detail.selectedItems.map((item) =>
    enrichSearchItem(item, lineageMap.get(buildLineageKey(item.itemType, item.itemId)))
  );
  const suppressedItems = detail.suppressedItems.map((item) =>
    enrichSearchItem(item, lineageMap.get(buildLineageKey(item.itemType, item.itemId)))
  );

  const stats = buildCoverageStats(selectedItems, lineageMap);
  const rankingFactors = upsertExplainabilityFactor(
    detail.rankingFactors,
    stats,
    options.providerLabel
  );

  const includedSections = dedupeStrings([
    ...detail.finalContextPack.includedSections,
    "recall_explainability"
  ]);
  const omittedNotes = dedupeStrings([
    ...detail.finalContextPack.omittedNotes,
    stats.total === 0
      ? `${options.providerLabel} 当前 recall 没有 selected items 可供 explainability 展开。`
      : stats.withCanonical > 0 || stats.withPromotion > 0 || stats.withIngestion > 0
        ? `Explainability coverage: ${stats.withCanonical}/${stats.total} canonical, ${stats.withPromotion}/${stats.total} promotion, ${stats.withIngestion}/${stats.total} ingestion traces.`
        : `${options.providerLabel} 当前 recall 只提供 store-level 命中说明，缺少更深的 canonical / promotion / ingestion trace。`
  ]);

  const guidance = detail.finalContextPack.guidance.includes("explainability")
    ? detail.finalContextPack.guidance
    : `${detail.finalContextPack.guidance} 优先解释带 canonical / promotion / ingestion 线索的命中项。`;

  return {
    ...detail,
    rankingFactors,
    selectedItems,
    suppressedItems,
    finalContextPack: {
      ...detail.finalContextPack,
      includedSections,
      omittedNotes,
      guidance
    }
  };
}
