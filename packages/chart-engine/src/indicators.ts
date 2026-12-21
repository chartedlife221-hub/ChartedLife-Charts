import type { Candle } from "./types.js";

/** Price source an indicator reads per candle (v0.23 settings depth). */
export type IndicatorSource = "open" | "high" | "low" | "close" | "hl2" | "hlc3";
export const INDICATOR_SOURCES: readonly IndicatorSource[] =
  ["close", "open", "high", "low", "hl2", "hlc3"];
export function sourceValue(c: Candle, source: IndicatorSource = "close"): number {
  switch (source) {
    case "open": return c.open;
    case "high": return c.high;
    case "low": return c.low;
    case "hl2": return (c.high + c.low) / 2;
    case "hlc3": return (c.high + c.low + c.close) / 3;
    default: return c.close;
  }
}
const validSource = (v: unknown): IndicatorSource =>
  typeof v === "string" && (INDICATOR_SOURCES as readonly string[]).includes(v)
    ? (v as IndicatorSource) : "close";

/** Exponential moving average of closes. Null until `period` closes exist. */
export function emaSeries(candles: readonly Candle[], period: number, source: IndicatorSource = "close"): (number | null)[] {
  if (period < 1) throw new Error("EMA period must be >= 1");
  const k = 2 / (period + 1);
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let ema: number | null = null;
  let seed = 0;
  for (let i = 0; i < candles.length; i++) {
    const close = sourceValue(candles[i]!, source);
    if (ema === null) {
      seed += close;
      if (i === period - 1) {
        ema = seed / period;
        out[i] = ema;
      }
    } else {
      ema = close * k + ema * (1 - k);
      out[i] = ema;
    }
  }
  return out;
}

/** Wilder RSI. Null until `period` changes exist. */
export function rsiSeries(candles: readonly Candle[], period = 14, source: IndicatorSource = "close"): (number | null)[] {
  if (period < 1) throw new Error("RSI period must be >= 1");
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = sourceValue(candles[i]!, source) - sourceValue(candles[i - 1]!, source);
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = period + 1; i < candles.length; i++) {
    const d = sourceValue(candles[i]!, source) - sourceValue(candles[i - 1]!, source);
    gain = (gain * (period - 1) + Math.max(d, 0)) / period;
    loss = (loss * (period - 1) + Math.max(-d, 0)) / period;
    out[i] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  }
  return out;
}

/** Wilder ATR. Null until `period` true ranges exist. */
export function atrSeries(candles: readonly Candle[], period = 14): (number | null)[] {
  if (period < 1) throw new Error("ATR period must be >= 1");
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;
  const tr = (i: number): number => {
    const c = candles[i]!;
    const prevClose = candles[i - 1]!.close;
    return Math.max(c.high - c.low, Math.abs(c.high - prevClose), Math.abs(c.low - prevClose));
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


/** Simple moving average of closes. Null until `period` closes exist. */
export function smaSeries(candles: readonly Candle[], period: number, source: IndicatorSource = "close"): (number | null)[] {
  if (period < 1) throw new Error("SMA period must be >= 1");
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let sum = 0;
  for (let i = 0; i < candles.length; i++) {
    sum += sourceValue(candles[i]!, source);
    if (i >= period) sum -= sourceValue(candles[i - period]!, source);
    if (i >= period - 1) out[i] = sum / period;
  }
  return out;
}

export interface BollingerSeries {
  upper: (number | null)[]; middle: (number | null)[]; lower: (number | null)[];
}
/** Bollinger Bands(period, mult): SMA +/- mult * population stdev. */
export function bollingerSeries(candles: readonly Candle[], period = 20, mult = 2, source: IndicatorSource = "close"): BollingerSeries {
  if (period < 1 || !(mult > 0)) throw new Error("Bollinger needs period >= 1, mult > 0");
  const middle = smaSeries(candles, period, source);
  const upper: (number | null)[] = new Array(candles.length).fill(null);
  const lower: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = period - 1; i < candles.length; i++) {
    const m = middle[i]!;
    let sq = 0;
    for (let j = i - period + 1; j <= i; j++) sq += (sourceValue(candles[j]!, source) - m) ** 2;
    const sd = Math.sqrt(sq / period);
    upper[i] = m + mult * sd;
    lower[i] = m - mult * sd;
  }
  return { upper, middle, lower };
}

export interface StochasticSeries { k: (number | null)[]; d: (number | null)[] }
/** Stochastic %K(period) with %D = SMA(%K, smooth). Flat range -> 50. */
export function stochasticSeries(candles: readonly Candle[], period = 14, smooth = 3): StochasticSeries {
  if (period < 1 || smooth < 1) throw new Error("Stochastic needs period/smooth >= 1");
  const k: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = period - 1; i < candles.length; i++) {
    let hi = -Infinity; let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      hi = Math.max(hi, candles[j]!.high);
      lo = Math.min(lo, candles[j]!.low);
    }
    k[i] = hi === lo ? 50 : ((candles[i]!.close - lo) / (hi - lo)) * 100;
  }
  const d: (number | null)[] = new Array(candles.length).fill(null);
  let sum = 0; let seen = 0;
  for (let i = 0; i < k.length; i++) {
    if (k[i] == null) continue;
    sum += k[i]!; seen++;
    if (seen > smooth) sum -= k[i - smooth]!;
    if (seen >= smooth) d[i] = sum / smooth;
  }
  return { k, d };
}

