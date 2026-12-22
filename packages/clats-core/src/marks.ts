/**
 * CLATS Phase 1 — chart marks (stages S0-S2 only).
 *
 * Pure, deterministic functions that read CLOSED, gap-free candles and
 * describe what the market has done and where its zones and levels are:
 * swings, structure breaks, order blocks, fair value gaps, liquidity and
 * support/resistance. Every mark carries a plain-words reason.
 *
 * Advice-only by design: nothing here produces a trade direction, entry,
 * stop, target or score. Stage 3 hypotheses stay out until Shadow
 * validation exists (see README roadmap).
 */

/** Structural subset of the chart-engine Candle; keeps this package standalone. */
export interface ClatsCandle {
  time: number;
  open: number;
  high: number;
  low: number;
  close: number;
  closed?: boolean;
}

export interface MarkAnchor {
  time: number;
  price: number;
}

export type MarkType =
  | "BOS" | "CHOCH" | "ORDER_BLOCK" | "FVG" | "LIQUIDITY" | "LEVEL" | "TRENDLINE" | "CHANNEL";
export type MarkShape = "rectangle" | "segment" | "hline" | "channel";
export type MarkStatus = "fresh" | "tested" | "broken";
/** Which side of price structure a mark belongs to. Descriptive, never a signal. */
export type MarkSide = "demand" | "supply" | "neutral";

export interface ClatsMark {
  /** Deterministic id: same candles in, same ids out. */
  id: string;
  type: MarkType;
  shape: MarkShape;
  side: MarkSide;
  a: MarkAnchor;
  b: MarkAnchor;
  /** Channel only: a point on the parallel line. */
  c?: MarkAnchor;
  /** Draw to the right edge of the chart while the mark is still active. */
  extendRight: boolean;
  status: MarkStatus;
  /** Short on-chart label, e.g. "BOS", "Demand OB", "EQH". */
  label: string;
  /** Plain-words explanation shown when the mark is tapped. */
  reason: string;
  /** 1-3, used for line width (e.g. level touch count). */
  strength: 1 | 2 | 3;
}

export interface Swing {
  index: number;
  time: number;
  price: number;
  kind: "high" | "low";
}

export interface StructureEvent {
  type: "BOS" | "CHOCH";
  dir: "up" | "down";
  swing: Swing;
  breakIndex: number;
}

export type StructureState = "up" | "down" | "undetermined";

export interface ClatsAnalysis {
  marks: ClatsMark[];
  structure: StructureState;
  swings: Swing[];
  events: StructureEvent[];
  atr: number | null;
  /** Number of closed candles analysed. */
  candlesUsed: number;
  /** Why nothing (or less) was produced, in plain words. */
  notes: string[];
}

export interface ClatsOptions {
  /** Bars on each side that must be lower/higher for a confirmed swing. */
  pivotBars: number;
  atrPeriod: number;
  /** Equal highs/lows tolerance, as a fraction of ATR. */
  equalTolerance: number;
  /** Support/resistance clustering tolerance, as a fraction of ATR. */
  levelTolerance: number;
  /** Minimum fair value gap size, as a fraction of ATR. */
  minGapAtr: number;
  /** Minimum displacement past the zone on a structure break, as a fraction of ATR. */
  minDisplacementAtr: number;
  /** Broken zones stay visible (faded) for this many candles, then drop. */
  brokenKeepBars: number;
  maxOrderBlocks: number;
  maxGaps: number;
  maxLiquidity: number;
  /** Levels kept on each side of the last close. */
  levelsPerSide: number;
  maxStructureLabels: number;
  /** Missing open times that are expected market closures (gold
   *  daily break/weekend): the usable segment continues across
   *  them instead of restarting after every break. A step with a
   *  genuinely missing open still ends the segment. */
  isExpectedMissing?: (openMs: number) => boolean;
}

