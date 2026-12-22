import { DEFAULT_FIB_SETTINGS, INTERVAL_MS, type Anchor, type Candle, type Drawing, type DrawingKind, type FibSettings, type HlineExtent, type Interval, type LabelPos } from "./types.js";

/**
 * Fractional candle index for a timestamp. Anchoring drawings to time
 * (not pixels) keeps them correct across pan, zoom and reload.
 */
export function timeToIndex(candles: readonly Candle[], interval: Interval, time: number): number {
  const first = candles[0];
  if (!first) return 0;
  return (time - first.time) / INTERVAL_MS[interval];
}

export function indexToTime(candles: readonly Candle[], interval: Interval, index: number): number {
  const first = candles[0];
  if (!first) return 0;
  return first.time + index * INTERVAL_MS[interval];
}

export interface PriceScale {
  min: number;
  max: number;
  top: number;
  height: number;
}

export function priceToY(scale: PriceScale, price: number): number {
  const range = scale.max - scale.min || 1;
  return scale.top + ((scale.max - price) / range) * scale.height;
}

export function yToPrice(scale: PriceScale, y: number): number {
  const range = scale.max - scale.min || 1;
  return scale.max - ((y - scale.top) / scale.height) * range;
}

export const FIB_LEVELS = [0, 0.236, 0.382, 0.5, 0.618, 0.786, 1] as const;

export function fibPrices(a: Anchor, b: Anchor): { level: number; price: number }[] {
  return FIB_LEVELS.map((level) => ({ level, price: a.price + (b.price - a.price) * level }));
}

/** Visible Fib levels with their own colours, priced from swing a->b. */
export function fibLevelLines(a: Anchor, b: Anchor, fib?: FibSettings):
  { level: number; price: number; color: string }[] {
  const settings = fib ?? DEFAULT_FIB_SETTINGS;
  return settings.levels.filter((l) => l.visible)
    .map((l) => ({ level: l.level, color: l.color, price: a.price + (b.price - a.price) * l.level }));
}

/** Two-point tools need a real second point; one-point tools place on tap. */
export const TWO_POINT_KINDS: ReadonlySet<DrawingKind> = new Set([
  "trendline", "rectangle", "fib", "ellipse", "triangle", "arrow", "channel",
  "longposition", "shortposition", "ray", "extended", "fibext", "measure", "arc",
  "pitchfork", "fibchannel",
]);

/** Kinds whose shape needs the third anchor `c` (placed after a->b,
 *  or derived by a default when absent). Rendering/picking must use
 *  c for these; clone/move/marquee already carry c generically. */
export const THREE_POINT_KINDS: ReadonlySet<DrawingKind> = new Set([
  "channel", "longposition", "shortposition", "fibext", "arc",
  "pitchfork", "fibchannel",
]);
export const isThreePointKind = (kind: DrawingKind): boolean =>
  THREE_POINT_KINDS.has(kind);

export const isPositionKind = (kind: DrawingKind): boolean =>
  kind === "longposition" || kind === "shortposition";

/** Default stop for a freshly drawn position: half the entry->target
 *  distance on the losing side, so a new position starts at R:R 2.0
 *  and the user drags the stop handle to their real level. */
export function defaultPositionStop(kind: DrawingKind, entry: number, target: number): number {
  const dist = Math.abs(target - entry) / 2 || Math.abs(entry) * 0.005 || 1;
  return kind === "shortposition" ? entry + dist : entry - dist;
}

export interface PositionMath {
  /** Signed reward distance in price points (target side). */
  reward: number;
  /** Signed risk distance in price points (stop side). */
  risk: number;
  /** Reward / risk; null when risk is zero (stop == entry). */
  rr: number | null;
  /** Target move from entry, signed % in the position's favour. */
  targetPct: number;
  /** Stop move from entry, signed % against the position. */
  stopPct: number;
  /** True when target/stop sit on the correct sides for the kind. */
  valid: boolean;
}

/** Long/short position math. Pure price arithmetic — no order, no
 *  profitability claim; R:R is geometry, not a forecast. */
export function positionMath(
  kind: DrawingKind, entry: number, target: number, stop: number,
): PositionMath {
  const dir = kind === "shortposition" ? -1 : 1;
  const reward = (target - entry) * dir;
  const risk = (entry - stop) * dir;
  const pct = (v: number) => (entry !== 0 ? (v / Math.abs(entry)) * 100 : 0);
  return {
    reward, risk,
    rr: risk > 0 ? reward / risk : null,
    targetPct: pct(reward),
    stopPct: pct(-risk),
    valid: reward > 0 && risk > 0,
  };
}
/** Minimum time span for a position box, in bars (v0.23.1). Entry and
 *  target at the same x made an invisible zero-width box whose labels
 *  clipped and could not be tapped to reselect (desktop audit). */
export const MIN_POSITION_BARS = 10;

/** Extend a position's target anchor in time so the box spans at
 *  least MIN_POSITION_BARS bars. Direction follows the drawn span
 *  (target left of entry extends left); a zero span extends right.
 *  Price is never touched — R:R geometry stays exactly as drawn. */
export function ensurePositionSpan(a: Anchor, b: Anchor, intervalMs: number): Anchor {
  const minSpan = MIN_POSITION_BARS * Math.max(1, intervalMs);
  const span = b.time - a.time;
  if (Math.abs(span) >= minSpan) return b;
  return { ...b, time: a.time + (span < 0 ? -minSpan : minSpan) };
}

/** Anchor side for the position R:R summary label (v0.23.2). The
 *  summary is the demo label; at minimum box width on phone its long
 *  text ran past the plot's right edge from a mid-chart entry and
 *  the label selector excluded it entirely. Choose the side of the
 *  entry anchor the text fits on — alignment around the anchor,
 *  zero displacement — preferring right-of-entry, flipping to
 *  left-of-entry only when right would cross the axis and left
 *  clears the rail. Genuinely off-plot anchors still hide. */
export function positionSummaryAnchor(
  entryX: number, textWidth: number, plotW: number, visibleLeft = 54,
): { x: number; align: "left" | "right" } {
  const gap = 14; // clear of the selection handle at the anchor
  if (entryX + gap + textWidth + 4 <= plotW) return { x: entryX + gap, align: "left" };
  if (entryX - gap - textWidth - 4 >= visibleLeft) return { x: entryX - gap, align: "right" };
  return { x: entryX + gap, align: "left" };
}

