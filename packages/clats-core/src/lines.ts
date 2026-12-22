/**
 * CLATS trendlines and parallel channels (stage S2, descriptive only).
 *
 * A trendline joins two confirmed swings of the same kind and is kept only
 * while no closed candle has closed through it. A channel is the best
 * trendline plus a parallel line through the furthest opposite extreme
 * since the line began. Nothing here is a trade signal.
 */
import {
  DEFAULT_CLATS_OPTIONS,
  atrValues,
  findSwings,
  fmtPrice,
  usableCandles,
  type ClatsCandle,
  type ClatsMark,
  type ClatsOptions,
  type Swing,
} from "./marks.js";

export interface LineOptions {
  /** Most recent swings of each kind considered as anchors. */
  lookbackSwings: number;
  /** A swing within this many ATR of the line counts as a touch. */
  touchAtr: number;
  /** A close beyond the line by more than this many ATR breaks it. */
  breakAtr: number;
  /** A channel wider than this many ATR is not drawn. */
  maxChannelAtr: number;
}

export const DEFAULT_LINE_OPTIONS: LineOptions = {
  lookbackSwings: 10,
  touchAtr: 0.25,
  breakAtr: 0.1,
  maxChannelAtr: 12,
};

interface Fit {
  kind: "high" | "low";
  from: Swing;
  to: Swing;
  slope: number;
  touches: number;
}

const lineAt = (f: Fit, index: number): number => f.from.price + f.slope * (index - f.from.index);

function bestLine(
  candles: readonly ClatsCandle[],
  swings: readonly Swing[],
  kind: "high" | "low",
  atrNow: number,
  minSpan: number,
  o: LineOptions,
): Fit | null {
  const list = swings.filter((s) => s.kind === kind).slice(-o.lookbackSwings);
  const last = candles.length - 1;
  let best: Fit | null = null;
  for (let i = 0; i < list.length; i++) {
    for (let j = i + 1; j < list.length; j++) {
      const from = list[i]!;
      const to = list[j]!;
      if (to.index - from.index < minSpan) continue;
      const fit: Fit = { kind, from, to, slope: (to.price - from.price) / (to.index - from.index), touches: 0 };
      // Still intact: no close beyond the line since it started.
      let intact = true;
      for (let k = from.index; k <= last && intact; k++) {
        const c = candles[k]!.close;
        const v = lineAt(fit, k);
        if (kind === "low" ? c < v - o.breakAtr * atrNow : c > v + o.breakAtr * atrNow) intact = false;
      }
      if (!intact) continue;
      fit.touches = list.filter(
        (s) => s.index >= from.index && Math.abs(s.price - lineAt(fit, s.index)) <= o.touchAtr * atrNow,
      ).length;
      if (
        !best ||
        fit.touches > best.touches ||
        (fit.touches === best.touches && to.index > best.to.index)
      ) {
        best = fit;
      }
    }
  }
  return best;
}

function trendMark(f: Fit, candles: readonly ClatsCandle[]): ClatsMark {
  const last = candles.length - 1;
  const now = lineAt(f, last);
  const dir = f.slope > 0 ? "Rising" : f.slope < 0 ? "Falling" : "Flat";
  const swingWord = f.kind === "low" ? "lows" : "highs";
  return {
    id: `tl-${f.kind}-${f.from.time}-${f.to.time}`,
    type: "TRENDLINE",
    shape: "segment",
    side: f.kind === "low" ? "demand" : "supply",
    a: { time: f.from.time, price: f.from.price },
    b: { time: candles[last]!.time, price: now },
    extendRight: true,
    status: "fresh",
    label: `${dir} TL`,
    reason:
      `${dir} trendline through ${f.touches} swing ${swingWord}, starting at ${fmtPrice(f.from.price)}. ` +
      `No candle has closed ${f.kind === "low" ? "below" : "above"} it since then. ` +
      `At the last closed candle it sits near ${fmtPrice(now)}.`,
    strength: f.touches >= 4 ? 3 : f.touches === 3 ? 2 : 1,
  };
}

export interface LinesAnalysis {
  trendlines: ClatsMark[];
  channel: ClatsMark | null;
  notes: string[];
}

/**
 * Trendlines (at most one through swing lows and one through swing highs)
 * and the best parallel channel, from closed, gap-free candles.
 */
export function analyzeLines(
  candles: readonly ClatsCandle[],
  intervalMs: number,
  options: Partial<ClatsOptions & LineOptions> = {},
): LinesAnalysis {
  const o = { ...DEFAULT_CLATS_OPTIONS, ...DEFAULT_LINE_OPTIONS, ...options };
  const used = usableCandles(candles, intervalMs, o.isExpectedMissing);
  const out: LinesAnalysis = { trendlines: [], channel: null, notes: [] };
  if (used.length < 50) {
    out.notes.push(`Needs at least 50 closed candles in a row; has ${used.length}.`);
    return out;
  }
  const atrNow = atrValues(used, o.atrPeriod).at(-1) ?? null;
  if (atrNow == null || atrNow <= 0) {
    out.notes.push("Not enough price movement to measure ATR yet.");
    return out;
  }
  const swings = findSwings(used, o.pivotBars);
  const minSpan = o.pivotBars * 2;
  const fits = (["low", "high"] as const)
    .map((k) => bestLine(used, swings, k, atrNow, minSpan, o))
    .filter((f): f is Fit => f !== null);
  out.trendlines = fits.map((f) => trendMark(f, used));
  if (fits.length === 0) out.notes.push("No trendline that price has respected without closing through it.");

  // Channel: the stronger line, plus a parallel through the furthest opposite extreme.
  const base = [...fits].sort((x, y) => y.touches - x.touches || y.to.index - x.to.index)[0];
  if (base) {
    const last = used.length - 1;
    let offset = 0;
    let extremeIndex = base.from.index;
    for (let k = base.from.index; k <= last; k++) {
      const c = used[k]!;
      const d = base.kind === "low" ? c.high - lineAt(base, k) : c.low - lineAt(base, k);
      if (base.kind === "low" ? d > offset : d < offset) { offset = d; extremeIndex = k; }
    }
    const width = Math.abs(offset);
    const opposite = swings.filter(
      (s) =>
        s.kind !== base.kind &&
        s.index >= base.from.index &&
        Math.abs(s.price - (lineAt(base, s.index) + offset)) <= o.touchAtr * atrNow,
    ).length;
    if (width > 0 && width <= o.maxChannelAtr * atrNow && opposite >= 1) {
      const lineMark = trendMark(base, used);
      const upperWord = base.kind === "low" ? "upper" : "lower";
      out.channel = {
        ...lineMark,
        id: `ch-${base.kind}-${base.from.time}-${base.to.time}`,
        type: "CHANNEL",
        shape: "channel",
        side: "neutral",
        c: { time: base.from.time, price: base.from.price + offset },
        label: `${lineMark.label.replace(" TL", "")} channel`,
        reason:
          `${lineMark.label.replace(" TL", "")} parallel channel. The base line runs through ${base.touches} swing ` +
          `${base.kind === "low" ? "lows" : "highs"}, and the ${upperWord} line is drawn parallel through the ` +
          `furthest ${base.kind === "low" ? "high" : "low"} since it began (${fmtPrice(used[extremeIndex]![base.kind === "low" ? "high" : "low"])}). ` +
          `Width is about ${fmtPrice(width)}, and price has turned at the ${upperWord} line ${opposite} time${opposite === 1 ? "" : "s"}.`,
      };
    } else {
      out.notes.push("No clean channel: price has not moved between two parallel lines.");
    }
  }
  return out;
}