export interface AdxSeries {
  adx: (number | null)[]; plusDi: (number | null)[]; minusDi: (number | null)[];
}
/** Wilder ADX(period) with +DI/-DI. Null until enough bars to seed. */
export function adxSeries(candles: readonly Candle[], period = 14): AdxSeries {
  if (period < 1) throw new Error("ADX period must be >= 1");
  const n = candles.length;
  const adx: (number | null)[] = new Array(n).fill(null);
  const plusDi: (number | null)[] = new Array(n).fill(null);
  const minusDi: (number | null)[] = new Array(n).fill(null);
  if (n <= period) return { adx, plusDi, minusDi };
  let trSum = 0; let plusSum = 0; let minusSum = 0;
  const dx: (number | null)[] = new Array(n).fill(null);
  for (let i = 1; i < n; i++) {
    const c = candles[i]!; const prev = candles[i - 1]!;
    const up = c.high - prev.high;
    const down = prev.low - c.low;
    const plusDm = up > down && up > 0 ? up : 0;
    const minusDm = down > up && down > 0 ? down : 0;
    const tr = Math.max(c.high - c.low, Math.abs(c.high - prev.close), Math.abs(c.low - prev.close));
    if (i <= period) { trSum += tr; plusSum += plusDm; minusSum += minusDm; }
    else {
      trSum = trSum - trSum / period + tr;
      plusSum = plusSum - plusSum / period + plusDm;
      minusSum = minusSum - minusSum / period + minusDm;
    }
    if (i >= period && trSum > 0) {
      const pDi = (plusSum / trSum) * 100;
      const mDi = (minusSum / trSum) * 100;
      plusDi[i] = pDi; minusDi[i] = mDi;
      const denom = pDi + mDi;
      dx[i] = denom === 0 ? 0 : (Math.abs(pDi - mDi) / denom) * 100;
    }
  }
  let seed = 0; let seen = 0; let value: number | null = null;
  for (let i = 0; i < n; i++) {
    if (dx[i] == null) continue;
    if (value === null) {
      seed += dx[i]!; seen++;
      if (seen === period) { value = seed / period; adx[i] = value; }
    } else {
      value = (value * (period - 1) + dx[i]!) / period;
      adx[i] = value;
    }
  }
  return { adx, plusDi, minusDi };
}

export interface IndicatorSettings {
  showEma: boolean; emaFast: number; emaSlow: number;
  showRsi: boolean; rsiPeriod: number;
  showMacd: boolean; macdFast: number; macdSlow: number; macdSignal: number;
  showVwap: boolean;
}
export const DEFAULT_INDICATOR_SETTINGS: IndicatorSettings = {
  showEma: true, emaFast: 20, emaSlow: 50,
  showRsi: false, rsiPeriod: 14,
  showMacd: false, macdFast: 12, macdSlow: 26, macdSignal: 9,
  showVwap: false,
};
const clampPeriod = (v: unknown, fallback: number, max = 200): number =>
  typeof v === "number" && Number.isFinite(v)
    ? Math.min(max, Math.max(1, Math.round(v))) : fallback;