/** Fit-aware R:R summary layout (v0.23.3). Live phone audit v0.23.2
 *  still failed mid-chart: the real phone CSS plot is ~296px
 *  (360px screen − 64px axis), not the 460px the v0.23.2 test
 *  assumed, so the ~185px full summary fits NEITHER side of a
 *  mid-chart entry and the fallback was excluded. Choose the
 *  longest text variant that fits an alignment around the entry
 *  anchor (right-of, left-of, or centred on it — zero displacement),
 *  so the R:R label is always visible while the anchor is on-plot.
 *  Only if even the shortest variant fits no alignment (plot
 *  narrower than the text) centre it clamped inside the visible
 *  plot — visible beats excluded. */
export function positionSummaryLayout(
  entryX: number,
  variantWidths: readonly number[],
  plotW: number,
  visibleLeft = 54,
): { variant: number; x: number; align: "left" | "center" | "right" } {
  const gap = 14;
  for (let v = 0; v < variantWidths.length; v++) {
    const w = variantWidths[v]!;
    if (entryX + gap + w + 4 <= plotW) return { variant: v, x: entryX + gap, align: "left" };
    if (entryX - gap - w - 4 >= visibleLeft) return { variant: v, x: entryX - gap, align: "right" };
    if (entryX - w / 2 - 4 >= visibleLeft && entryX + w / 2 + 4 <= plotW) {
      return { variant: v, x: entryX, align: "center" };
    }
  }
  const last = variantWidths.length - 1;
  const w = variantWidths[last] ?? 0;
  const lo = visibleLeft + w / 2 + 4;
  const hi = Math.max(lo, plotW - w / 2 - 4);
  return { variant: last, x: Math.min(hi, Math.max(lo, entryX)), align: "center" };
}

export const MIN_DRAG_PX = 12;
/**
 * Placement decision on release. A tap (no real drag) on a two-point
 * tool must NOT place a degenerate zero-size drawing (the old bug:
 * only hline visibly worked) — it arms the start point and waits for
 * the end tap. Drag-release and tap-tap both place.
 */
export function placementOnRelease(kind: DrawingKind, dragPx: number): "place" | "await-end" {
  if (!TWO_POINT_KINDS.has(kind)) return "place";
  return dragPx >= MIN_DRAG_PX ? "place" : "await-end";
}
/** Degenerate stored two-point drawing (a == b): invisible junk, drop it. */
export function isDegenerateDrawing(d: Pick<Drawing, "kind" | "a" | "b">): boolean {
  return TWO_POINT_KINDS.has(d.kind) && d.a.time === d.b.time && d.a.price === d.b.price;
}
export function pointInTriangle(px: number, py: number, v: readonly Point[]): boolean {
  const [a, b, c] = v as [Point, Point, Point];
  const sign = (p: Point, q: Point, r: Point) => (p.x - r.x) * (q.y - r.y) - (q.x - r.x) * (p.y - r.y);
  const p = { x: px, y: py };
  const d1 = sign(p, a, b), d2 = sign(p, b, c), d3 = sign(p, c, a);
  const neg = d1 < 0 || d2 < 0 || d3 < 0;
  const pos = d1 > 0 || d2 > 0 || d3 > 0;
  return !(neg && pos);
}
export function pointInQuad(px: number, py: number, v: readonly Point[]): boolean {
  return pointInTriangle(px, py, [v[0]!, v[1]!, v[2]!]) || pointInTriangle(px, py, [v[0]!, v[2]!, v[3]!]);
}

/** Distance from point to segment, in pixels. Used for drawing selection. */
export function distanceToSegment(
  px: number, py: number, x1: number, y1: number, x2: number, y2: number,
): number {
  const dx = x2 - x1;
  const dy = y2 - y1;
  const len2 = dx * dx + dy * dy;
  const t = len2 === 0 ? 0 : Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / len2));
  const cx = x1 + t * dx;
  const cy = y1 + t * dy;
  return Math.hypot(px - cx, py - cy);
}

/** Milliseconds until the candle that opened at `openTime` closes.
 *  Monthly closes on the next UTC month boundary (28-31d), daily /
 *  weekly on their UTC boundaries — never a fixed 30d month. */
export function candleTimeRemaining(openTime: number, interval: Interval, now: number): number {
  let close: number;
  if (interval === "1M") {
    const d = new Date(openTime);
    close = Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  } else if (interval === "1d") {
    const d = new Date(openTime);
    close = Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate() + 1);
  } else if (interval === "1w") {
    close = openTime + INTERVAL_MS[interval];
  } else {
    close = openTime + INTERVAL_MS[interval];
  }
  return Math.max(0, close - now);
}

/** "04:59" under an hour, "3:04:59" at/above an hour, and a day
 *  unit at/above 24h ("9d 22:30:17" — never "238:30:17" for a
 *  monthly candle). Rounds up so 0 only shows at close. */
/** Countdown for an aggregated custom interval: close = open + width. */
export function candleTimeRemainingMs(openTime: number, widthMs: number, now: number): number {
  return Math.max(0, openTime + widthMs - now);
}
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const d = Math.floor(totalSec / 86_400);
  const h = Math.floor((totalSec % 86_400) / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
  if (d > 0) return `${d}d ${String(h).padStart(2, "0")}:${mm}:${ss}`;
  return h > 0 ? `${h}:${mm}:${ss}` : `${mm}:${ss}`;
}

export interface ChartView {
  /** Candles spanning the plot width (fractional for smooth zoom). */
  visible: number;
  /** Candles hidden past the right edge; negative leaves future space. */
  endOffset: number;
}

export const MIN_VISIBLE = 10;
export const MAX_VISIBLE = 500;

/**
 * Zoom by `factor` (<1 zooms in) keeping the candle under `anchorFraction`
 * (0 = left edge, 1 = right edge of plot) stationary on screen — the
 * TradingView wheel/pinch behaviour.
 */
