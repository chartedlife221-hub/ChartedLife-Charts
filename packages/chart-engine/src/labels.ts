/**
 * Pixel-space chart label layout.
 *
 * Labels that sit at near-identical y positions (dense support/resistance,
 * order blocks, user horizontal lines, Fibonacci levels) must never render
 * on top of each other. This spreads them to a minimum vertical gap inside
 * the plot bounds; the caller draws a leader line back to the true price
 * whenever a label moved, so a nudged label never implies a wrong price.
 * When more labels are requested than fit, the lowest priority ones (then
 * farthest from the focus price) are hidden and reported, never stacked.
 * Labels whose true position is outside the visible plot are excluded —
 * they are off-screen, not "hidden", and must not inflate the chip count.
 */
export interface LabelRequest {
  id: string;
  /** True y position in pixels (baseline). */
  y: number;
  /** Higher wins when labels must be hidden. Default 0. */
  priority?: number;
}

export interface PlacedLabel {
  id: string;
  /** Baseline y to draw at. */
  y: number;
  /** Original requested y. */
  trueY: number;
  /** y - trueY; non-zero means the caller should draw a leader line. */
  moved: number;
}

export interface LabelLayoutOptions {
  /** Minimum vertical distance between label baselines, px. */
  minGap: number;
  /** Smallest allowed baseline y (below header pills). */
  top: number;
  /** Largest allowed baseline y (inside the price plot). */
  bottom: number;
  /**
   * Hard cap on drawn labels; the rest are hidden and reported.
   * Omit for an adaptive cap: as many as physically fit the plot height.
   */
  maxLabels?: number;
  /** Y of the current price; within a priority class, nearer labels win. */
  focusY?: number;
  /** Requests with true y outside [visibleTop, visibleBottom] are excluded. */
  visibleTop?: number;
  visibleBottom?: number;
}

export interface LabelLayout {
  /** Placed labels, sorted by y (input order kept for equal y). */
  placed: PlacedLabel[];
  /** Ids withheld although on-plot, in input order. This is the chip count. */
  hiddenIds: string[];
  /** Ids outside the visible plot: off-screen, never counted as hidden. */
  excludedIds: string[];
}

/** How many labels fit between top and bottom at minGap spacing. */
export function labelCapacity(top: number, bottom: number, minGap: number): number {
  if (!(minGap > 0) || bottom < top) return 0;
  return Math.floor((bottom - top) / minGap) + 1;
}

export function layoutChartLabels(
  requests: readonly LabelRequest[],
  opts: LabelLayoutOptions,
): LabelLayout {
  const visibleTop = opts.visibleTop ?? Number.NEGATIVE_INFINITY;
  const visibleBottom = opts.visibleBottom ?? Number.POSITIVE_INFINITY;
  const excludedIds = requests
    .filter((r) => Number.isFinite(r.y) && (r.y < visibleTop || r.y > visibleBottom))
    .map((r) => r.id);
  const excluded = new Set(excludedIds);
  const indexed = requests
    .map((r, i) => ({ ...r, i, priority: r.priority ?? 0 }))
    .filter((r) => Number.isFinite(r.y) && !excluded.has(r.id));
  const invalidIds = requests.filter((r) => !Number.isFinite(r.y)).map((r) => r.id);

  // Adaptive cap: plot height decides, unless the caller sets a lower cap.
  // Drop lowest priority first; within a class, farthest from focus price.
  const focusY = opts.focusY;
  const byPriority = [...indexed].sort((a, b) =>
    b.priority - a.priority ||
    (focusY === undefined ? 0 : Math.abs(a.y - focusY) - Math.abs(b.y - focusY)) ||
    a.i - b.i,
  );
  const maxFit = Math.max(
    0,
    Math.min(opts.maxLabels ?? Number.POSITIVE_INFINITY, labelCapacity(opts.top, opts.bottom, opts.minGap)),
  );
  const kept = byPriority.slice(0, maxFit);
  const keptIds = new Set(kept.map((r) => r.id));
  const hiddenIds = [
    ...indexed.filter((r) => !keptIds.has(r.id)).map((r) => r.id),
    ...invalidIds,
  ];
  if (kept.length === 0) return { placed: [], hiddenIds, excludedIds };

  const sorted = [...kept].sort((a, b) => a.y - b.y || a.i - b.i);
  const ys = sorted.map((r) => Math.min(opts.bottom, Math.max(opts.top, r.y)));
  // Forward pass: enforce the gap downward.
  for (let k = 1; k < ys.length; k++) {
    ys[k] = Math.max(ys[k]!, ys[k - 1]! + opts.minGap);
  }
  // Backward pass: pull the block back inside the bottom bound. The fit
  // check above guarantees this cannot push the first label above top.
  if (ys[ys.length - 1]! > opts.bottom) {
    ys[ys.length - 1] = opts.bottom;
    for (let k = ys.length - 2; k >= 0; k--) {
      ys[k] = Math.min(ys[k]!, ys[k + 1]! - opts.minGap);
    }
  }

  return {
    placed: sorted.map((r, k) => ({
      id: r.id,
      y: ys[k]!,
      trueY: r.y,
      moved: ys[k]! - r.y,
    })),
    hiddenIds,
    excludedIds,
  };
}