/** Untrusted stored/synced settings -> safe settings, per-field fallback.
 *  Legacy {showEma, showRsi} objects keep working (additive sync). */
export function validateIndicatorSettings(value: unknown): IndicatorSettings {
  const d = DEFAULT_INDICATOR_SETTINGS;
  if (!value || typeof value !== "object") return { ...d };
  const v = value as Record<string, unknown>;
  const bool = (k: string, fb: boolean) => typeof v[k] === "boolean" ? v[k] as boolean : fb;
  let emaFast = clampPeriod(v.emaFast, d.emaFast);
  let emaSlow = clampPeriod(v.emaSlow, d.emaSlow);
  if (emaFast >= emaSlow) { emaFast = Math.min(emaFast, emaSlow - 1 || 1); if (emaFast >= emaSlow) emaSlow = emaFast + 1; }
  let macdFast = clampPeriod(v.macdFast, d.macdFast, 100);
  let macdSlow = clampPeriod(v.macdSlow, d.macdSlow, 200);
  if (macdFast >= macdSlow) { macdFast = Math.min(macdFast, macdSlow - 1 || 1); if (macdFast >= macdSlow) macdSlow = macdFast + 1; }
  return {
    showEma: bool("showEma", d.showEma), emaFast, emaSlow,
    showRsi: bool("showRsi", d.showRsi), rsiPeriod: clampPeriod(v.rsiPeriod, d.rsiPeriod, 100),
    showMacd: bool("showMacd", d.showMacd), macdFast, macdSlow,
    macdSignal: clampPeriod(v.macdSignal, d.macdSignal, 100),
    showVwap: bool("showVwap", d.showVwap),
  };
}

/** Merge synced settings: new `indicators` object wins per-field, legacy
 *  top-level showEma/showRsi (written by older clients) only fill fields
 *  the new object lacks — never override it. Returns null when the
 *  settings carry no indicator information at all. */
export function mergeIndicatorSettings(settings: unknown): IndicatorSettings | null {
  if (!settings || typeof settings !== "object") return null;
  const st = settings as Record<string, unknown>;
  const ind = st.indicators && typeof st.indicators === "object"
    ? st.indicators as Record<string, unknown> : null;
  const legacyEma = typeof st.showEma === "boolean" ? st.showEma : undefined;
  const legacyRsi = typeof st.showRsi === "boolean" ? st.showRsi : undefined;
  if (!ind && legacyEma === undefined && legacyRsi === undefined) return null;
  return validateIndicatorSettings({
    ...(legacyEma !== undefined ? { showEma: legacyEma } : {}),
    ...(legacyRsi !== undefined ? { showRsi: legacyRsi } : {}),
    ...(ind ?? {}),
  });
}

export interface MacdSeries {
  macd: (number | null)[]; signal: (number | null)[]; histogram: (number | null)[];
}
/** MACD(fast, slow, signal): EMA difference, EMA of MACD, difference.
 *  Null until each stage has enough closes. Slice-only by construction:
 *  value i depends only on candles[0..i], so replay cannot leak. */
export function macdSeries(candles: readonly Candle[], fast = 12, slow = 26, signalPeriod = 9, source: IndicatorSource = "close"): MacdSeries {
  if (fast < 1 || slow <= fast || signalPeriod < 1) throw new Error("MACD needs 1 <= fast < slow, signal >= 1");
  const fastEma = emaSeries(candles, fast, source);
  const slowEma = emaSeries(candles, slow, source);
  const macd: (number | null)[] = candles.map((_, i) =>
    fastEma[i] != null && slowEma[i] != null ? fastEma[i]! - slowEma[i]! : null);
  const signal: (number | null)[] = new Array(candles.length).fill(null);
  const k = 2 / (signalPeriod + 1);
  let seed = 0; let seen = 0; let sig: number | null = null;
  for (let i = 0; i < macd.length; i++) {
    const m = macd[i]; if (m == null) continue;
    if (sig === null) {
      seed += m; seen++;
      if (seen === signalPeriod) { sig = seed / signalPeriod; signal[i] = sig; }
    } else { sig = m * k + sig * (1 - k); signal[i] = sig; }
  }
  const histogram = macd.map((m, i) => m != null && signal[i] != null ? m - signal[i]! : null);
  return { macd, signal, histogram };
}