export function zoomView(
  view: ChartView, factor: number, anchorFraction: number, totalCandles: number,
): ChartView {
  const visible = Math.max(MIN_VISIBLE, Math.min(MAX_VISIBLE, view.visible * factor));
  const frac = Math.max(0, Math.min(1, anchorFraction));
  const end = totalCandles - view.endOffset;
  const start = end - view.visible;
  const anchorIndex = start + frac * view.visible;
  const newStart = anchorIndex - frac * visible;
  const newEnd = newStart + visible;
  // Allow some future space past the latest candle, but not a blank chart.
  const endOffset = Math.max(-visible * 0.25, Math.min(Math.max(0, totalCandles - MIN_VISIBLE), totalCandles - newEnd));
  return { visible, endOffset };
}

/**
 * Free 2D pan, horizontal half: dragging right (dxPx > 0) pulls older
 * candles into view, content follows the finger. Clamped like zoomView:
 * some future space past the latest candle, never a blank chart.
 */
export function panView(
  view: ChartView, dxPx: number, stepPx: number, totalCandles: number,
): ChartView {
  const moved = dxPx / Math.max(1, stepPx);
  const endOffset = Math.max(-view.visible * 0.25,
    Math.min(Math.max(0, totalCandles - MIN_VISIBLE), view.endOffset + moved));
  return { visible: view.visible, endOffset };
}

export interface PriceRange { min: number; max: number }

/**
 * Free 2D pan, vertical half: dragging down (dyPx > 0) moves candles
 * down with the finger, so the visible price window shifts up by the
 * same fraction of its span. Span is preserved (pan, not scale — the
 * price-axis drag scales). Positive markets never pan below zero.
 */
export function panPriceRange(range: PriceRange, dyPx: number, plotHeightPx: number): PriceRange {
  const span = range.max - range.min;
  if (!(span > 0) || plotHeightPx <= 0) return range;
  let shift = (dyPx / plotHeightPx) * span;
  if (range.min > 0) shift = Math.max(shift, -range.min);
  return { min: range.min + shift, max: range.max + shift };
}

/** Inertia velocity (px/ms) after dtMs of exponential decay. */
export function decayVelocity(velocity: number, dtMs: number, tauMs = 180): number {
  return velocity * Math.exp(-Math.max(0, dtMs) / tauMs);
}

export interface Point { x: number; y: number }

/** Ellipse inscribed in the bounding box of two pixel points. */
export function ellipseParams(a: Point, b: Point): { cx: number; cy: number; rx: number; ry: number } {
  return {
    cx: (a.x + b.x) / 2,
    cy: (a.y + b.y) / 2,
    rx: Math.abs(b.x - a.x) / 2,
    ry: Math.abs(b.y - a.y) / 2,
  };
}

/** Triangle in a bounding box: apex top-center, base = bottom corners. */
export function triangleVertices(a: Point, b: Point): [Point, Point, Point] {
  const minX = Math.min(a.x, b.x);
  const maxX = Math.max(a.x, b.x);
  const minY = Math.min(a.y, b.y);
  const maxY = Math.max(a.y, b.y);
  return [
    { x: (minX + maxX) / 2, y: minY },
    { x: minX, y: maxY },
    { x: maxX, y: maxY },
  ];
}

/** Two arrowhead wing points at `b` for a line a->b. */
export function arrowHeadPoints(a: Point, b: Point, size = 12): [Point, Point] {
  const angle = Math.atan2(b.y - a.y, b.x - a.x);
  const spread = Math.PI / 7;
  return [
    { x: b.x - size * Math.cos(angle - spread), y: b.y - size * Math.sin(angle - spread) },
    { x: b.x - size * Math.cos(angle + spread), y: b.y - size * Math.sin(angle + spread) },
  ];
}

/**
 * Parallel channel: main line a->b, offset handle c sits on the parallel
 * line; returns the parallel line's endpoints in anchor coordinates.
 */
export function channelParallel(a: Anchor, b: Anchor, c: Anchor): { a2: Anchor; b2: Anchor } {
  const dt = c.time - a.time;
  const dp = c.price - a.price;
  return {
    a2: { time: a.time + dt, price: a.price + dp },
    b2: { time: b.time + dt, price: b.price + dp },
  };
}

/** "#rrggbb" + alpha -> rgba() string for translucent shape fills. */
export function hexToRgba(hex: string, alpha: number): string {
  const m = /^#([0-9a-f]{6})$/i.exec(hex.trim());
  if (!m) return hex;
  const n = parseInt(m[1]!, 16);
  return `rgba(${(n >> 16) & 255}, ${(n >> 8) & 255}, ${n & 255}, ${alpha})`;
}

/**
 * Normalize user symbol search input to a Binance spot pair:
 * "sol" -> "SOLUSDT", "sol/usdt" -> "SOLUSDT", "BTCUSDT" stays.
 * Returns null for input that cannot be a pair.
 */
export function normalizeSymbolInput(raw: string): string | null {
  const cleaned = raw.toUpperCase().replace(/[^A-Z0-9]/g, "");
  if (!cleaned) return null;
  const quotes = ["USDT", "USDC", "BTC", "ETH", "BNB"];
  for (const q of quotes) {
    if (cleaned.endsWith(q) && cleaned.length > q.length) return cleaned;
  }
  if (/^[A-Z0-9]{2,10}$/.test(cleaned)) return `${cleaned}USDT`;
  return null;
}

/**
 * Extend segment a-b to the right edge (x = right) along its own slope,
 * whichever endpoint was drawn first. Returns the far endpoint at the
 * right edge; the segment itself is drawn a -> returned point, so a
 * right-to-left trendline still visibly extends past its right handle.
 */
export function extendSegmentToRight(a: Point, b: Point, right: number): Point {
  const rightmost = a.x >= b.x ? a : b;
  if (rightmost.x >= right) return rightmost;
  if (a.x === b.x) return { x: right, y: rightmost.y };
  const slope = (b.y - a.y) / (b.x - a.x);
  return { x: right, y: rightmost.y + slope * (right - rightmost.x) };
}

/** Ray (a through b, extended past b to the plot edge in the a->b
 *  direction) and extended line (both edges) pixel segments (v0.28).
 *  Anchors stay data-space; only the rendered segment is clipped. */
