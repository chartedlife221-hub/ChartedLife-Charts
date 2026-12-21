import type { Candle, DrawingStyle, Interval } from "./types.js";
import { INTERVAL_MS } from "./types.js";
import type { IndicatorInstance } from "./indicators.js";
import { validateDrawingStyle } from "./validate.js";
import { validateIndicatorInstances } from "./indicators.js";

/** v0.30 best-of-best clean-room math. Ideas from rival study only;
 *  no rival code. All deterministic, fixture-tested. */

export type CompareMode = "percent" | "ratio";
/** Align other symbol to main by exact candle time. Percent: both
 *  normalized to 0% at first common close (main series returned too).
 *  Ratio: main/other. Null where no common candle — never faked. */
export function compareSeries(
  main: readonly Candle[], other: readonly Candle[], mode: CompareMode,
): { main: (number | null)[]; other: (number | null)[] } {
  const byTime = new Map(other.map((c) => [c.time, c.close]));
  const first = main.find((c) => byTime.has(c.time) && c.close > 0 && byTime.get(c.time)! > 0);
  const mOut: (number | null)[] = new Array(main.length).fill(null);
  const oOut: (number | null)[] = new Array(main.length).fill(null);
  if (!first) return { main: mOut, other: oOut };
  const m0 = first.close; const o0 = byTime.get(first.time)!;
  main.forEach((c, i) => {
    const o = byTime.get(c.time);
    if (o === undefined || o <= 0 || c.close <= 0) return;
    if (mode === "percent") {
      mOut[i] = (c.close / m0 - 1) * 100;
      oOut[i] = (o / o0 - 1) * 100;
    } else {
      oOut[i] = c.close / o;
    }
  });
  return { main: mOut, other: oOut };
}

/** Anchored VWAP from anchor candle (inclusive) forward; null before.
 *  Typical price x volume, cumulative. Anchor = first candle >= time. */
export function anchoredVwapSeries(
  candles: readonly Candle[], anchorTime: number,
): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let pv = 0; let vol = 0; let started = false;
  candles.forEach((c, i) => {
    if (!started && c.time >= anchorTime) started = true;
    if (!started) return;
    const tp = (c.high + c.low + c.close) / 3;
    pv += tp * c.volume; vol += c.volume;
    out[i] = vol > 0 ? pv / vol : tp;
  });
  return out;
}

export interface VolumeProfile {
  bins: { low: number; high: number; volume: number }[];
  poc: number; vah: number; val: number; totalVolume: number;
}
/** Visible-range volume profile: each candle's volume assigned to the
 *  bin containing its typical price (honest approximation, labelled).
 *  POC = max-volume bin centre; value area expands from POC to 70%. */
export function volumeProfile(
  candles: readonly Candle[], rows = 24, valueAreaPct = 0.7,
): VolumeProfile | null {
  if (!candles.length) return null;
  const lo = Math.min(...candles.map((c) => c.low));
  const hi = Math.max(...candles.map((c) => c.high));
  if (!(hi > lo)) return null;
  const n = Math.max(4, Math.min(64, Math.round(rows)));
  const step = (hi - lo) / n;
  const bins = Array.from({ length: n }, (_, i) => ({
    low: lo + i * step, high: lo + (i + 1) * step, volume: 0,
  }));
  let total = 0;
  for (const c of candles) {
    const tp = (c.high + c.low + c.close) / 3;
    const idx = Math.max(0, Math.min(n - 1, Math.floor((tp - lo) / step)));
    bins[idx]!.volume += c.volume; total += c.volume;
  }
  let pocIdx = 0;
  bins.forEach((b, i) => { if (b.volume > bins[pocIdx]!.volume) pocIdx = i; });
  let a = pocIdx; let b = pocIdx; let covered = bins[pocIdx]!.volume;
  const target = total * Math.max(0.1, Math.min(1, valueAreaPct));
  while (covered < target && (a > 0 || b < n - 1)) {
    const down = a > 0 ? bins[a - 1]!.volume : -1;
    const up = b < n - 1 ? bins[b + 1]!.volume : -1;
    if (up >= down) { b++; covered += bins[b]!.volume; }
    else { a--; covered += bins[a]!.volume; }
  }
  const centre = (i: number) => (bins[i]!.low + bins[i]!.high) / 2;
  return { bins, poc: centre(pocIdx), vah: bins[b]!.high, val: bins[a]!.low, totalVolume: total };
}