/** Daily-anchored VWAP: cumulative typical-price x volume, resetting at
 *  each UTC day boundary. Label honestly as "VWAP (UTC day)" — crypto and
 *  the GOLD perp trade 24/7, so there is no exchange session to anchor to.
 *  Null when cumulative volume is zero. Slice-only (replay-safe). */
export function vwapSeries(candles: readonly Candle[]): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let day = -1; let pv = 0; let vol = 0;
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i]!;
    const d = Math.floor(c.time / 86_400_000);
    if (d !== day) { day = d; pv = 0; vol = 0; }
    pv += ((c.high + c.low + c.close) / 3) * c.volume;
    vol += c.volume;
    out[i] = vol > 0 ? pv / vol : null;
  }
  return out;
}

export interface IchimokuSeries {
  tenkan: (number | null)[]; kijun: (number | null)[];
  senkouA: (number | null)[]; senkouB: (number | null)[];
  chikou: (number | null)[];
}
/** Ichimoku Cloud (tenkan 9, kijun 26, senkouB 52, displacement 26).
 *  Senkou spans are plotted displaced +kijun bars; chikou is close
 *  displaced -kijun bars. Slice-only: senkou at i reads candles up to
 *  i-kijun, so replay never leaks future bars. */
export function ichimokuSeries(
  candles: readonly Candle[], tenkanP = 9, kijunP = 26, senkouBP = 52,
): IchimokuSeries {
  if (tenkanP < 1 || kijunP < 1 || senkouBP < 1) throw new Error("Ichimoku periods >= 1");
  const n = candles.length;
  const mid = (i: number, period: number): number | null => {
    if (i < period - 1) return null;
    let hi = -Infinity; let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      hi = Math.max(hi, candles[j]!.high);
      lo = Math.min(lo, candles[j]!.low);
    }
    return (hi + lo) / 2;
  };
  const tenkan = candles.map((_, i) => mid(i, tenkanP));
  const kijun = candles.map((_, i) => mid(i, kijunP));
  const senkouA: (number | null)[] = new Array(n).fill(null);
  const senkouB: (number | null)[] = new Array(n).fill(null);
  const chikou: (number | null)[] = new Array(n).fill(null);
  for (let i = 0; i < n; i++) {
    const src = i - kijunP;
    if (src >= 0) {
      if (tenkan[src] != null && kijun[src] != null) {
        senkouA[i] = (tenkan[src]! + kijun[src]!) / 2;
      }
      senkouB[i] = mid(src, senkouBP);
    }
    if (i + kijunP < n) chikou[i] = candles[i + kijunP]!.close;
  }
  // Chikou as defined plots today's close kijun bars back; in slice
  // terms value at i is known only at i+kijun, so for replay honesty
  // the caller passes the visible slice and the tail stays null.
  return { tenkan, kijun, senkouA, senkouB, chikou };
}

export interface SupertrendSeries {
  line: (number | null)[]; direction: (1 | -1 | null)[];
}
/** Supertrend(period, mult): ATR bands around hl2, ratcheting with
 *  trend direction. Line = lower band in uptrend, upper in downtrend. */
export function supertrendSeries(
  candles: readonly Candle[], period = 10, mult = 3,
): SupertrendSeries {
  if (period < 1 || !(mult > 0)) throw new Error("Supertrend needs period >= 1, mult > 0");
  const n = candles.length;
  const atr = atrSeries(candles, period);
  const line: (number | null)[] = new Array(n).fill(null);
  const direction: (1 | -1 | null)[] = new Array(n).fill(null);
  let upper = NaN; let lower = NaN; let dir: 1 | -1 = 1;
  for (let i = 0; i < n; i++) {
    const a = atr[i];
    if (a == null) continue;
    const c = candles[i]!;
    const hl2 = (c.high + c.low) / 2;
    const basicUpper = hl2 + mult * a;
    const basicLower = hl2 - mult * a;
    const prevClose = i > 0 ? candles[i - 1]!.close : c.close;
    upper = Number.isNaN(upper) || basicUpper < upper || prevClose > upper
      ? basicUpper : upper;
    lower = Number.isNaN(lower) || basicLower > lower || prevClose < lower
      ? basicLower : lower;
    if (dir === 1 && c.close < lower) dir = -1;
    else if (dir === -1 && c.close > upper) dir = 1;
    direction[i] = dir;
    line[i] = dir === 1 ? lower : upper;
  }
  return { line, direction };
}