export const DEFAULT_CLATS_OPTIONS: ClatsOptions = {
  pivotBars: 3,
  atrPeriod: 14,
  equalTolerance: 0.1,
  levelTolerance: 0.25,
  minGapAtr: 0.15,
  minDisplacementAtr: 0.5,
  brokenKeepBars: 10,
  maxOrderBlocks: 4,
  maxGaps: 4,
  maxLiquidity: 3,
  levelsPerSide: 3,
  maxStructureLabels: 4,
};

const MIN_CANDLES = 50;

// ---- S0: primitive facts ------------------------------------------------

/** Wilder ATR series. Null until `period` true ranges exist. */
export function atrValues(candles: readonly ClatsCandle[], period: number): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (period < 1 || candles.length <= period) return out;
  const tr = (i: number): number => {
    const c = candles[i]!;
    const pc = candles[i - 1]!.close;
    return Math.max(c.high - c.low, Math.abs(c.high - pc), Math.abs(c.low - pc));
  };
  let atr = 0;
  for (let i = 1; i <= period; i++) atr += tr(i);
  atr /= period;
  out[period] = atr;
  for (let i = period + 1; i < candles.length; i++) {
    atr = (atr * (period - 1) + tr(i)) / period;
    out[i] = atr;
  }
  return out;
}

/**
 * Confirmed swing points: a swing high's high is strictly above the
 * `bars` highs before it and not below the `bars` highs after it (lows
 * mirrored). The last `bars` candles
 * can never hold a confirmed swing, so marks never repaint backwards.
 */
export function findSwings(candles: readonly ClatsCandle[], bars: number): Swing[] {
  const out: Swing[] = [];
  for (let i = bars; i < candles.length - bars; i++) {
    const c = candles[i]!;
    let isHigh = true;
    let isLow = true;
    for (let k = 1; k <= bars && (isHigh || isLow); k++) {
      const l = candles[i - k]!;
      const r = candles[i + k]!;
      // Strict on the left, ties allowed on the right: the first of two
      // equal peaks is the swing.
      if (!(c.high > l.high && c.high >= r.high)) isHigh = false;
      if (!(c.low < l.low && c.low <= r.low)) isLow = false;
    }
    if (isHigh) out.push({ index: i, time: c.time, price: c.high, kind: "high" });
    if (isLow) out.push({ index: i, time: c.time, price: c.low, kind: "low" });
  }
  return out;
}

/** Keep only closed candles in one usable segment (stop at the
 *  first real gap from the end). Steps whose every missing open
 *  is an expected market closure (gold break/weekend) do not
 *  break the segment — structure/levels legitimately span them. */
export function usableCandles(
  candles: readonly ClatsCandle[], intervalMs: number,
  isExpectedMissing?: (openMs: number) => boolean,
): ClatsCandle[] {
  const closed = candles.filter((c) => c.closed === true);
  if (intervalMs <= 0) return closed;
  let start = 0;
  for (let i = closed.length - 1; i > 0; i--) {
    const step = closed[i]!.time - closed[i - 1]!.time;
    if (step === intervalMs) continue;
    let expected = step > intervalMs && step % intervalMs === 0
      && isExpectedMissing !== undefined;
    if (expected) {
      for (let t = closed[i - 1]!.time + intervalMs; t < closed[i]!.time; t += intervalMs) {
        if (!isExpectedMissing!(t)) { expected = false; break; }
      }
    }
    if (!expected) { start = i; break; }
  }
  return closed.slice(start);
}

// ---- S1: context (structure) -----------------------------------------

/**
 * Walk candles in order. A close beyond the latest confirmed, unbroken
 * swing is a break of structure (BOS) when it continues the current
 * structure, or a change of character (CHoCH) when it flips it.
 * A swing only becomes usable once it is confirmed (`bars` later).
 */
