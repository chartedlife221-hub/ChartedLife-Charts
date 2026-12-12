import type { Candle } from "./types.js";

export interface MergeResult {
  candles: Candle[];
  /** Open times (ms) of candles missing between first and last. */
  gaps: number[];
}

/**
 * Open times of missing candles in a series sorted by time.
 * A gap is any step larger than one interval; every skipped open
 * time inside the step is reported.
 */
export function findGaps(candles: readonly Candle[], intervalMs: number): number[] {
  const gaps: number[] = [];
  if (intervalMs <= 0) return gaps;
  for (let i = 1; i < candles.length; i++) {
    const prev = candles[i - 1]!;
    const cur = candles[i]!;
    for (let t = prev.time + intervalMs; t < cur.time; t += intervalMs) {
      gaps.push(t);
    }
  }
  return gaps;
}

/**
 * Merge incoming candles into an existing series by open time.
 *
 * Rules:
 * - Same open time: incoming replaces existing, EXCEPT a closed candle
 *   is never overwritten by a later partial (unclosed) one.
 * - New open times are inserted; result is sorted by open time.
 * - Gaps remaining after the merge are reported, never silently hidden.
 */
export function mergeCandles(
  prev: readonly Candle[],
  incoming: readonly Candle[],
  intervalMs: number,
): MergeResult {
  const byTime = new Map<number, Candle>();
  for (const c of prev) byTime.set(c.time, c);
  for (const c of incoming) {
    const existing = byTime.get(c.time);
    if (existing?.closed && !c.closed) continue;
    byTime.set(c.time, c);
  }
  const candles = [...byTime.values()].sort((a, b) => a.time - b.time);
  return { candles, gaps: findGaps(candles, intervalMs) };
}
