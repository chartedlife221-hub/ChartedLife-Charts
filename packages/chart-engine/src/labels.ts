/**
 * Pixel-space chart label layout.
 *
 * Labels that sit at near-identical y positions (dense support/resistance,
 * order blocks, user horizontal lines, Fibonacci levels) must never render
 * on top of each other. This spreads them to a minimum vertical gap inside
 * the plot bounds; the caller draws a leader line back to the true price
 * whenever a label moved, so a nudged label never implies a wrong price.
 * When more labels are requested than fit (cap or plot height), the lowest
 * priority ones are hidden and reported, never stacked.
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
  /** Hard cap on drawn labels; the rest are hidden and reported. */
  maxLabels: number;
}

export interface LabelLayout {
  /** Placed labels, sorted by y (input order kept for equal y). */
  placed: PlacedLabel[];
  /** Ids not drawn, in input order. */
  hiddenIds: string[];
}

export function layoutChartLabels(
  requests: readonly LabelRequest[],
  opts: LabelLayoutOptions,
): LabelLayout {
  const indexed = requests
    .map((r, i) => ({ ...r, i, priority: r.priority ?? 0 }))
    .filter((r) => Number.isFinite(r.y));
  const invalidIds = requests.filter((r) => !Number.isFinite(r.y)).map((r) => r.id);

  // Cap first, then drop lowest priority until the rest can physically fit
  // between top and bottom at minGap spacing.
  const byPriority = [...indexed].sort((a, b) => b.priority - a.priority || a.i - b.i);
  const maxFit = Math.max(
    0,
    Math.min(opts.maxLabels, Math.floor((opts.bottom - opts.top) / opts.minGap) + 1),
  );
  const kept = byPriority.slice(0, maxFit);
  const keptIds = new Set(kept.map((r) => r.id));
  const hiddenIds = [
    ...indexed.filter((r) => !keptIds.has(r.id)).map((r) => r.id),
    ...invalidIds,
  ];
  if (kept.length === 0) return { placed: [], hiddenIds };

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
  };
}