/** Renko bricks from closes. Brick size explicit; direction reverses
 *  only after a full 2-brick move from last brick close (standard). */
export function renkoCandles(candles: readonly Candle[], brickSize: number): Candle[] {
  if (!candles.length || !(brickSize > 0)) return [];
  const out: Candle[] = [];
  let base = Math.floor(candles[0]!.close / brickSize) * brickSize;
  let dir = 0;
  for (const c of candles) {
    let guard = 0;
    while (guard++ < 1000) {
      if (dir >= 0 && c.close >= base + brickSize) {
        out.push({ time: c.time, open: base, high: base + brickSize, low: base, close: base + brickSize, volume: c.volume });
        base += brickSize; dir = 1;
      } else if (dir <= 0 && c.close <= base - brickSize) {
        out.push({ time: c.time, open: base, high: base, low: base - brickSize, close: base - brickSize, volume: c.volume });
        base -= brickSize; dir = -1;
      } else if (dir === 1 && c.close <= base - 2 * brickSize) {
        out.push({ time: c.time, open: base - brickSize, high: base - brickSize, low: base - 2 * brickSize, close: base - 2 * brickSize, volume: c.volume });
        base -= 2 * brickSize; dir = -1;
      } else if (dir === -1 && c.close >= base + 2 * brickSize) {
        out.push({ time: c.time, open: base + brickSize, high: base + 2 * brickSize, low: base + brickSize, close: base + 2 * brickSize, volume: c.volume });
        base += 2 * brickSize; dir = 1;
      } else break;
    }
  }
  return out;
}
/** Default Renko brick = 0.5% of last close (labelled in UI). */
export const renkoBrickFor = (candles: readonly Candle[]): number =>
  candles.length ? Math.max(1e-8, candles[candles.length - 1]!.close * 0.005) : 1;
/** Renko brick from a user-chosen % of last close (v0.30.1 setting). */
export const renkoBrickFromPct = (candles: readonly Candle[], pct: number): number =>
  candles.length && pct > 0
    ? Math.max(1e-8, candles[candles.length - 1]!.close * pct / 100) : 1;
/** Visible compare values (v0.30.1): slice EACH series — concatenating
 *  then slicing dropped the ratio series entirely (ratio main is nulls). */
export function compareVisibleValues(
  cmp: { main: (number | null)[]; other: (number | null)[] },
  start: number, end: number,
): number[] {
  return [...cmp.main.slice(start, end), ...cmp.other.slice(start, end)]
    .filter((v): v is number => v !== null && Number.isFinite(v));
}
/** Single source for VP lines AND legend (v0.30.2): both must call
 *  this with the VISIBLE slice — legend previously used all candles
 *  while lines used visible, so values disagreed with drawn lines. */
export function volumeProfileVisible(
  candles: readonly Candle[], start: number, end: number, rows = 24,
): VolumeProfile | null {
  return volumeProfile(candles.slice(Math.max(0, start), Math.max(0, end)), rows);
}
/** Line prices in legend order; legend text is built from these. */
export function vpLinePrices(prof: VolumeProfile): { label: string; price: number }[] {
  return [
    { label: "POC", price: prof.poc },
    { label: "VAH", price: prof.vah },
    { label: "VAL", price: prof.val },
  ];
}
/** Baseline scale with zero strictly interior (v0.30.2): all-negative
 *  series previously put zero at the plot top edge, fill to the top. */