export function extendedLineSegmentPx(
  a: Point, b: Point, plotW: number, mode: "ray" | "extended",
): { p1: Point; p2: Point } {
  if (a.x === b.x) {
    return mode === "ray"
      ? { p1: a, p2: { x: a.x, y: b.y >= a.y ? 1e6 : -1e6 } }
      : { p1: { x: a.x, y: -1e6 }, p2: { x: a.x, y: 1e6 } };
  }
  const slope = (b.y - a.y) / (b.x - a.x);
  const atX = (x: number): Point => ({ x, y: a.y + slope * (x - a.x) });
  if (mode === "extended") return { p1: atX(0), p2: atX(plotW) };
  return b.x >= a.x ? { p1: a, p2: atX(plotW) } : { p1: a, p2: atX(0) };
}

export const FIB_EXT_LEVELS = [0, 0.618, 1, 1.272, 1.618, 2, 2.618] as const;
/** Fibonacci extension: swing a->b projected from retracement point c.
 *  Level L price = c.price + (b.price - a.price) * L. */
export function fibExtensionLines(
  a: Anchor, b: Anchor, c: Anchor,
): { level: number; price: number }[] {
  const swing = b.price - a.price;
  return FIB_EXT_LEVELS.map((level) => ({ level, price: c.price + swing * level }));
}

export interface MeasureReadout {
  deltaPrice: number; deltaPct: number; bars: number; days: number;
}
/** Measure tool readout: signed price move, % from a, bar count and
 *  elapsed days between the two anchors. Geometry, not a forecast. */
export function measureReadout(a: Anchor, b: Anchor, intervalMs: number): MeasureReadout {
  const deltaPrice = b.price - a.price;
  const dt = b.time - a.time;
  return {
    deltaPrice,
    deltaPct: a.price !== 0 ? (deltaPrice / Math.abs(a.price)) * 100 : 0,
    bars: intervalMs > 0 ? Math.round(Math.abs(dt) / intervalMs) : 0,
    days: Math.abs(dt) / 86_400_000,
  };
}

/**
 * Offset copy of a user drawing for Clone: +5 candles in time and
 * +0.5% in price (hline price-only, vline time-only). New id supplied
 * by caller; lock/hide are not carried to the clone.
 */
export function cloneDrawing(d: Drawing, id: string, interval: Interval): Drawing {
  const dt = d.kind === "hline" && d.hlineExtent !== "segment" ? 0 : 5 * INTERVAL_MS[interval];
  const dp = d.kind === "vline" ? 0 : Math.abs(d.a.price) * 0.005;
  const shift = (a: Anchor): Anchor => ({ time: a.time + dt, price: a.price + dp });
  const copy: Drawing = { ...d, id, a: shift(d.a), b: shift(d.b) };
  if (d.c) copy.c = shift(d.c);
  delete copy.locked;
  delete copy.hidden;
  delete copy.source;
  return copy;
}

/**
 * Arc drawing: a/b are the endpoints, c is the quadratic Bézier
 * control point. Default control for a freshly drawn (or legacy /
 * hand-edited, c-less) arc: chord midpoint pushed up in price, so
 * the curve bulges visibly above the chord (apex sits halfway
 * between chord midpoint and control). Offset scales with the
 * price span, with a 1%-of-price floor so a horizontal arc still
 * curves; a zero-price chord falls back to 1 price unit.
 */
export function defaultArcControl(a: Anchor, b: Anchor): Anchor {
  const midPrice = (a.price + b.price) / 2;
  const offset = Math.max(Math.abs(b.price - a.price) * 0.5, Math.abs(midPrice) * 0.01) || 1;
  return { time: (a.time + b.time) / 2, price: midPrice + offset };
}

/**
 * Pixel points along the quadratic Bézier A -> B with control C
 * (drawing anchors a, b, c projected to pixels by the caller).
 * Returns `segments + 1` points, endpoints exact. `segments` is
 * floored and clamped to 1..256; non-finite falls back to 32.
 */
export function arcPoints(a: Point, b: Point, c: Point, segments = 32): Point[] {
  const n = Number.isFinite(segments)
    ? Math.max(1, Math.min(256, Math.floor(segments))) : 32;
  const pts: Point[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const u = 1 - t;
    pts.push({
      x: u * u * a.x + 2 * u * t * c.x + t * t * b.x,
      y: u * u * a.y + 2 * u * t * c.y + t * t * b.y,
    });
  }
  return pts;
}

/** Pixel distance from (px, py) to the arc A -> B (control C),
 *  measured to the sampled polyline — for arc picking. */
export function distanceToArc(
  px: number, py: number, a: Point, b: Point, c: Point, segments = 32,
): number {
  const pts = arcPoints(a, b, c, segments);
  let best = Infinity;
  for (let i = 0; i + 1 < pts.length; i++) {
    const p = pts[i]!, q = pts[i + 1]!;
    best = Math.min(best, distanceToSegment(px, py, p.x, p.y, q.x, q.y));
  }
  return best;
}

/* ---- Pitchfork + Fib channel (R2-B, 3-anchor kinds) ------------- */
/** One rendered line of a multi-line drawing, in anchor (market)
 *  coordinates. Finite segment; the renderer may extend p1->p2 to
 *  the plot edge in pixel space (see pitchforkSegmentsPx). */
export interface AnchorSegment { p1: Anchor; p2: Anchor }
export interface PitchforkLine extends AnchorSegment {
  /** median = pivot through b/c midpoint; b/c = parallels through
   *  each swing point. */
  role: "median" | "b" | "c";
}

/**
 * Andrews pitchfork lines. a = pivot, b/c = swing points. The
 * median runs a -> midpoint(b,c) and the same distance beyond;
 * parallels through b and c share that direction vector, so all
 * three lines are exactly parallel in anchor space. Degenerate
 * input (midpoint == a) yields zero-length segments, never NaN.
 */
export function pitchforkLines(a: Anchor, b: Anchor, c: Anchor): PitchforkLine[] {
  const mid = { time: (b.time + c.time) / 2, price: (b.price + c.price) / 2 };
  const dt = (mid.time - a.time) * 2;
  const dp = (mid.price - a.price) * 2;
  const seg = (role: PitchforkLine["role"], from: Anchor): PitchforkLine => ({
    role, p1: { ...from }, p2: { time: from.time + dt, price: from.price + dp },
  });
  return [seg("median", a), seg("b", b), seg("c", c)];
}

