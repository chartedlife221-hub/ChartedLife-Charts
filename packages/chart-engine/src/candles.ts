import { INTERVAL_MS, type Candle, type Interval } from "./types.js";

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

/** Hard bound on loaded history (memory/jank guard, not a product cap). */
export const MAX_HISTORY_BARS = 5000;
/** Initial history request size (Binance klines max is 1000). */
export const INITIAL_HISTORY_BARS = 1000;

/**
 * Merge an older page (backfill) or any incoming page into the series,
 * dedupe by open time (closed beats partial, as mergeCandles), and
 * bound to the newest `max` bars. Pure; replay uses loaded history.
 */
export function mergeHistory(
  prev: readonly Candle[],
  incoming: readonly Candle[],
  intervalMs: number,
  max: number = MAX_HISTORY_BARS,
): MergeResult {
  const merged = mergeCandles(prev, incoming, intervalMs);
  const candles = merged.candles.length > max
    ? merged.candles.slice(-max) : merged.candles;
  return { candles, gaps: findGaps(candles, intervalMs) };
}

/** Should the UI fetch an older page? True when the visible window
 *  starts near the oldest loaded bar and the bound is not reached. */
export function needsBackfill(
  loadedBars: number, visibleStartIndex: number, max: number = MAX_HISTORY_BARS,
): boolean {
  return loadedBars > 0 && loadedBars < max && visibleStartIndex < 60;
}

/**
 * Heikin-Ashi transform (display only — drawings/CLATS/alerts always
 * use real candles). Slice-only: bar i depends on bars[0..i].
 */
export function heikinAshi(candles: readonly Candle[]): Candle[] {
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    const close = (c.open + c.high + c.low + c.close) / 4;
    const open = i === 0 ? (c.open + c.close) / 2
      : (out[i - 1]!.open + out[i - 1]!.close) / 2;
    out.push({
      time: c.time, open, close,
      high: Math.max(c.high, open, close),
      low: Math.min(c.low, open, close),
      volume: c.volume, ...(c.closed !== undefined ? { closed: c.closed } : {}),
    });
  }
  return out;
}

/** Open time of the candle after the one opening at `time`.
 *  Monthly candles are calendar months (28-31d, Binance opens them
 *  on the UTC month boundary), so the next open is the next UTC
 *  month — never a fixed 30d step (that invented 65 false gaps). */
export function nextCandleOpen(time: number, interval: Interval): number {
  if (interval === "1M") {
    const d = new Date(time);
    return Date.UTC(d.getUTCFullYear(), d.getUTCMonth() + 1, 1);
  }
  return time + INTERVAL_MS[interval];
}

/** Timeframe-aware gap detection: monthly spacing (28-31d) is not
 *  missing candles; a skipped calendar month is reported once at
 *  its true open time. Other intervals keep fixed-step semantics. */
/** Gap detection for an aggregated custom interval (v0.30.1): step is
 *  the aggregated width (e.g. 90m), never the native base — using the
 *  base invented 666 false gaps on a healthy 90m chart. */
export function findGapsMs(candles: readonly Candle[], stepMs: number): number[] {
  return stepMs > 0 ? findGaps(candles, stepMs) : [];
}
export function findGapsForInterval(
  candles: readonly Candle[], interval: Interval,
): number[] {
  if (interval !== "1M") return findGaps(candles, INTERVAL_MS[interval]);
  const gaps: number[] = [];
  for (let i = 1; i < candles.length; i++) {
    let t = nextCandleOpen(candles[i - 1]!.time, interval);
    while (t < candles[i]!.time) {
      gaps.push(t);
      t = nextCandleOpen(t, interval);
    }
  }
  return gaps;
}
