import { INTERVAL_MS, type Anchor, type Candle, type Interval } from "./types.js";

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

/** Milliseconds until the candle that opened at `openTime` closes. */
export function candleTimeRemaining(openTime: number, interval: Interval, now: number): number {
  return Math.max(0, openTime + INTERVAL_MS[interval] - now);
}

/** "04:59" under an hour, "3:04:59" at/above an hour. Rounds up so 0 only shows at close. */
export function formatCountdown(ms: number): string {
  const totalSec = Math.max(0, Math.ceil(ms / 1000));
  const h = Math.floor(totalSec / 3600);
  const m = Math.floor((totalSec % 3600) / 60);
  const s = totalSec % 60;
  const mm = h > 0 ? String(m).padStart(2, "0") : String(m).padStart(2, "0");
  const ss = String(s).padStart(2, "0");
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