/** CCI(period): (typical - SMA typical) / (0.015 * mean deviation). */
export function cciSeries(candles: readonly Candle[], period = 20): (number | null)[] {
  if (period < 1) throw new Error("CCI period must be >= 1");
  const tp = candles.map((c) => (c.high + c.low + c.close) / 3);
  const out: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = period - 1; i < candles.length; i++) {
    let sum = 0;
    for (let j = i - period + 1; j <= i; j++) sum += tp[j]!;
    const mean = sum / period;
    let dev = 0;
    for (let j = i - period + 1; j <= i; j++) dev += Math.abs(tp[j]! - mean);
    const md = dev / period;
    out[i] = md === 0 ? 0 : (tp[i]! - mean) / (0.015 * md);
  }
  return out;
}

/** Williams %R(period): -100..0, flat range -> -50. */
export function williamsRSeries(candles: readonly Candle[], period = 14): (number | null)[] {
  if (period < 1) throw new Error("Williams %R period must be >= 1");
  const out: (number | null)[] = new Array(candles.length).fill(null);
  for (let i = period - 1; i < candles.length; i++) {
    let hi = -Infinity; let lo = Infinity;
    for (let j = i - period + 1; j <= i; j++) {
      hi = Math.max(hi, candles[j]!.high);
      lo = Math.min(lo, candles[j]!.low);
    }
    out[i] = hi === lo ? -50 : ((hi - candles[i]!.close) / (hi - lo)) * -100;
  }
  return out;
}

/** OBV: cumulative signed volume (close up +, down -, flat 0). */
export function obvSeries(candles: readonly Candle[]): (number | null)[] {
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let obv = 0;
  for (let i = 0; i < candles.length; i++) {
    if (i > 0) {
      const d = candles[i]!.close - candles[i - 1]!.close;
      obv += d > 0 ? candles[i]!.volume : d < 0 ? -candles[i]!.volume : 0;
    }
    out[i] = obv;
  }
  return out;
}

/** ---- Indicator instances (v0.17.0 library model) --------------------
 * Indicators are added from a searchable catalog as instances, not
 * on/off switches: the catalog scales to many indicators, duplicates
 * are allowed (EMA 20 + EMA 200), and each instance carries its own
 * params/visibility/color. Legacy IndicatorSettings migrate to
 * instances and are still derived back for old sync clients. */
export type IndicatorKind = "ema" | "sma" | "bollinger" | "vwap" | "rsi" | "macd" | "atr" | "stochastic" | "adx"
  | "ichimoku" | "supertrend" | "cci" | "williams" | "obv" | "avwap" | "vrvp";