export function baselineScale(nums: readonly number[]): { mn: number; mx: number } {
  const lo = Math.min(0, ...nums); const hi = Math.max(0, ...nums);
  const span = (hi - lo) || 1; const pad = span * 0.14;
  return { mn: lo - pad, mx: hi + pad };
}
/** Compare tick labels formatted for the left axis lane. */
export function compareTickLabels(mn: number, mx: number, mode: CompareMode): string[] {
  return compareScaleTicks(mn, mx).map((v) =>
    mode === "ratio" ? v.toFixed(2) : `${v >= 0 ? "+" : ""}${v.toFixed(1)}%`);
}
/** Data-window persistence (v0.30.2): on coarse pointers only a tap
 *  changes the pinned candle; hover/panel-open never overrides it. */
export function dataWindowNext<T>(prev: T | null, next: T | null,
  source: "tap" | "hover", coarsePointer: boolean): T | null {
  if (next === null) return prev;
  if (coarsePointer && source !== "tap") return prev;
  return next;
}
/** Three own-scale tick values (min/mid/max) for compare axis labels. */
export function compareScaleTicks(mn: number, mx: number): number[] {
  if (!(mx > mn)) return [mn];
  return [mn, (mn + mx) / 2, mx];
}

/** Baseline % series from first candle close of the passed slice. */
export function baselineSeries(candles: readonly Candle[]): (number | null)[] {
  if (!candles.length || !(candles[0]!.close > 0)) return candles.map(() => null);
  const base = candles[0]!.close;
  return candles.map((c) => (c.close / base - 1) * 100);
}

/** Aggregate consecutive candles by factor (custom intervals). Last
 *  partial group kept and labelled by caller as forming. */
export function aggregateCandles(candles: readonly Candle[], factor: number): Candle[] {
  const f = Math.max(1, Math.round(factor));
  if (f === 1) return [...candles];
  const out: Candle[] = [];
  for (let i = 0; i < candles.length; i += f) {
    const group = candles.slice(i, i + f);
    out.push({
      time: group[0]!.time,
      open: group[0]!.open,
      high: Math.max(...group.map((c) => c.high)),
      low: Math.min(...group.map((c) => c.low)),
      close: group[group.length - 1]!.close,
      volume: group.reduce((s, c) => s + c.volume, 0),
    });
  }
  return out;
}
export interface CustomInterval { label: string; base: Interval; factor: number; ms: number }
/** Parse e.g. 90m/2h/3d/2w into base+factor aggregation plan. Honest:
 *  label says aggregated; only exact multiples of a native base. */
export function parseCustomInterval(input: string): CustomInterval | null {
  const m = /^(\d{1,3})(m|h|d|w)$/.exec(input.trim().toLowerCase());
  if (!m) return null;
  const n = Number(m[1]); const unit = m[2]!;
  const unitMs = unit === "m" ? 60_000 : unit === "h" ? 3_600_000 : unit === "d" ? 86_400_000 : 604_800_000;
  const ms = n * unitMs;
  const bases: Interval[] = ["1m", "3m", "5m", "15m", "30m", "1h", "2h", "4h", "6h", "12h", "1d", "1w"];
  // Prefer the largest native base that divides the target evenly.
  for (const base of [...bases].reverse()) {
    if (ms % INTERVAL_MS[base] === 0 && ms / INTERVAL_MS[base] >= 1) {
      return { label: `${n}${unit}`, base, factor: ms / INTERVAL_MS[base], ms };
    }
  }
  return null;
}

export function candlesToCsv(candles: readonly Candle[]): string {
  const rows = ["time_iso,open,high,low,close,volume"];
  for (const c of candles) {
    rows.push([new Date(c.time).toISOString(), c.open, c.high, c.low, c.close, c.volume].join(","));
  }
  return rows.join("\n") + "\n";
}

/** Heatmap-lite intensity 0..1 from |24h %| (5% saturates). */
export const heatIntensity = (changePct: number | undefined): number =>
  changePct === undefined || !Number.isFinite(changePct)
    ? 0 : Math.min(1, Math.abs(changePct) / 5);