export interface ClusterableLabel extends LabelRequest {
  /** Labels sharing a key may merge when within tolerance (e.g. "R", "S"). */
  clusterKey?: string;
  /** How many source marks this label already represents. Default 1. */
  clusterCount?: number;
  /** Source value (price) for truthful cluster range reporting. */
  value?: number;
}

export type ClusteredLabel<T extends ClusterableLabel> = T & {
  clusterCount: number;
  /** Number of queued labels merged into this one (1 = unmerged). */
  mergedLabels: number;
  clusterValueMin?: number;
  clusterValueMax?: number;
};

/**
 * Merge same-key labels whose true y positions lie within tolerancePx into
 * one representative (the one nearest focusY, else first), summing their
 * represented counts and value range. Merged labels are represented by the
 * cluster label — they are not hidden and must not be counted as such.
 * Labels without a clusterKey pass through untouched, order preserved by
 * representative position.
 */
export function clusterNearLabels<T extends ClusterableLabel>(
  labels: readonly T[],
  tolerancePx: number,
  focusY?: number,
): ClusteredLabel<T>[] {
  const out: ClusteredLabel<T>[] = [];
  const clusters = new Map<string, ClusteredLabel<T>[]>();
  for (const l of labels) {
    const count = l.clusterCount ?? 1;
    if (!l.clusterKey || !Number.isFinite(l.y)) {
      out.push({ ...l, clusterCount: count, mergedLabels: 1 });
      continue;
    }
    const siblings = clusters.get(l.clusterKey) ?? [];
    const hit = siblings.find((c) => Math.abs(c.y - l.y) <= tolerancePx);
    if (!hit) {
      const fresh: ClusteredLabel<T> = {
        ...l,
        clusterCount: count,
        mergedLabels: 1,
        ...(l.value === undefined ? {} : { clusterValueMin: l.value, clusterValueMax: l.value }),
      };
      siblings.push(fresh);
      clusters.set(l.clusterKey, siblings);
      out.push(fresh);
      continue;
    }
    hit.clusterCount += count;
    hit.mergedLabels += 1;
    if (l.value !== undefined) {
      hit.clusterValueMin = Math.min(hit.clusterValueMin ?? l.value, l.value);
      hit.clusterValueMax = Math.max(hit.clusterValueMax ?? l.value, l.value);
    }
    // Representative = member nearest the focus price, so the surviving
    // label sits at the most relevant level of the cluster.
    if (focusY !== undefined && Math.abs(l.y - focusY) < Math.abs(hit.y - focusY)) {
      const { clusterCount, mergedLabels, clusterValueMin, clusterValueMax } = hit;
      Object.assign(hit, l, { clusterCount, mergedLabels, clusterValueMin, clusterValueMax });
    }
  }
  return out;
}


/** Axis tag rect with a safe inset: never flush with the canvas edge. */
export function axisTagRect(plotW: number, axisW: number, inset = 4): { x: number; w: number } {
  return { x: plotW + inset, w: Math.max(24, axisW - inset * 2) };
}
