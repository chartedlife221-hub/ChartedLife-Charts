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