export interface IndicatorParams { period?: number; fast?: number; slow?: number; signal?: number; mult?: number; smooth?: number; source?: IndicatorSource; anchor?: number }
export interface IndicatorInstance {
  id: string; kind: IndicatorKind; visible: boolean;
  params: IndicatorParams; color: string;
}
export interface IndicatorCatalogEntry {
  kind: IndicatorKind; name: string; keywords: string; pane: boolean;
  defaults: IndicatorParams;
}
/** Registry: adding an indicator = one entry here + its series/render. */
export const INDICATOR_CATALOG: readonly IndicatorCatalogEntry[] = [
  { kind: "ema", name: "EMA", keywords: "exponential moving average trend", pane: false, defaults: { period: 20, source: "close" } },
  { kind: "vwap", name: "VWAP", keywords: "volume weighted average price utc day", pane: false, defaults: {} },
  { kind: "rsi", name: "RSI", keywords: "relative strength index momentum", pane: true, defaults: { period: 14, source: "close" } },
  { kind: "macd", name: "MACD", keywords: "moving average convergence divergence histogram", pane: true, defaults: { fast: 12, slow: 26, signal: 9, source: "close" } },
  { kind: "sma", name: "SMA", keywords: "simple moving average trend", pane: false, defaults: { period: 20, source: "close" } },
  { kind: "bollinger", name: "Bollinger Bands", keywords: "bollinger bands volatility bb", pane: false, defaults: { period: 20, mult: 2, source: "close" } },
  { kind: "atr", name: "ATR", keywords: "average true range volatility", pane: true, defaults: { period: 14 } },
  { kind: "stochastic", name: "Stochastic", keywords: "stochastic oscillator momentum stoch", pane: true, defaults: { period: 14, smooth: 3 } },
  { kind: "adx", name: "ADX", keywords: "average directional index trend strength di", pane: true, defaults: { period: 14 } },
  { kind: "ichimoku", name: "Ichimoku Cloud", keywords: "ichimoku cloud tenkan kijun senkou chikou", pane: false, defaults: { fast: 9, slow: 26, signal: 52 } },
  { kind: "supertrend", name: "Supertrend", keywords: "supertrend atr trend bands", pane: false, defaults: { period: 10, mult: 3 } },
  { kind: "cci", name: "CCI", keywords: "commodity channel index cci momentum", pane: true, defaults: { period: 20 } },
  { kind: "williams", name: "Williams %R", keywords: "williams percent r momentum overbought oversold", pane: true, defaults: { period: 14 } },
  { kind: "obv", name: "OBV", keywords: "on balance volume obv volume flow", pane: true, defaults: {} },
  { kind: "avwap", name: "Anchored VWAP", keywords: "anchored vwap avwap volume weighted anchor", pane: false, defaults: {} },
  { kind: "vrvp", name: "Volume Profile (visible)", keywords: "volume profile vrvp poc vah val value area", pane: false, defaults: { period: 24 } },
];
export const MAX_INDICATOR_INSTANCES = 12;
/** Pane instances (RSI/MACD) stack, capped so the price pane survives. */
export const MAX_INDICATOR_PANES = 3;
const INSTANCE_COLORS = ["#5aa7e8", "#c9a24b", "#b388d9", "#26a69a", "#ef5350", "#ff9800", "#42a5f5", "#ab47bc"];
const catalogEntry = (kind: IndicatorKind) => INDICATOR_CATALOG.find((e) => e.kind === kind)!;
export const isPaneKind = (kind: IndicatorKind): boolean => catalogEntry(kind).pane;

export function searchIndicatorCatalog(query: string): IndicatorCatalogEntry[] {
  const q = query.trim().toLowerCase();
  if (!q) return [...INDICATOR_CATALOG];
  return INDICATOR_CATALOG.filter((e) =>
    e.name.toLowerCase().includes(q) || e.keywords.includes(q));
}

function sanitizeParams(kind: IndicatorKind, raw: unknown): IndicatorParams {
  const p = raw && typeof raw === "object" ? raw as Record<string, unknown> : {};
  const d = catalogEntry(kind).defaults;
  if (kind === "ema" || kind === "sma") return { period: clampPeriod(p.period, d.period!, 500), source: validSource(p.source) };
  if (kind === "bollinger") return {
    period: clampPeriod(p.period, d.period!, 200), source: validSource(p.source),
    mult: typeof p.mult === "number" && Number.isFinite(p.mult)
      ? Math.min(5, Math.max(0.1, Math.round(p.mult * 10) / 10)) : d.mult!,
  };
  if (kind === "stochastic") return {
    period: clampPeriod(p.period, d.period!, 100),
    smooth: clampPeriod(p.smooth, d.smooth!, 20),
  };
  if (kind === "rsi") return { period: clampPeriod(p.period, d.period!, 100), source: validSource(p.source) };
  if (kind === "atr" || kind === "adx" || kind === "cci" || kind === "williams") {
    return { period: clampPeriod(p.period, d.period!, 100) };
  }
  if (kind === "supertrend") return {
    period: clampPeriod(p.period, d.period!, 100),
    mult: typeof p.mult === "number" && Number.isFinite(p.mult)
      ? Math.min(10, Math.max(0.5, Math.round(p.mult * 10) / 10)) : d.mult!,
  };
  if (kind === "ichimoku") return {
    fast: clampPeriod(p.fast, d.fast!, 100),
    slow: clampPeriod(p.slow, d.slow!, 200),
    signal: clampPeriod(p.signal, d.signal!, 300),
  };
  if (kind === "obv") return {};
  if (kind === "avwap") return typeof p.anchor === "number" && Number.isFinite(p.anchor) && p.anchor > 0 ? { anchor: p.anchor } : {};
  if (kind === "vrvp") return { period: clampPeriod(p.period, d.period!, 64) };
  if (kind === "macd") {
    let fast = clampPeriod(p.fast, d.fast!, 100);
    let slow = clampPeriod(p.slow, d.slow!, 200);
    if (fast >= slow) { fast = Math.min(fast, slow - 1 || 1); if (fast >= slow) slow = fast + 1; }
    return { fast, slow, signal: clampPeriod(p.signal, d.signal!, 100), source: validSource(p.source) };
  }
  return {};
}