export function findStructure(
  candles: readonly ClatsCandle[],
  swings: readonly Swing[],
  bars: number,
): { events: StructureEvent[]; state: StructureState } {
  const events: StructureEvent[] = [];
  let state: StructureState = "undetermined";
  let activeHigh: Swing | null = null;
  let activeLow: Swing | null = null;
  let next = 0;
  const ordered = [...swings].sort((x, y) => x.index - y.index);
  for (let i = 0; i < candles.length; i++) {
    while (next < ordered.length && ordered[next]!.index + bars <= i) {
      const s = ordered[next]!;
      if (s.kind === "high") activeHigh = s;
      else activeLow = s;
      next++;
    }
    const close = candles[i]!.close;
    if (activeHigh && close > activeHigh.price) {
      events.push({ type: state === "down" ? "CHOCH" : "BOS", dir: "up", swing: activeHigh, breakIndex: i });
      state = "up";
      activeHigh = null;
    }
    if (activeLow && close < activeLow.price) {
      events.push({ type: state === "up" ? "CHOCH" : "BOS", dir: "down", swing: activeLow, breakIndex: i });
      state = "down";
      activeLow = null;
    }
  }
  return { events, state };
}

// ---- S2: understanding (zones and levels) ------------------------------

interface ZoneLife {
  status: MarkStatus;
  brokenIndex: number | null;
}

/** Track a price zone after it forms: tested when entered, broken when closed through. */
function zoneLife(
  candles: readonly ClatsCandle[],
  from: number,
  top: number,
  bottom: number,
  side: "demand" | "supply",
): ZoneLife {
  let status: MarkStatus = "fresh";
  for (let i = from; i < candles.length; i++) {
    const c = candles[i]!;
    if (side === "demand") {
      if (c.close < bottom) return { status: "broken", brokenIndex: i };
      if (c.low <= top) status = "tested";
    } else {
      if (c.close > top) return { status: "broken", brokenIndex: i };
      if (c.high >= bottom) status = "tested";
    }
  }
  return { status, brokenIndex: null };
}

export const fmtPrice = (v: number): string =>
  v >= 100
    ? v.toLocaleString("en-US", { minimumFractionDigits: 2, maximumFractionDigits: 2 })
    : v >= 1
      ? v.toLocaleString("en-US", { minimumFractionDigits: 4, maximumFractionDigits: 4 })
      : v.toPrecision(4);

const statusWords: Record<MarkStatus, string> = {
  fresh: "Price has not come back to it yet.",
  tested: "Price has come back into it and it has held so far.",
  broken: "Price has closed through it, so it no longer holds.",
};

function orderBlocks(
  candles: readonly ClatsCandle[],
  events: readonly StructureEvent[],
  swings: readonly Swing[],
  atr: readonly (number | null)[],
  o: ClatsOptions,
): ClatsMark[] {
  const out: ClatsMark[] = [];
  const last = candles.length - 1;
  for (const ev of events) {
    const side = ev.dir === "up" ? "demand" : "supply";
    // Leg start: the latest opposite swing before the break (fallback: 20 bars back).
    const opposite = swings
      .filter((s) => s.kind === (ev.dir === "up" ? "low" : "high") && s.index < ev.breakIndex)
      .at(-1);
    const start = opposite ? opposite.index : Math.max(0, ev.breakIndex - 20);
    let obIndex = -1;
    for (let i = ev.breakIndex; i >= start; i--) {
      const c = candles[i]!;
      if (ev.dir === "up" ? c.close < c.open : c.close > c.open) { obIndex = i; break; }
    }
    if (obIndex < 0) continue;
    const ob = candles[obIndex]!;
    const brk = candles[ev.breakIndex]!;
    const a = atr[ev.breakIndex] ?? atr[obIndex];
    if (a == null) continue;
    const displacement = ev.dir === "up" ? brk.close - ob.high : ob.low - brk.close;
    if (displacement < o.minDisplacementAtr * a) continue;
    const top = ob.high;
    const bottom = ob.low;
    const life = zoneLife(candles, ev.breakIndex + 1, top, bottom, side);
    if (life.brokenIndex != null && last - life.brokenIndex > o.brokenKeepBars) continue;
    const endTime = life.brokenIndex != null ? candles[life.brokenIndex]!.time : candles[last]!.time;
    out.push({
      id: `ob-${side}-${ob.time}`,
      type: "ORDER_BLOCK",
      shape: "rectangle",
      side,
      a: { time: ob.time, price: top },
      b: { time: endTime, price: bottom },
      extendRight: life.brokenIndex == null,
      status: life.status,
      label: side === "demand" ? "Demand OB" : "Supply OB",
      reason:
        `${side === "demand" ? "Last down candle before the move up" : "Last up candle before the move down"} ` +
        `that broke the swing ${ev.dir === "up" ? "high" : "low"} at ${fmtPrice(ev.swing.price)} ` +
        `(${ev.type === "CHOCH" ? "change of character" : "break of structure"}). ` +
        `Zone ${fmtPrice(bottom)} to ${fmtPrice(top)}. ${statusWords[life.status]}`,
      strength: life.status === "fresh" ? 2 : 1,
    });
  }
  return out.slice(-o.maxOrderBlocks);
}