/** Default third swing point for a c-less pitchfork: mirrored from
 *  b across the pivot price, one a->b time span after b, so the
 *  fork is visible and the user drags c to the real swing. */
export function defaultPitchforkThird(a: Anchor, b: Anchor): Anchor {
  const span = Math.abs(b.time - a.time);
  return {
    time: b.time + (span || 1),
    price: 2 * a.price - b.price,
  };
}

export const FIB_CHANNEL_LEVELS = FIB_LEVELS;
export interface FibChannelLine extends AnchorSegment {
  level: number;
  /** Present only when fib settings were supplied. */
  color?: string;
}

/**
 * Fibonacci channel lines. a->b is the base (level 0) trend line;
 * c sits on the level-1 parallel, so level f is the base line
 * offset by f * (c - a) — the same offset convention as
 * channelParallel (level 1 == channelParallel(a,b,c) endpoints).
 * With fib settings, only visible levels are returned, coloured
 * per level; without, the standard FIB_LEVELS set.
 */
export function fibChannelLines(
  a: Anchor, b: Anchor, c: Anchor, fib?: FibSettings,
): FibChannelLine[] {
  const dt = c.time - a.time;
  const dp = c.price - a.price;
  const levels = fib
    ? fib.levels.filter((l) => l.visible)
      .map((l) => ({ level: l.level, color: l.color as string | undefined }))
    : FIB_CHANNEL_LEVELS.map((level) => ({ level, color: undefined as string | undefined }));
  return levels.map(({ level, color }) => ({
    level,
    ...(color ? { color } : {}),
    p1: { time: a.time + dt * level, price: a.price + dp * level },
    p2: { time: b.time + dt * level, price: b.price + dp * level },
  }));
}

/** Default width point for a c-less fib channel: directly below a
 *  by half the a->b price span (1%-of-price floor), channel-style,
 *  so levels fan visibly under the base line until c is dragged. */
export function defaultFibChannelThird(a: Anchor, b: Anchor): Anchor {
  const offset = Math.max(Math.abs(b.price - a.price) * 0.5, Math.abs(a.price) * 0.01) || 1;
  return { time: a.time, price: a.price - offset };
}

/** Pixel segment of a multi-line drawing. */
export interface PixelSegment { p1: Point; p2: Point }

const anchorSegToPx = (
  s: AnchorSegment, project: (a: Anchor) => Point, plotW?: number,
): PixelSegment => {
  const p1 = project(s.p1);
  const p2 = project(s.p2);
  return plotW !== undefined && Number.isFinite(plotW)
    ? { p1, p2: extendSegmentToRight(p1, p2, plotW) }
    : { p1, p2 };
};

/**
 * Pitchfork pixel segments from projected anchors A/B/C (same
 * roles as pitchforkLines). With plotW, each line extends to the
 * right plot edge along its slope (the usual fork rendering);
 * without, the finite anchor-space extent is kept. Hit-testing
 * with the same plotW therefore matches what is painted.
 */
export function pitchforkSegmentsPx(
  A: Point, B: Point, C: Point, plotW?: number,
): (PixelSegment & { role: PitchforkLine["role"] })[] {
  const toAnchor = (p: Point): Anchor => ({ time: p.x, price: p.y });
  return pitchforkLines(toAnchor(A), toAnchor(B), toAnchor(C)).map((l) => ({
    role: l.role,
    ...anchorSegToPx(l, (x) => ({ x: x.time, y: x.price }), plotW),
  }));
}

/** Fib channel pixel segments from projected anchors A/B/C. With
 *  plotW, each level extends to the right plot edge. */
export function fibChannelSegmentsPx(
  A: Point, B: Point, C: Point, fib?: FibSettings, plotW?: number,
): (PixelSegment & { level: number; color?: string })[] {
  const toAnchor = (p: Point): Anchor => ({ time: p.x, price: p.y });
  return fibChannelLines(toAnchor(A), toAnchor(B), toAnchor(C), fib).map((l) => ({
    level: l.level,
    ...(l.color ? { color: l.color } : {}),
    ...anchorSegToPx(l, (x) => ({ x: x.time, y: x.price }), plotW),
  }));
}

/** Pixel distance to the nearest of a set of segments (picking for
 *  multi-line kinds). Empty set = Infinity (never picked). */
export function distanceToSegments(
  px: number, py: number, segments: readonly PixelSegment[],
): number {
  let best = Infinity;
  for (const s of segments) {
    best = Math.min(best, distanceToSegment(px, py, s.p1.x, s.p1.y, s.p2.x, s.p2.y));
  }
  return best;
}

/** Picking distance for a pitchfork (projected A/B/C). Pass the
 *  same plotW the renderer extends to, so the extended fork tails
 *  are pickable exactly where they paint. */
export function distanceToPitchfork(
  px: number, py: number, A: Point, B: Point, C: Point, plotW?: number,
): number {
  return distanceToSegments(px, py, pitchforkSegmentsPx(A, B, C, plotW));
}

/** Picking distance for a fib channel (projected A/B/C); hidden
 *  fib levels are not pickable, matching the paint. */
export function distanceToFibChannel(
  px: number, py: number, A: Point, B: Point, C: Point,
  fib?: FibSettings, plotW?: number,
): number {
  return distanceToSegments(px, py, fibChannelSegmentsPx(A, B, C, fib, plotW));
}

export type MagnetSnapField = "open" | "high" | "low" | "close";
export interface MagnetSnapResult {
  anchor: Anchor;
  snapped: boolean;
  /** Which OHLC field the price snapped to; absent when not snapped. */
  field?: MagnetSnapField;
}

/**
 * Magnet snap (pure): snap the anchor's PRICE to the nearest OHLC
 * value of the candle nearest in time to the anchor, when that
 * value is within `thresholdPrice` (inclusive). Time never moves —
 * the anchor stays where the user put it horizontally. Omitting
 * `thresholdPrice` snaps unconditionally (caller gates magnet
 * on/off); a negative or NaN threshold never snaps. No candles or
 * a non-finite anchor price returns the anchor unsnapped. Ties:
 * earliest candle, then open/high/low/close order.
 */