export interface JournalEntry {
  id: string; symbol: string; side: "long" | "short";
  entry: number; exit: number; stop?: number; note: string; time: number;
}
export function journalR(e: JournalEntry): number | null {
  if (!e.stop || e.entry === e.stop) return null;
  const risk = Math.abs(e.entry - e.stop);
  const pnl = e.side === "long" ? e.exit - e.entry : e.entry - e.exit;
  return pnl / risk;
}
export function journalToCsv(entries: readonly JournalEntry[]): string {
  const esc = (s: string) => `"${s.replace(/"/g, '""')}"`;
  const rows = ["time_iso,symbol,side,entry,exit,stop,r,note"];
  for (const e of entries) {
    const r = journalR(e);
    rows.push([new Date(e.time).toISOString(), e.symbol, e.side, e.entry, e.exit,
      e.stop ?? "", r === null ? "" : r.toFixed(2), esc(e.note)].join(","));
  }
  return rows.join("\n") + "\n";
}
export function validateJournal(value: unknown): JournalEntry[] {
  if (!Array.isArray(value)) return [];
  const out: JournalEntry[] = [];
  for (const raw of value.slice(0, 200)) {
    if (!raw || typeof raw !== "object") continue;
    const v = raw as Record<string, unknown>;
    if (typeof v.symbol !== "string" || (v.side !== "long" && v.side !== "short")) continue;
    const num = (k: string) => typeof v[k] === "number" && Number.isFinite(v[k]) ? v[k] as number : null;
    const entry = num("entry"); const exit = num("exit"); const time = num("time");
    if (entry === null || exit === null || time === null) continue;
    out.push({
      id: typeof v.id === "string" ? v.id.slice(0, 80) : `j-${out.length}`,
      symbol: v.symbol.slice(0, 24), side: v.side, entry, exit, time,
      ...(num("stop") !== null ? { stop: num("stop")! } : {}),
      note: typeof v.note === "string" ? v.note.slice(0, 280) : "",
    });
  }
  return out;
}

/** Deterministic alert explanation: condition, threshold, actual value
 *  at trigger, direction — no LLM, no invented reason. */
export interface AlertExplanation {
  kind: string; threshold: number; actual: number;
  relation: "above" | "below" | "crossed-up" | "crossed-down";
  distancePct: number;
}
export function explainAlert(
  kind: string, threshold: number, actual: number, prevActual?: number,
): AlertExplanation {
  const relation = prevActual !== undefined && prevActual < threshold && actual >= threshold
    ? "crossed-up"
    : prevActual !== undefined && prevActual > threshold && actual <= threshold
      ? "crossed-down"
      : actual >= threshold ? "above" : "below";
  return {
    kind, threshold, actual, relation,
    distancePct: threshold !== 0 ? ((actual - threshold) / Math.abs(threshold)) * 100 : 0,
  };
}

export interface IndicatorTemplate { name: string; instances: IndicatorInstance[] }
export interface DrawingStyleTemplate { name: string; style: DrawingStyle }
export function validateIndicatorTemplates(value: unknown): IndicatorTemplate[] {
  if (!Array.isArray(value)) return [];
  const out: IndicatorTemplate[] = [];
  for (const raw of value.slice(0, 20)) {
    if (!raw || typeof raw !== "object") continue;
    const v = raw as Record<string, unknown>;
    if (typeof v.name !== "string" || !v.name.trim()) continue;
    const instances = validateIndicatorInstances(v.instances);
    if (!instances) continue;
    out.push({ name: v.name.trim().slice(0, 48), instances });
  }
  return out;
}
export function validateStyleTemplates(value: unknown): DrawingStyleTemplate[] {
  if (!Array.isArray(value)) return [];
  const out: DrawingStyleTemplate[] = [];
  for (const raw of value.slice(0, 20)) {
    if (!raw || typeof raw !== "object") continue;
    const v = raw as Record<string, unknown>;
    if (typeof v.name !== "string" || !v.name.trim()) continue;
    out.push({ name: v.name.trim().slice(0, 48), style: validateDrawingStyle(v.style) });
  }
  return out;
}