function fairValueGaps(
  candles: readonly ClatsCandle[],
  atr: readonly (number | null)[],
  o: ClatsOptions,
): ClatsMark[] {
  const out: ClatsMark[] = [];
  const last = candles.length - 1;
  for (let i = 2; i < candles.length; i++) {
    const c0 = candles[i - 2]!;
    const c2 = candles[i]!;
    const a = atr[i];
    if (a == null) continue;
    let side: "demand" | "supply" | null = null;
    let top = 0;
    let bottom = 0;
    if (c2.low > c0.high) { side = "demand"; top = c2.low; bottom = c0.high; }
    else if (c2.high < c0.low) { side = "supply"; top = c0.low; bottom = c2.high; }
    if (!side || top - bottom < o.minGapAtr * a) continue;
    const life = zoneLife(candles, i + 1, top, bottom, side);
    if (life.brokenIndex != null && last - life.brokenIndex > o.brokenKeepBars) continue;
    const endTime = life.brokenIndex != null ? candles[life.brokenIndex]!.time : candles[last]!.time;
    out.push({
      id: `fvg-${side}-${candles[i - 1]!.time}`,
      type: "FVG",
      shape: "rectangle",
      side,
      a: { time: candles[i - 1]!.time, price: top },
      b: { time: endTime, price: bottom },
      extendRight: life.brokenIndex == null,
      status: life.status,
      label: "FVG",
      reason:
        `Fair value gap: price moved ${side === "demand" ? "up" : "down"} so fast that the candles ` +
        `before and after left ${fmtPrice(bottom)} to ${fmtPrice(top)} untraded. ${statusWords[life.status]}`,
      strength: 1,
    });
  }
  return out.slice(-o.maxGaps);
}

function liquidity(
  candles: readonly ClatsCandle[],
  swings: readonly Swing[],
  atr: readonly (number | null)[],
  o: ClatsOptions,
): ClatsMark[] {
  const out: ClatsMark[] = [];
  const last = candles.length - 1;
  for (const kind of ["high", "low"] as const) {
    const list = swings.filter((s) => s.kind === kind);
    for (let j = 1; j < list.length; j++) {
      const s2 = list[j]!;
      const a = atr[s2.index];
      if (a == null) continue;
      // Pair with the most recent earlier swing within tolerance.
      let s1: Swing | undefined;
      for (let k = j - 1; k >= 0; k--) {
        if (Math.abs(list[k]!.price - s2.price) <= o.equalTolerance * a) { s1 = list[k]; break; }
      }
      if (!s1) continue;
      const level = kind === "high" ? Math.max(s1.price, s2.price) : Math.min(s1.price, s2.price);
      // Still resting only if no later candle has traded through the pool.
      let swept = false;
      for (let i = s2.index + 1; i <= last && !swept; i++) {
        const c = candles[i]!;
        if (kind === "high" ? c.high > level : c.low < level) swept = true;
      }
      if (swept) continue;
      const side: MarkSide = kind === "high" ? "supply" : "demand";
      out.push({
        id: `liq-${kind}-${s1.time}-${s2.time}`,
        type: "LIQUIDITY",
        shape: "segment",
        side,
        a: { time: s1.time, price: level },
        b: { time: candles[last]!.time, price: level },
        extendRight: true,
        status: "fresh",
        label: kind === "high" ? "EQH" : "EQL",
        reason:
          `Equal ${kind}s near ${fmtPrice(level)}: two swing ${kind}s at almost the same price. ` +
          `Orders often rest just ${kind === "high" ? "above" : "below"} them, and price has not traded through yet.`,
        strength: 1,
      });
    }
  }
  return out.sort((x, y) => x.a.time - y.a.time).slice(-o.maxLiquidity);
}