export function magnetSnapAnchor(
  anchor: Anchor,
  candles: readonly Candle[],
  thresholdPrice?: number,
): MagnetSnapResult {
  const unsnapped: MagnetSnapResult = { anchor: { ...anchor }, snapped: false };
  if (!Number.isFinite(anchor.price) || !Number.isFinite(anchor.time)) return unsnapped;
  if (thresholdPrice !== undefined
    && !(thresholdPrice >= 0)) return unsnapped; // negative / NaN
  let nearest: Candle | null = null;
  let nearestDt = Infinity;
  for (const candle of candles) {
    if (!Number.isFinite(candle.time)) continue;
    const dt = Math.abs(candle.time - anchor.time);
    if (dt < nearestDt) { nearestDt = dt; nearest = candle; }
  }
  if (!nearest) return unsnapped;
  let field: MagnetSnapField | null = null;
  let price = NaN;
  let best = Infinity;
  for (const f of ["open", "high", "low", "close"] as const) {
    const v = nearest[f];
    if (!Number.isFinite(v)) continue;
    const d = Math.abs(v - anchor.price);
    if (d < best) { best = d; field = f; price = v; }
  }
  if (!field || (thresholdPrice !== undefined && best > thresholdPrice)) return unsnapped;
  return { anchor: { time: anchor.time, price }, snapped: true, field };
}

/** Multi-select: toggle one id in the selection, preserving order
 *  (new selections go last, toggling off removes every copy). */
export function toggleSelectedId(ids: readonly string[], id: string): string[] {
  return ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id];
}

/** v0.32.1 long-press entry into multi-select: the pressed drawing is
 *  always included (long-pressing the already single-selected drawing
 *  must not toggle it off and exit before a second tap can add).
 *  Long-pressing a member of an existing multi-selection toggles it. */
export function multiSelectLongPress(
  ids: readonly string[], selectedId: string | null, id: string,
): string[] {
  if (ids.length > 1) return toggleSelectedId(ids, id);
  const base = ids.length ? [...ids] : selectedId ? [selectedId] : [];
  return base.includes(id) ? base : [...base, id];
}

/** Tap while multi-select mode is active toggles membership. */
export function multiSelectTap(ids: readonly string[], id: string): string[] {
  return toggleSelectedId(ids, id);
}

/** Marquee bounds in market coordinates; either corner order works. */
export interface DrawingSelectionBox {
  timeMin: number;
  timeMax: number;
  priceMin: number;
  priceMax: number;
}

/**
 * Drawings with any anchor (a, b, or c) inside the box, bounds
 * inclusive — a marquee that clips one end of a drawing still
 * selects it. Hidden drawings are never picked (they are not
 * rendered); locked drawings CAN be selected (lock only blocks
 * moving/reshaping/deleting). Non-finite bounds select nothing.
 */
export function drawingsInBox(
  drawings: readonly Drawing[],
  box: DrawingSelectionBox,
): Drawing[] {
  const tLo = Math.min(box.timeMin, box.timeMax);
  const tHi = Math.max(box.timeMin, box.timeMax);
  const pLo = Math.min(box.priceMin, box.priceMax);
  const pHi = Math.max(box.priceMin, box.priceMax);
  if (![tLo, tHi, pLo, pHi].every(Number.isFinite)) return [];
  const inside = (a: Anchor): boolean =>
    a.time >= tLo && a.time <= tHi && a.price >= pLo && a.price <= pHi;
  return drawings.filter((d) =>
    !d.hidden && (inside(d.a) || inside(d.b) || (d.c !== undefined && inside(d.c))));
}

/**
 * Move every selected drawing by (dt, dp), shifting a/b/c together
 * so shape is preserved. Locked and hidden drawings never move
 * (hidden ones are not picked, so a stale id must not shift them
 * unseen); unselected drawings keep their identity. Pure: inputs
 * are not mutated. Non-finite dt/dp moves nothing.
 */
export function moveDrawings(
  drawings: readonly Drawing[],
  ids: readonly string[] | ReadonlySet<string>,
  dt: number,
  dp: number,
): Drawing[] {
  const selected = ids instanceof Set ? ids : new Set(ids);
  if (!Number.isFinite(dt) || !Number.isFinite(dp) || (dt === 0 && dp === 0)) {
    return [...drawings];
  }
  const shift = (a: Anchor): Anchor => ({ time: a.time + dt, price: a.price + dp });
  return drawings.map((d) => {
    if (!selected.has(d.id) || d.locked || d.hidden) return d;
    const moved: Drawing = { ...d, a: shift(d.a), b: shift(d.b) };
    if (d.c) moved.c = shift(d.c);
    return moved;
  });
}

/**
 * Delete the selected drawings, returning the remaining ones in
 * order. Locked drawings are kept even when selected (unlock
 * first); hidden drawings CAN be deleted by explicit id (the
 * Tools list is how they are managed). Pure.
 */
export function deleteDrawings(
  drawings: readonly Drawing[],
  ids: readonly string[] | ReadonlySet<string>,
): Drawing[] {
  const selected = ids instanceof Set ? ids : new Set(ids);
  return drawings.filter((d) => !selected.has(d.id) || d.locked);
}

/**
 * Tap-to-fit range for off-screen CLATS marks (v0.13.0 blocker fix).
 * Only marks near the visible candle range may expand the scale:
 * expansion is clamped to twice the candle span on each side and the
 * floor never goes below zero for positive-priced markets, so a stale
 * or far-away mark can never crush candles or produce a negative
 * axis. Returns null when no mark is inside the sane window.
 */
export function fitMarksRange(
  candleMin: number,
  candleMax: number,
  markPrices: readonly number[],
): { min: number; max: number } | null {
  if (!Number.isFinite(candleMin) || !Number.isFinite(candleMax) || candleMax <= candleMin) return null;
  const span = candleMax - candleMin;
  const loBound = candleMin - span * 2;
  const hiBound = candleMax + span * 2;
  let min = candleMin;
  let max = candleMax;
  let used = 0;
  for (const price of markPrices) {
    if (!Number.isFinite(price) || price < loBound || price > hiBound) continue;
    min = Math.min(min, price);
    max = Math.max(max, price);
    used++;
  }
  if (used === 0) return null;
  const pad = (max - min) * 0.06 || span * 0.06;
  const floor = candleMin > 0 ? 0 : -Infinity;
  return { min: Math.max(floor, min - pad), max: max + pad };
}