/** Untrusted stored/synced instances -> safe list. Returns null when the
 *  value is not an array at all (caller falls back to legacy migration);
 *  an empty array is valid (user removed everything — never resurrect). */
export function validateIndicatorInstances(value: unknown): IndicatorInstance[] | null {
  if (!Array.isArray(value)) return null;
  const out: IndicatorInstance[] = [];
  const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= MAX_INDICATOR_INSTANCES) break;
    if (!raw || typeof raw !== "object") continue;
    const v = raw as Record<string, unknown>;
    const kind = v.kind as IndicatorKind;
    if (!INDICATOR_CATALOG.some((e) => e.kind === kind)) continue;
    const id = typeof v.id === "string" && v.id.trim() ? v.id.slice(0, 80) : `${kind}-${out.length + 1}`;
    if (seen.has(id)) continue;
    seen.add(id);
    out.push({
      id, kind,
      visible: typeof v.visible === "boolean" ? v.visible : true,
      params: sanitizeParams(kind, v.params),
      color: typeof v.color === "string" && /^#[0-9a-fA-F]{6}$/.test(v.color)
        ? v.color : INSTANCE_COLORS[out.length % INSTANCE_COLORS.length]!,
    });
  }
  return out;
}

export function createIndicatorInstance(
  kind: IndicatorKind, id: string, existing: readonly IndicatorInstance[] = [],
): IndicatorInstance {
  const sameKind = existing.filter((i) => i.kind === kind).length;
  return {
    id, kind, visible: true,
    params: { ...catalogEntry(kind).defaults },
    color: kind === "vwap" ? "#b388d9"
      : INSTANCE_COLORS[(existing.length + sameKind) % INSTANCE_COLORS.length]!,
  };
}

/** Add respects total + pane caps; returns the original list when capped
 *  (UI surfaces the limit instead of silently dropping). */
export function addIndicatorInstance(
  list: readonly IndicatorInstance[], kind: IndicatorKind, id: string,
): IndicatorInstance[] {
  if (list.length >= MAX_INDICATOR_INSTANCES) return [...list];
  if (isPaneKind(kind) &&
      list.filter((i) => i.visible && isPaneKind(i.kind)).length >= MAX_INDICATOR_PANES) {
    return [...list];
  }
  return [...list, createIndicatorInstance(kind, id, list)];
}
/** Reset one instance's params to catalog defaults (v0.23 settings). */
export function resetIndicatorParams(
  list: readonly IndicatorInstance[], id: string,
): IndicatorInstance[] {
  return list.map((i) => i.id !== id ? i
    : { ...i, params: sanitizeParams(i.kind, { ...catalogEntry(i.kind).defaults }) });
}
export function removeIndicatorInstance(
  list: readonly IndicatorInstance[], id: string,
): IndicatorInstance[] {
  return list.filter((i) => i.id !== id);
}
export function patchIndicatorInstance(
  list: readonly IndicatorInstance[], id: string,
  patch: { visible?: boolean; params?: IndicatorParams },
): IndicatorInstance[] {
  return list.map((i) => i.id !== id ? i : {
    ...i,
    visible: patch.visible ?? i.visible,
    params: sanitizeParams(i.kind, { ...i.params, ...(patch.params ?? {}) }),
  });
}
export function indicatorInstanceLabel(inst: IndicatorInstance): string {
  const p = inst.params;
  const src = p.source && p.source !== "close" ? ` · ${p.source}` : "";
  if (inst.kind === "ema") return `EMA ${p.period}${src}`;
  if (inst.kind === "sma") return `SMA ${p.period}${src}`;
  if (inst.kind === "bollinger") return `BB ${p.period},${p.mult}${src}`;
  if (inst.kind === "vwap") return "VWAP (UTC day)";
  if (inst.kind === "rsi") return `RSI ${p.period}${src}`;
  if (inst.kind === "atr") return `ATR ${p.period}`;
  if (inst.kind === "stochastic") return `Stoch ${p.period},${p.smooth}`;
  if (inst.kind === "adx") return `ADX ${p.period}`;
  if (inst.kind === "ichimoku") return `Ichimoku ${p.fast},${p.slow},${p.signal}`;
  if (inst.kind === "supertrend") return `Supertrend ${p.period},${p.mult}`;
  if (inst.kind === "cci") return `CCI ${p.period}`;
  if (inst.kind === "williams") return `Williams %R ${p.period}`;
  if (inst.kind === "obv") return "OBV";
  if (inst.kind === "avwap") return "Anchored VWAP";
  if (inst.kind === "vrvp") return `Volume Profile ${p.period ?? 24}`;
  return `MACD ${p.fast},${p.slow},${p.signal}${src}`;
}

