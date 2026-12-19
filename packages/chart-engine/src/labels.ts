/**
 * Anchored chart-label selection (v0.20.3, Founder literal requirement).
 *
 * A shown label is painted EXACTLY at its anchor: the same transform
 * that moves candles/lines during pan/zoom moves the label, with a
 * constant offset from its price/tool. There is NO deconfliction
 * displacement, clustering, merging, leader-line nudging, top/bottom
 * clamping, or focus-based reshuffle. Overlap is resolved only by
 * hiding lower-priority labels (deterministic: priority, then input
 * order) and counting them for the "+N labels hidden" chip.
 */
export interface AnchoredLabelRequest {
  id: string;
  x: number;
  y: number;
  width: number;
  height: number;
  align?: "left" | "center" | "right";
  priority?: number;
}
export interface AnchoredLabelBox { left: number; top: number; right: number; bottom: number }
export interface PlacedAnchoredLabel {
  id: string; x: number; y: number; trueX: number; trueY: number;
  moved: 0; box: AnchoredLabelBox;
}
export interface AnchoredLabelSelection {
  placed: PlacedAnchoredLabel[];
  hiddenIds: string[];
  excludedIds: string[];
}
export interface AnchoredLabelOptions {
  pad?: number;
  obstacles?: readonly AnchoredLabelBox[];
  visibleTop?: number;
  visibleBottom?: number;
}
export function anchoredLabelBox(
  r: Pick<AnchoredLabelRequest, "x" | "y" | "width" | "height" | "align">,
): AnchoredLabelBox {
  const left = r.align === "right" ? r.x - r.width
    : r.align === "center" ? r.x - r.width / 2 : r.x;
  return { left: left - 4, top: r.y - r.height - 2, right: left + r.width + 4, bottom: r.y + 4 };
}
function boxesOverlap(a: AnchoredLabelBox, b: AnchoredLabelBox, pad: number): boolean {
  return a.left < b.right + pad && b.left < a.right + pad
    && a.top < b.bottom + pad && b.top < a.bottom + pad;
}
export function selectAnchoredLabels(
  requests: readonly AnchoredLabelRequest[],
  opts: AnchoredLabelOptions = {},
): AnchoredLabelSelection {
  const pad = opts.pad ?? 2;
  const visibleTop = opts.visibleTop ?? Number.NEGATIVE_INFINITY;
  const visibleBottom = opts.visibleBottom ?? Number.POSITIVE_INFINITY;
  const obstacles = opts.obstacles ?? [];
  const excludedIds: string[] = [];
  const invalidIds: string[] = [];
  const candidates: { r: AnchoredLabelRequest; i: number; box: AnchoredLabelBox }[] = [];
  requests.forEach((r, i) => {
    if (!Number.isFinite(r.x) || !Number.isFinite(r.y)
      || !Number.isFinite(r.width) || !Number.isFinite(r.height)
      || r.width <= 0 || r.height <= 0) { invalidIds.push(r.id); return; }
    if (r.y < visibleTop || r.y > visibleBottom) { excludedIds.push(r.id); return; }
    candidates.push({ r, i, box: anchoredLabelBox(r) });
  });
  const byPriority = [...candidates].sort((a, b) =>
    (b.r.priority ?? 0) - (a.r.priority ?? 0) || a.i - b.i);
  const kept: typeof candidates = [];
  const hidden = new Set<string>(invalidIds);
  for (const c of byPriority) {
    if (obstacles.some((o) => boxesOverlap(c.box, o, pad))
      || kept.some((k) => boxesOverlap(c.box, k.box, pad))) hidden.add(c.r.id);
    else kept.push(c);
  }
  const keptIds = new Set(kept.map((c) => c.r.id));
  return {
    placed: candidates.filter((c) => keptIds.has(c.r.id)).map((c) => ({
      id: c.r.id, x: c.r.x, y: c.r.y, trueX: c.r.x, trueY: c.r.y,
      moved: 0 as const, box: c.box,
    })),
    hiddenIds: requests.filter((r) => hidden.has(r.id)).map((r) => r.id),
    excludedIds,
  };
}
export function axisTagRect(plotW: number, axisW: number, inset = 4): { x: number; w: number } {
  return { x: plotW + inset, w: Math.max(24, axisW - inset * 2) };
}