function levels(
  candles: readonly ClatsCandle[],
  swings: readonly Swing[],
  atrNow: number,
  o: ClatsOptions,
): ClatsMark[] {
  const tol = o.levelTolerance * atrNow;
  const sorted = [...swings].sort((x, y) => x.price - y.price);
  const clusters: Swing[][] = [];
  for (const s of sorted) {
    const cur = clusters.at(-1);
    const mean = cur ? cur.reduce((t, x) => t + x.price, 0) / cur.length : 0;
    if (cur && Math.abs(s.price - mean) <= tol) cur.push(s);
    else clusters.push([s]);
  }
  const lastClose = candles.at(-1)!.close;
  const lastTime = candles.at(-1)!.time;
  const candidates = clusters
    .filter((c) => c.length >= 2)
    .map((c) => ({ price: c.reduce((t, x) => t + x.price, 0) / c.length, touches: c.length, first: Math.min(...c.map((x) => x.time)) }))
    .sort((x, y) => y.touches - x.touches);
  // Keep levels at least one ATR apart; the more-touched level wins.
  const found: typeof candidates = [];
  for (const l of candidates) {
    if (found.every((k) => Math.abs(k.price - l.price) >= atrNow)) found.push(l);
  }
  const above = found.filter((l) => l.price > lastClose).sort((x, y) => x.price - y.price).slice(0, o.levelsPerSide);
  const below = found.filter((l) => l.price <= lastClose).sort((x, y) => y.price - x.price).slice(0, o.levelsPerSide);
  return [...below, ...above].map((l) => {
    const role = l.price > lastClose ? "resistance" : "support";
    return {
      id: `lvl-${Math.round(l.price * 1e6)}-${l.first}`,
      type: "LEVEL" as const,
      shape: "hline" as const,
      side: (role === "support" ? "demand" : "supply") as MarkSide,
      a: { time: l.first, price: l.price },
      b: { time: lastTime, price: l.price },
      extendRight: true,
      status: "fresh" as const,
      label: `${role === "support" ? "S" : "R"} ×${l.touches}`,
      reason:
        `${role === "support" ? "Support" : "Resistance"} near ${fmtPrice(l.price)}: ` +
        `${l.touches} swing points turned at this price. More turns make a level more important.`,
      strength: (l.touches >= 4 ? 3 : l.touches === 3 ? 2 : 1) as 1 | 2 | 3,
    };
  });
}