/** Legacy on/off settings -> instances, preserving exactly what was on
 *  (EMA fast+slow become two EMA instances with their legacy colors). */
export function migrateIndicatorSettings(s: IndicatorSettings): IndicatorInstance[] {
  const out: IndicatorInstance[] = [];
  if (s.showEma) {
    out.push({ id: "ema-fast", kind: "ema", visible: true, params: { period: s.emaFast }, color: "#5aa7e8" });
    out.push({ id: "ema-slow", kind: "ema", visible: true, params: { period: s.emaSlow }, color: "#c9a24b" });
  }
  if (s.showVwap) out.push({ id: "vwap", kind: "vwap", visible: true, params: {}, color: "#b388d9" });
  if (s.showRsi) out.push({ id: "rsi", kind: "rsi", visible: true, params: { period: s.rsiPeriod }, color: "#ffb74d" });
  if (s.showMacd) out.push({ id: "macd", kind: "macd", visible: true, params: { fast: s.macdFast, slow: s.macdSlow, signal: s.macdSignal }, color: "#5aa7e8" });
  return out;
}

/** Instances -> legacy settings, still written to sync/storage so old
 *  clients keep a sane (first-instance) view instead of breaking. */
export function instancesToLegacySettings(list: readonly IndicatorInstance[]): IndicatorSettings {
  const vis = list.filter((i) => i.visible);
  const emas = vis.filter((i) => i.kind === "ema");
  const rsi = vis.find((i) => i.kind === "rsi");
  const macd = vis.find((i) => i.kind === "macd");
  const d = DEFAULT_INDICATOR_SETTINGS;
  return validateIndicatorSettings({
    showEma: emas.length > 0,
    emaFast: emas[0]?.params.period ?? d.emaFast,
    emaSlow: emas[1]?.params.period ?? Math.max(d.emaSlow, (emas[0]?.params.period ?? d.emaFast) + 1),
    showRsi: !!rsi, rsiPeriod: rsi?.params.period ?? d.rsiPeriod,
    showMacd: !!macd,
    macdFast: macd?.params.fast ?? d.macdFast,
    macdSlow: macd?.params.slow ?? d.macdSlow,
    macdSignal: macd?.params.signal ?? d.macdSignal,
    showVwap: vis.some((i) => i.kind === "vwap"),
  });
}

/** Synced settings -> instances: additive `indicatorInstances` wins;
 *  older clients' legacy settings migrate; null = no indicator info. */
export function mergeIndicatorInstances(settings: unknown): IndicatorInstance[] | null {
  if (!settings || typeof settings !== "object") return null;
  const st = settings as Record<string, unknown>;
  const instances = validateIndicatorInstances(st.indicatorInstances);
  if (instances) return instances;
  const legacy = mergeIndicatorSettings(settings);
  return legacy ? migrateIndicatorSettings(legacy) : null;
}