/** Default visible bars by chart width: phone widths get fewer, wider candles. */
export function defaultVisibleBars(widthPx: number): number {
  // Fewer, wider candles by default: the chart should breathe, not
  // pack a compact wall of bars (owner: "too small and compacted").
  if (widthPx <= 380) return 52;
  if (widthPx <= 460) return 60;
  if (widthPx <= 720) return 76;
  return 96;
}

/** Price-axis width by chart width: narrower axis on small phones. */
export function axisWidthPx(widthPx: number): number {
  return widthPx <= 380 ? 64 : 72;
}

/** Touch pick radius per kind: thin lines need a fat finger target. */
export function pickThresholdPx(kind: DrawingKind): number {
  if (kind === "trendline" || kind === "arrow" || kind === "channel" || kind === "fib" || kind === "arc" || kind === "pitchfork" || kind === "fibchannel") return 24;
  if (kind === "hline" || kind === "vline") return 20;
  return 14;
}

/** Clamp a chart label's left edge so its text stays inside the plot
 * (Fib labels near the right edge were clipped by the price axis). */
export function clampLabelX(x: number, textWidthPx: number, plotWidthPx: number, minX = 58): number {
  const maxX = Math.max(minX, plotWidthPx - textWidthPx - 8);
  return Math.max(minX, Math.min(x, maxX));
}

/**
 * Clip a polyline to a horizontal band [minY, maxY] in data space,
 * returning the visible subpaths with interpolated crossing points.
 * Overlay indicators (EMA50) must never paint below the price pane
 * into Volume — this guarantee holds regardless of canvas clip
 * state, save/restore balance, or draw order (live audit v0.20.0:
 * the line still crossed the Volume label bottom-left despite the
 * canvas price-pane clip). Null points break the line (VWAP days,
 * indicator warm-up); segments are clipped, never y-clamped, so no
 * fake flat line hugs the pane edge.
 */
export function polylineBandPaths(
  points: readonly (Point | null)[],
  minY: number,
  maxY: number,
): Point[][] {
  if (!Number.isFinite(minY) || !Number.isFinite(maxY) || maxY <= minY) return [];
  const paths: Point[][] = [];
  let current: Point[] | null = null;
  const eps = 1e-9;
  for (let i = 0; i + 1 < points.length; i++) {
    const p = points[i];
    const q = points[i + 1];
    if (!p || !q || !Number.isFinite(p.x) || !Number.isFinite(p.y)
      || !Number.isFinite(q.x) || !Number.isFinite(q.y)) {
      current = null;
      continue;
    }
    const dy = q.y - p.y;
    let lo = 0;
    let hi = 1;
    if (dy === 0) {
      if (p.y < minY || p.y > maxY) { current = null; continue; }
    } else {
      const t1 = (minY - p.y) / dy;
      const t2 = (maxY - p.y) / dy;
      lo = Math.max(0, Math.min(t1, t2));
      hi = Math.min(1, Math.max(t1, t2));
      if (lo > hi) { current = null; continue; }
    }
    const a = { x: p.x + (q.x - p.x) * lo, y: p.y + dy * lo };
    const b = { x: p.x + (q.x - p.x) * hi, y: p.y + dy * hi };
    const last = current?.at(-1);
    if (current && last && Math.abs(last.x - a.x) <= eps && Math.abs(last.y - a.y) <= eps) {
      if (Math.abs(b.x - a.x) > eps || Math.abs(b.y - a.y) > eps) current.push(b);
    } else {
      current = Math.abs(b.x - a.x) <= eps && Math.abs(b.y - a.y) <= eps ? [a] : [a, b];
      paths.push(current);
    }
  }
  return paths.filter((path) => path.length > 1);
}

/**
 * Floating selection-toolbar placement. It must never cover the
 * 48px tool rail (rail shortcuts Fib/H-Line/Text were untappable
 * while a drawing was selected — the drag then panned and placed
 * nothing), never reach into the price axis (LIVE pill), and never
 * sit under the pill row.
 */
export function floatingBarPlacement(opts: {
  wrapW: number; wrapH: number; centerX: number;
  anchorTop: number; anchorBottom: number; barH: number;
}): { left: number; top: number; width: number } {
  const railW = 48;
  const axisReserve = 76;
  const width = Math.max(200, Math.min(372, opts.wrapW - railW - axisReserve - 16));
  const minLeft = railW + 8;
  const maxLeft = Math.max(minLeft, opts.wrapW - axisReserve - width - 8);
  const left = Math.max(minLeft, Math.min(opts.centerX - width / 2, maxLeft));
  let top = opts.anchorTop - opts.barH - 10;
  if (top < 52) top = opts.anchorBottom + 10;
  top = Math.max(52, Math.min(top, Math.max(52, opts.wrapH - opts.barH - 30)));
  return { left, top, width };
}

/**
 * True tap vs drag/pan: pointer moved <6px (and, when timed, was not a
 * long press). CLATS explanation opens only on a true tap — a drag
 * starting on a mark is chart movement and must never pop the card.
 */
export function isTapGesture(dx: number, dy: number, ms?: number): boolean {
  if (!Number.isFinite(dx) || !Number.isFinite(dy)) return false;
  if (Math.hypot(dx, dy) >= 6) return false;
  if (ms !== undefined && (!Number.isFinite(ms) || ms < 0 || ms > 600)) return false;
  return true;
}

export interface LabelAnchor { x: number; y: number; align: "left" | "center" | "right" }

/**
 * Pixel anchor for a user label on any drawing kind. A/B are the
 * drawing's pixel endpoints, plotW the plot width (price axis starts
 * there). hline: left/center/right above the line, clear of the rail
 * (58px) and axis; vline: top, side by position; trendline/arrow/
 * channel: along the segment by position, lifted above it; shapes:
 * centre-top inside; fib: above the start; text: its own anchor.
 * Returned x is the textAlign reference point.
 */

export function hlineExtentOf(d: { hlineExtent?: HlineExtent }): HlineExtent {
  return d.hlineExtent ?? "both";
}

/** Pixel span an hline actually paints: both = full plot width,
 * left = left edge to anchor, right = anchor to right edge,
 * segment = between its two time anchors. */