function structureMarks(
  candles: readonly ClatsCandle[],
  events: readonly StructureEvent[],
  o: ClatsOptions,
): ClatsMark[] {
  return events.slice(-o.maxStructureLabels).map((ev) => {
    const brk = candles[ev.breakIndex]!;
    const word = ev.type === "CHOCH" ? "Change of character" : "Break of structure";
    return {
      id: `${ev.type.toLowerCase()}-${ev.dir}-${ev.swing.time}`,
      type: ev.type,
      shape: "segment" as const,
      side: "neutral" as const,
      a: { time: ev.swing.time, price: ev.swing.price },
      b: { time: brk.time, price: ev.swing.price },
      extendRight: false,
      status: "broken" as const,
      label: ev.type === "CHOCH" ? "CHoCH" : "BOS",
      reason:
        `${word}: a candle closed ${ev.dir === "up" ? "above the swing high" : "below the swing low"} ` +
        `at ${fmtPrice(ev.swing.price)}. ` +
        (ev.type === "CHOCH"
          ? "Structure flipped from the previous direction. This describes what happened, not what to trade."
          : "Structure continued in the same direction. This describes what happened, not what to trade."),
      strength: 1 as const,
    };
  });
}

/**
 * Run CLATS Phase 1 on a candle series. Unclosed candles and anything
 * before the latest data gap are ignored.
 */
export function analyzeChart(
  candles: readonly ClatsCandle[],
  intervalMs: number,
  options: Partial<ClatsOptions> = {},
): ClatsAnalysis {
  const o: ClatsOptions = { ...DEFAULT_CLATS_OPTIONS, ...options };
  const used = usableCandles(candles, intervalMs, o.isExpectedMissing);
  const empty: ClatsAnalysis = {
    marks: [], structure: "undetermined", swings: [], events: [], atr: null,
    candlesUsed: used.length, notes: [],
  };
  if (used.length < MIN_CANDLES) {
    empty.notes.push(`Needs at least ${MIN_CANDLES} closed candles in a row; has ${used.length}.`);
    return empty;
  }
  const atr = atrValues(used, o.atrPeriod);
  const atrNow = atr.at(-1) ?? null;
  if (atrNow == null || atrNow <= 0) {
    empty.notes.push("Not enough price movement to measure ATR yet.");
    return empty;
  }
  const swings = findSwings(used, o.pivotBars);
  const { events, state } = findStructure(used, swings, o.pivotBars);
  const marks = [
    ...levels(used, swings, atrNow, o),
    ...orderBlocks(used, events, swings, atr, o),
    ...fairValueGaps(used, atr, o),
    ...liquidity(used, swings, atr, o),
    ...structureMarks(used, events, o),
  ];
  const notes: string[] = [];
  if (candles.length - used.length > 1) {
    notes.push("Older candles before a data gap were left out.");
  }
  return { marks, structure: state, swings, events, atr: atrNow, candlesUsed: used.length, notes };
}

/**
 * Merge near-duplicate LEVEL marks (same side, within tolerance) into one
 * zone mark so labels do not stack into illegibility. Descriptive only.
 */
export function mergeNearLevels(marks: readonly ClatsMark[], tolerancePct = 0.0015): ClatsMark[] {
  const levels = marks.filter((m) => m.type === "LEVEL" && m.shape === "hline")
    .sort((a, b) => a.a.price - b.a.price);
  const rest = marks.filter((m) => !(m.type === "LEVEL" && m.shape === "hline"));
  const merged: ClatsMark[] = [];
  for (const m of levels) {
    const prevIdx = merged.map((x) => x.side).lastIndexOf(m.side);
    const prev = prevIdx >= 0 ? merged[prevIdx] : undefined;
    const near = prev && prev.a.price > 0 &&
      Math.abs(m.a.price - prev.a.price) / prev.a.price <= tolerancePct;
    if (!near || !prev) { merged.push(m); continue; }
    const count = Number(/zone ×(\d+)/.exec(prev.label)?.[1] ?? 1) + 1;
    const sideLabel = m.side === "supply" ? "R" : m.side === "demand" ? "S" : "Level";
    merged[prevIdx] = {
      ...prev,
      label: `${sideLabel} zone ×${count}`,
      reason: `${prev.reason} Merged with a near-duplicate level at ${m.a.price} into one zone label.`,
      strength: Math.max(prev.strength, m.strength) as 1 | 2 | 3,
    };
  }
  return [...rest, ...merged];
}