export function hlineSpanPx(
  extent: HlineExtent, A: Point, B: Point, plotW: number,
): { x1: number; x2: number } {
  if (extent === "left") return { x1: 0, x2: A.x };
  if (extent === "right") return { x1: A.x, x2: plotW };
  if (extent === "segment") return { x1: Math.min(A.x, B.x), x2: Math.max(A.x, B.x) };
  return { x1: 0, x2: plotW };
}

/** Label anchor for an hline, always attached to the line.
 * Segment: L/C/R relative to its painted span (both ends are time
 * anchors, so it already moves with the candles).
 * Both/left/right (v0.20.6, Founder video): the label is anchored
 * to the anchor TIME x — Left/Centre/Right is text alignment
 * around that point (left = text ends left of the anchor, right =
 * text starts right of it), so time pan/zoom moves the label with
 * the candles exactly like its anchor candle. The previous
 * span-relative positions (screen centre / plot edges) stayed
 * screen-pinned while time moved underneath. */
export function hlineLabelAnchor(
  pos: LabelPos | undefined, span: { x1: number; x2: number }, y: number, plotW: number,
  anchorX?: number, extent?: HlineExtent,
): LabelAnchor {
  const p = pos ?? "right";
  const baseY = y - 14;
  if (extent !== "segment" && anchorX !== undefined) {
    if (p === "left") return { x: anchorX - 6, y: baseY, align: "right" };
    if (p === "right") return { x: anchorX + 6, y: baseY, align: "left" };
    return { x: anchorX, y: baseY, align: "center" };
  }
  if (p === "left") return { x: span.x1 + 6, y: baseY, align: "left" };
  if (p === "right") return { x: span.x2 - 6, y: baseY, align: "right" };
  return { x: (span.x1 + span.x2) / 2, y: baseY, align: "center" };
}

export function labelAnchor(
  kind: DrawingKind, pos: LabelPos | undefined,
  A: Point, B: Point, plotW: number,
  span?: { x1: number; x2: number },
  extent?: HlineExtent,
): LabelAnchor {
  // Founder 2026-12-19: a level label sits with its tool on the
  // right by default; other kinds keep centre.
  const p = pos ?? (kind === "hline" ? "right" : "center");
  // v0.20.3 literal anchoring: NO clamp. A label's x is a pure
  // function of its tool's pixel endpoints (hline side positions
  // are the tool's own span), so pan/zoom moves label and tool
  // together. Clamping made labels stick/detach at plot edges.
  const clampX = (x: number) => x;
  if (kind === "text") return { x: A.x, y: A.y, align: "left" };
  if (kind === "hline") {
    // Visible plot runs from the tool rail (54px) to the price axis
    // (plotW): centre is that span's midpoint, not plotW/2. Baseline
    // sits 14px above the line so the selection handle (r=8 on the
    // line) never covers the text; left starts clear of rail+handle,
    // right ends 8px clear of the axis.
    return hlineLabelAnchor(p, span ?? { x1: 0, x2: plotW }, A.y, plotW, A.x, extent);
  }
  if (kind === "vline") {
    if (p === "left") return { x: clampX(A.x - 6), y: 16, align: "right" };
    if (p === "right") return { x: clampX(A.x + 6), y: 16, align: "left" };
    return { x: clampX(A.x), y: 16, align: "center" };
  }
  if (kind === "fib") {
    const x1 = Math.min(A.x, B.x);
    if (p === "right") return { x: clampX(Math.max(A.x, B.x)), y: Math.min(A.y, B.y) - 6, align: "right" };
    if (p === "center") return { x: clampX((A.x + B.x) / 2), y: Math.min(A.y, B.y) - 6, align: "center" };
    return { x: clampX(x1 + 4), y: Math.min(A.y, B.y) - 6, align: "left" };
  }
  if (kind === "rectangle" || kind === "ellipse" || kind === "triangle" ||
      kind === "longposition" || kind === "shortposition") {
    const cx = (A.x + B.x) / 2;
    const top = Math.min(A.y, B.y);
    if (p === "left") return { x: clampX(Math.min(A.x, B.x) + 6), y: top + 16, align: "left" };
    if (p === "right") return { x: clampX(Math.max(A.x, B.x) - 6), y: top + 16, align: "right" };
    return { x: clampX(cx), y: top + 16, align: "center" };
  }
  // trendline / arrow / channel: along segment
  const t = p === "left" ? 0.08 : p === "right" ? 0.92 : 0.5;
  return {
    x: clampX(A.x + (B.x - A.x) * t),
    y: A.y + (B.y - A.y) * t - 8,
    align: p === "left" ? "left" : p === "right" ? "right" : "center",
  };
}

/**
 * Greedy left-to-right deconfliction for axis tick labels: keep a
 * label only if its left edge clears the previous kept label's right
 * edge by minGap. Width-aware (a long date+time label reserves its
 * full width), so panning/zooming can never overlap labels.
 */
export function filterSpacedLabels<T extends { x: number; w: number }>(
  items: readonly T[], minGap = 12,
): T[] {
  const kept: T[] = [];
  let lastRight = -Infinity;
  for (const item of items) {
    if (!Number.isFinite(item.x) || !Number.isFinite(item.w) || item.w <= 0) continue;
    if (item.x < lastRight + minGap) continue;
    kept.push(item);
    lastRight = item.x + item.w;
  }
  return kept;
}

/** Hit box for a drawn label: anchor is textAlign reference, y baseline.
 * Generous padding so tapping the glyphs selects/drags the drawing. */
export function labelHitBox(anchor: LabelAnchor, textWidthPx: number, fontPx: number, pad = 12): { x: number; y: number; w: number; h: number } {
  const w = Math.max(44, textWidthPx);
  const left = anchor.align === "right" ? anchor.x - w : anchor.align === "center" ? anchor.x - w / 2 : anchor.x;
  return { x: left - pad, y: anchor.y - fontPx - pad, w: w + pad * 2, h: fontPx + pad * 2 + 6 };
}
export function pointInBox(x: number, y: number, b: { x: number; y: number; w: number; h: number }): boolean {
  return x >= b.x && x <= b.x + b.w && y >= b.y && y <= b.y + b.h;
}
