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

export interface VwapBandsSeries {
  vwap: (number | null)[]; upper: (number | null)[]; lower: (number | null)[];
}
/** VWAP Bands(mult): UTC-day VWAP (same anchor/typical price as
 *  vwapSeries) +/- mult * volume-weighted population standard
 *  deviation of typical price around that VWAP, accumulated within
 *  the same UTC day. Null while cumulative (positive) volume is zero.
 *  Slice-only: value i depends only on candles[0..i] of its UTC day. */
export function vwapBandsSeries(candles: readonly Candle[], mult = 1): VwapBandsSeries {
  if (!Number.isFinite(mult) || mult < 0) throw new Error("VWAP Bands mult must be >= 0");
  const n = candles.length;
  const vwap: (number | null)[] = new Array(n).fill(null);
  const upper: (number | null)[] = new Array(n).fill(null);
  const lower: (number | null)[] = new Array(n).fill(null);
  let day = -1; let pv = 0; let pv2 = 0; let vol = 0;
  for (let i = 0; i < n; i++) {
    const c = candles[i]!;
    const d = Math.floor(c.time / 86_400_000);
    if (d !== day) { day = d; pv = 0; pv2 = 0; vol = 0; }
    const typical = (c.high + c.low + c.close) / 3;
    const v = Number.isFinite(c.volume) && c.volume > 0 && Number.isFinite(typical)
      ? c.volume : 0;
    pv += typical * v;
    pv2 += typical * typical * v;
    vol += v;
    if (vol > 0) {
      const mean = pv / vol;
      // E[x^2] - E[x]^2; clamp float dust below zero.
      const variance = Math.max(0, pv2 / vol - mean * mean);
      const sd = Math.sqrt(variance);
      vwap[i] = mean;
      upper[i] = mean + mult * sd;
      lower[i] = mean - mult * sd;
    }
  }
  return { vwap, upper, lower };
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

/** ---- RSI divergence, SMC-lite, Formula (R2A additions) ------------- */

interface Pivot { index: number; price: number; kind: "high" | "low" }
/** Strict pivots: a low (high) strictly below (above) the `lookback`
 *  bars on EACH side. A pivot at i is therefore only knowable at bar
 *  i + lookback (its confirmation bar) — callers must not surface it
 *  earlier. Ties are not pivots, so plateaus yield no marker. */
function strictPivots(candles: readonly Candle[], lookback: number): Pivot[] {
  const out: Pivot[] = [];
  for (let i = lookback; i + lookback < candles.length; i++) {
    const c = candles[i]!;
    let isLow = true; let isHigh = true;
    for (let j = i - lookback; j <= i + lookback; j++) {
      if (j === i) continue;
      if (!(c.low < candles[j]!.low)) isLow = false;
      if (!(c.high > candles[j]!.high)) isHigh = false;
    }
    if (isLow) out.push({ index: i, price: c.low, kind: "low" });
    if (isHigh) out.push({ index: i, price: c.high, kind: "high" });
  }
  return out;
}
const requirePositiveInt = (v: number, what: string): void => {
  if (!Number.isInteger(v) || v < 1) throw new Error(`${what} must be an integer >= 1`);
};

export interface RsiDivergenceMarker {
  /** Pivot bar the marker is anchored to (drawing position). */
  index: number; time: number;
  type: "bullish" | "bearish";
  /** Pivot price (low for bullish, high for bearish) and RSI there. */
  price: number; rsi: number;
  priorIndex: number; priorPrice: number; priorRsi: number;
  /** First bar at which this marker is knowable: index + pivot
   *  lookback. Renderers/replay must not show it before this bar. */
  confirmedIndex: number; confirmedTime: number;
}
/** RSI divergence markers between consecutive same-kind strict price
 *  pivots (`pivotLookback` bars each side, default 5): bullish = lower
 *  pivot low with higher RSI, bearish = higher pivot high with lower
 *  RSI. No future leak beyond pivot confirmation: a marker anchored
 *  at pivot i is emitted only when the passed slice includes bar
 *  i + pivotLookback, and prefix slices return exactly the markers
 *  whose confirmedIndex lies inside the prefix, unchanged. The RSI
 *  value read at a pivot depends only on bars up to that pivot. */
export function rsiDivergenceMarkers(
  candles: readonly Candle[], period = 14, pivotLookback = 5,
): RsiDivergenceMarker[] {
  requirePositiveInt(period, "RSI period");
  requirePositiveInt(pivotLookback, "Pivot lookback");
  const rsi = rsiSeries(candles, period);
  const markers: RsiDivergenceMarker[] = [];
  let priorLow: (Pivot & { rsi: number }) | null = null;
  let priorHigh: (Pivot & { rsi: number }) | null = null;
  for (const pivot of strictPivots(candles, pivotLookback)) {
    const value = rsi[pivot.index];
    if (value == null) continue;
    const confirmedIndex = pivot.index + pivotLookback;
    if (pivot.kind === "low") {
      if (priorLow && pivot.price < priorLow.price && value > priorLow.rsi) {
        markers.push({
          index: pivot.index, time: candles[pivot.index]!.time, type: "bullish",
          price: pivot.price, rsi: value,
          priorIndex: priorLow.index, priorPrice: priorLow.price, priorRsi: priorLow.rsi,
          confirmedIndex, confirmedTime: candles[confirmedIndex]!.time,
        });
      }
      priorLow = { ...pivot, rsi: value };
    } else {
      if (priorHigh && pivot.price > priorHigh.price && value < priorHigh.rsi) {
        markers.push({
          index: pivot.index, time: candles[pivot.index]!.time, type: "bearish",
          price: pivot.price, rsi: value,
          priorIndex: priorHigh.index, priorPrice: priorHigh.price, priorRsi: priorHigh.rsi,
          confirmedIndex, confirmedTime: candles[confirmedIndex]!.time,
        });
      }
      priorHigh = { ...pivot, rsi: value };
    }
  }
  return markers;
}
export interface RsiDivergenceSeries {
  rsi: (number | null)[]; markers: RsiDivergenceMarker[];
}
/** Pane payload for the rsidiv kind: RSI line + divergence markers. */
export function rsiDivergenceSeries(
  candles: readonly Candle[], period = 14, pivotLookback = 5,
): RsiDivergenceSeries {
  return { rsi: rsiSeries(candles, period), markers: rsiDivergenceMarkers(candles, period, pivotLookback) };
}

export interface SmcSwing {
  index: number; time: number; kind: "high" | "low"; price: number;
  confirmedIndex: number; confirmedTime: number;
}
export interface SmcEvent {
  index: number; time: number;
  kind: "BOS" | "CHoCH"; direction: "bullish" | "bearish";
  /** Broken swing level and the swing it came from. */
  level: number; swingIndex: number; swingConfirmedIndex: number;
}
export interface SmcOrderBlock {
  direction: "bullish" | "bearish";
  top: number; bottom: number;
  /** Bar whose high/low form the zone, and the break bar that
   *  created it. The zone is knowable only from createdIndex. */
  startIndex: number; startTime: number;
  createdIndex: number; createdTime: number;
  /** First later bar trading back into the zone / closing through
   *  its far side, within the passed slice; null if not (yet). */
  mitigatedIndex: number | null; invalidatedIndex: number | null;
}
export interface SmcLiteResult {
  swings: SmcSwing[]; events: SmcEvent[]; orderBlocks: SmcOrderBlock[];
}
/** SMC-lite (honest lite semantics — a heuristic overlay, not proof
 *  of institutional order flow): strict swing pivots (`swing` bars
 *  each side, default 5) become usable only at their confirmation
 *  bar; a close through the latest confirmed swing high/low is a
 *  break — BOS when it continues (or first establishes) the trend,
 *  CHoCH when it breaks against it. Each swing level breaks at most
 *  once. The order-block zone for a break is the last opposite-colour
 *  candle between the broken swing and the break bar (search capped
 *  at 50 bars back); no such candle, no zone. No liquidity sweeps,
 *  fair-value gaps, premium/discount or inducement logic.
 *  Slice-safe: swings/events/zones are created only from bars up to
 *  their confirmation/creation bar and never repaint; a prefix slice
 *  returns exactly the items created inside it, with mitigated /
 *  invalidated fields filling in only once those bars are included. */
export function smcLite(candles: readonly Candle[], swing = 5): SmcLiteResult {
  requirePositiveInt(swing, "SMC swing");
  const pivots = strictPivots(candles, swing);
  const swings: SmcSwing[] = pivots.map((p) => ({
    index: p.index, time: candles[p.index]!.time, kind: p.kind, price: p.price,
    confirmedIndex: p.index + swing, confirmedTime: candles[p.index + swing]!.time,
  }));
  const confirmingAt = new Map<number, SmcSwing[]>();
  for (const s of swings) {
    const list = confirmingAt.get(s.confirmedIndex) ?? [];
    list.push(s);
    confirmingAt.set(s.confirmedIndex, list);
  }
  const events: SmcEvent[] = [];
  const orderBlocks: SmcOrderBlock[] = [];
  let lastHigh: SmcSwing | null = null;
  let lastLow: SmcSwing | null = null;
  let trend: "up" | "down" | null = null;
  for (let i = 0; i < candles.length; i++) {
    for (const s of confirmingAt.get(i) ?? []) {
      if (s.kind === "high") lastHigh = s; else lastLow = s;
    }
    const close = candles[i]!.close;
    let broken: SmcSwing | null = null;
    let direction: "bullish" | "bearish" | null = null;
    if (lastHigh && close > lastHigh.price) { broken = lastHigh; direction = "bullish"; }
    else if (lastLow && close < lastLow.price) { broken = lastLow; direction = "bearish"; }
    if (!broken || !direction) continue;
    const against = (direction === "bullish" && trend === "down")
      || (direction === "bearish" && trend === "up");
    events.push({
      index: i, time: candles[i]!.time,
      kind: against ? "CHoCH" : "BOS", direction,
      level: broken.price, swingIndex: broken.index,
      swingConfirmedIndex: broken.confirmedIndex,
    });
    trend = direction === "bullish" ? "up" : "down";
    if (direction === "bullish") lastHigh = null; else lastLow = null;
    // Order-block lite: last opposite-colour candle before the break.
    const floor = Math.max(broken.index, i - 50);
    for (let j = i - 1; j >= floor; j--) {
      const c = candles[j]!;
      const opposite = direction === "bullish" ? c.close < c.open : c.close > c.open;
      if (!opposite) continue;
      orderBlocks.push({
        direction, top: c.high, bottom: c.low,
        startIndex: j, startTime: c.time,
        createdIndex: i, createdTime: candles[i]!.time,
        mitigatedIndex: null, invalidatedIndex: null,
      });
      break;
    }
  }
  for (const zone of orderBlocks) {
    for (let i = zone.createdIndex + 1; i < candles.length; i++) {
      const c = candles[i]!;
      if (zone.mitigatedIndex === null
        && (zone.direction === "bullish" ? c.low <= zone.top : c.high >= zone.bottom)) {
        zone.mitigatedIndex = i;
      }
      if (zone.direction === "bullish" ? c.close < zone.bottom : c.close > zone.top) {
        zone.invalidatedIndex = i;
        break;
      }
    }
  }
  return { swings, events, orderBlocks };
}

/** Default formula: price-scale, so the overlay sits on the candles. */
export const DEFAULT_FORMULA_EXPRESSION = "EMA(close,20)";
export const FORMULA_EXPRESSION_MAX_LENGTH = 200;
const FORMULA_MAX_DEPTH = 32;
const FORMULA_SOURCES = ["open", "high", "low", "close", "volume"] as const;
type FormulaSource = (typeof FORMULA_SOURCES)[number];
type FormulaNode =
  | { type: "number"; value: number }
  | { type: "source"; source: FormulaSource }
  | { type: "call"; fn: "EMA" | "SMA" | "RSI"; source: FormulaSource; period: number }
  | { type: "unary"; op: "+" | "-"; arg: FormulaNode }
  | { type: "binary"; op: "+" | "-" | "*" | "/"; left: FormulaNode; right: FormulaNode };

/** Safe recursive-descent formula parser — no eval/Function, no
 *  property access, no identifiers beyond open/high/low/close/volume
 *  and EMA/SMA/RSI(source,period). Grammar: + - * / parentheses,
 *  unary +/-, decimal numbers. Anything else is a parse error. */
function parseFormula(expression: string): FormulaNode {
  if (expression.length > FORMULA_EXPRESSION_MAX_LENGTH) {
    throw new Error(`Expression exceeds ${FORMULA_EXPRESSION_MAX_LENGTH} characters`);
  }
  if (!/^[A-Za-z0-9_+\-*/(),. \t]*$/.test(expression)) {
    throw new Error("Expression contains unsupported characters");
  }
  let pos = 0;
  const peek = (): string => expression[pos] ?? "";
  const skipWs = (): void => { while (peek() === " " || peek() === "\t") pos++; };
  const fail = (msg: string): never => { throw new Error(`${msg} at position ${pos}`); };

  function parseExpr(depth: number): FormulaNode {
    let left = parseTerm(depth);
    for (;;) {
      skipWs();
      const op = peek();
      if (op !== "+" && op !== "-") return left;
      pos++;
      left = { type: "binary", op, left, right: parseTerm(depth) };
    }
  }
  function parseTerm(depth: number): FormulaNode {
    let left = parseUnary(depth);
    for (;;) {
      skipWs();
      const op = peek();
      if (op !== "*" && op !== "/") return left;
      pos++;
      left = { type: "binary", op, left, right: parseUnary(depth) };
    }
  }
  function parseUnary(depth: number): FormulaNode {
    if (depth > FORMULA_MAX_DEPTH) fail("Expression nested too deeply");
    skipWs();
    const op = peek();
    if (op === "+" || op === "-") {
      pos++;
      return { type: "unary", op, arg: parseUnary(depth + 1) };
    }
    return parsePrimary(depth);
  }
  function parseIdent(): string {
    skipWs();
    const match = /^[A-Za-z][A-Za-z0-9_]*/.exec(expression.slice(pos));
    if (!match) fail("Expected a value");
    pos += match![0].length;
    return match![0];
  }
  function parsePrimary(depth: number): FormulaNode {
    if (depth > FORMULA_MAX_DEPTH) fail("Expression nested too deeply");
    skipWs();
    const ch = peek();
    if (ch === "(") {
      pos++;
      const inner = parseExpr(depth + 1);
      skipWs();
      if (peek() !== ")") fail("Expected )");
      pos++;
      return inner;
    }
    if (/[0-9.]/.test(ch)) {
      const match = /^(?:\d+(?:\.\d+)?|\.\d+)/.exec(expression.slice(pos));
      if (!match) fail("Invalid number");
      pos += match![0].length;
      const value = Number(match![0]);
      if (!Number.isFinite(value)) fail("Invalid number");
      return { type: "number", value };
    }
    if (/[A-Za-z]/.test(ch)) {
      const ident = parseIdent();
      const upper = ident.toUpperCase();
      if (upper === "EMA" || upper === "SMA" || upper === "RSI") {
        skipWs();
        if (peek() !== "(") fail(`Expected ( after ${upper}`);
        pos++;
        const sourceName = parseIdent().toLowerCase();
        if (!(FORMULA_SOURCES as readonly string[]).includes(sourceName)) {
          fail(`${upper} source must be open/high/low/close/volume`);
        }
        skipWs();
        if (peek() !== ",") fail(`Expected , in ${upper}(source,period)`);
        pos++;
        skipWs();
        const periodMatch = /^\d+/.exec(expression.slice(pos));
        if (!periodMatch) fail(`${upper} period must be a positive integer`);
        pos += periodMatch![0].length;
        const period = Number(periodMatch![0]);
        if (!Number.isInteger(period) || period < 1 || period > 500) {
          fail(`${upper} period must be 1..500`);
        }
        skipWs();
        if (peek() !== ")") fail(`Expected ) to close ${upper}(`);
        pos++;
        return { type: "call", fn: upper, source: sourceName as FormulaSource, period };
      }
      const lower = ident.toLowerCase();
      if ((FORMULA_SOURCES as readonly string[]).includes(lower)) {
        return { type: "source", source: lower as FormulaSource };
      }
      fail(`Unknown name "${ident}"`);
    }
    return fail(ch === "" ? "Unexpected end of expression" : `Unexpected "${ch}"`);
  }

  skipWs();
  if (pos >= expression.length) fail("Expression is empty");
  const node = parseExpr(0);
  skipWs();
  if (pos < expression.length) fail(`Unexpected "${peek()}"`);
  return node;
}

/** Parse error for a formula expression, or null when it is valid.
 *  Non-strings and empty/oversized/unsupported-character input error. */
export function formulaParseError(expression: unknown): string | null {
  if (typeof expression !== "string") return "Expression must be text";
  try {
    parseFormula(expression);
    return null;
  } catch (err) {
    return err instanceof Error ? err.message : "Invalid expression";
  }
}

/** ---- Saved custom-formula library (v0.34) -------------------------
 * Named formulas the user saves, lists, applies and deletes. Every
 * entry is validated through the same safe parser (formulaParseError)
 * — no eval/Function anywhere; an invalid stored/synced formula is
 * dropped, never executed or silently rewritten. */
export interface SavedFormula {
  id: string; name: string; expression: string; createdAt: number;
}
export const MAX_SAVED_FORMULAS = 50;
export const SAVED_FORMULA_NAME_MAX = 48;

export function validateSavedFormulas(value: unknown): SavedFormula[] {
  if (!Array.isArray(value)) return [];
  const out: SavedFormula[] = []; const seen = new Set<string>();
  for (const raw of value) {
    if (out.length >= MAX_SAVED_FORMULAS) break;
    if (!raw || typeof raw !== "object") continue;
    const v = raw as Record<string, unknown>;
    if (typeof v.name !== "string" || typeof v.expression !== "string") continue;
    const name = v.name.trim().slice(0, SAVED_FORMULA_NAME_MAX);
    const expression = v.expression.trim();
    if (!name || formulaParseError(expression) !== null) continue;
    const key = name.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    out.push({
      id: typeof v.id === "string" && v.id ? v.id.slice(0, 80) : `formula-${out.length}`,
      name, expression,
      createdAt: typeof v.createdAt === "number" && Number.isFinite(v.createdAt)
        ? v.createdAt : 0,
    });
  }
  return out;
}

/** Save (or replace by name, case-insensitive) a formula. Returns the
 *  new list, or null when name/expression is invalid or the library
 *  is full with a new name — caller surfaces the refusal honestly. */
export function upsertSavedFormula(
  list: readonly SavedFormula[], name: string, expression: string,
  id: string, createdAt: number,
): SavedFormula[] | null {
  const cleanName = typeof name === "string"
    ? name.trim().slice(0, SAVED_FORMULA_NAME_MAX) : "";
  const cleanExpr = typeof expression === "string" ? expression.trim() : "";
  if (!cleanName || formulaParseError(cleanExpr) !== null) return null;
  const existing = list.findIndex(
    (f) => f.name.toLowerCase() === cleanName.toLowerCase());
  if (existing >= 0) {
    return list.map((f, i) => i === existing
      ? { ...f, name: cleanName, expression: cleanExpr } : f);
  }
  if (list.length >= MAX_SAVED_FORMULAS) return null;
  return [...list, { id, name: cleanName, expression: cleanExpr, createdAt }];
}

export function deleteSavedFormula(
  list: readonly SavedFormula[], id: string,
): SavedFormula[] {
  return list.filter((f) => f.id !== id);
}

/** Stored-expression sanitizer: trims, and falls back to the default
 *  when empty, oversized or carrying unsupported characters. A
 *  well-formed-character but unparseable expression is kept as-is so
 *  the UI can surface formulaParseError instead of silently swapping
 *  the user's formula; formulaSeries yields nulls for it. */
function sanitizeFormulaExpression(value: unknown): string {
  if (typeof value !== "string") return DEFAULT_FORMULA_EXPRESSION;
  const trimmed = value.trim();
  if (!trimmed || trimmed.length > FORMULA_EXPRESSION_MAX_LENGTH
    || !/^[A-Za-z0-9_+\-*/(),. \t]+$/.test(trimmed)) {
    return DEFAULT_FORMULA_EXPRESSION;
  }
  return trimmed;
}

function formulaSourceValues(candles: readonly Candle[], source: FormulaSource): (number | null)[] {
  return candles.map((c) => {
    const v = c[source];
    return Number.isFinite(v) ? v : null;
  });
}
/** EMA/SMA/Wilder-RSI over a value series (volume included, unlike
 *  IndicatorSource), same seeding/null rules as emaSeries/smaSeries/
 *  rsiSeries: null until seeded, and a null input breaks seeding
 *  runs (non-finite candle fields are the only null inputs). */
function formulaCallSeries(
  values: readonly (number | null)[], fn: "EMA" | "SMA" | "RSI", period: number,
): (number | null)[] {
  const n = values.length;
  const out: (number | null)[] = new Array(n).fill(null);
  if (fn === "SMA") {
    let sum = 0; let seen = 0;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      if (v == null) { sum = 0; seen = 0; continue; }
      sum += v; seen++;
      if (seen > period) sum -= values[i - period]!;
      if (seen >= period) out[i] = sum / period;
    }
    return out;
  }
  if (fn === "EMA") {
    const k = 2 / (period + 1);
    let seed = 0; let seen = 0; let ema: number | null = null;
    for (let i = 0; i < n; i++) {
      const v = values[i];
      if (v == null) { seed = 0; seen = 0; ema = null; continue; }
      if (ema === null) {
        seed += v; seen++;
        if (seen === period) { ema = seed / period; out[i] = ema; }
      } else {
        ema = v * k + ema * (1 - k);
        out[i] = ema;
      }
    }
    return out;
  }
  // Wilder RSI, seeded from the first `period` consecutive changes.
  let gain = 0; let loss = 0; let changes = 0;
  let avgGain: number | null = null; let avgLoss = 0;
  for (let i = 1; i < n; i++) {
    const prev = values[i - 1]; const v = values[i];
    if (prev == null || v == null) {
      gain = 0; loss = 0; changes = 0; avgGain = null;
      continue;
    }
    const d = v - prev;
    if (avgGain === null) {
      if (d > 0) gain += d; else loss -= d;
      changes++;
      if (changes === period) {
        avgGain = gain / period; avgLoss = loss / period;
        out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
      }
    } else {
      avgGain = (avgGain * (period - 1) + Math.max(d, 0)) / period;
      avgLoss = (avgLoss * (period - 1) + Math.max(-d, 0)) / period;
      out[i] = avgLoss === 0 ? 100 : 100 - 100 / (1 + avgGain / avgLoss);
    }
  }
  return out;
}
function evalFormulaNode(
  node: FormulaNode, candles: readonly Candle[],
  cache: Map<string, (number | null)[]>,
): (number | null)[] {
  const n = candles.length;
  switch (node.type) {
    case "number":
      return new Array(n).fill(node.value);
    case "source": {
      const key = node.source;
      if (!cache.has(key)) cache.set(key, formulaSourceValues(candles, node.source));
      return cache.get(key)!;
    }
    case "call": {
      const key = `${node.fn}(${node.source},${node.period})`;
      if (!cache.has(key)) {
        cache.set(key, formulaCallSeries(
          formulaSourceValues(candles, node.source), node.fn, node.period));
      }
      return cache.get(key)!;
    }
    case "unary": {
      const arg = evalFormulaNode(node.arg, candles, cache);
      return arg.map((v) => v == null ? null : node.op === "-" ? -v : v);
    }
    case "binary": {
      const left = evalFormulaNode(node.left, candles, cache);
      const right = evalFormulaNode(node.right, candles, cache);
      return left.map((a, i) => {
        const b = right[i];
        if (a == null || b == null) return null;
        const v = node.op === "+" ? a + b
          : node.op === "-" ? a - b
          : node.op === "*" ? a * b
          : b === 0 ? null : a / b;
        return v !== null && Number.isFinite(v) ? v : null;
      });
    }
  }
}
/** Formula overlay series. Invalid expression -> all-null series of
 *  candle length (use formulaParseError for the reason); division by
 *  zero and non-finite results are null per bar, and nulls (unseeded
 *  EMA/SMA/RSI) propagate through arithmetic. Slice-only. */
export function formulaSeries(
  candles: readonly Candle[], expression: string = DEFAULT_FORMULA_EXPRESSION,
): (number | null)[] {
  let node: FormulaNode;
  try {
    node = parseFormula(expression);
  } catch {
    return new Array(candles.length).fill(null);
  }
  return evalFormulaNode(node, candles, new Map());
}

/** ---- Indicator instances (v0.17.0 library model) --------------------
 * Indicators are added from a searchable catalog as instances, not
 * on/off switches: the catalog scales to many indicators, duplicates
 * are allowed (EMA 20 + EMA 200), and each instance carries its own
 * params/visibility/color. Legacy IndicatorSettings migrate to
 * instances and are still derived back for old sync clients. */
export type IndicatorKind = "ema" | "sma" | "bollinger" | "vwap" | "rsi" | "macd" | "atr" | "stochastic" | "adx"
  | "ichimoku" | "supertrend" | "cci" | "williams" | "obv" | "avwap" | "vrvp"
  | "vwapbands" | "rsidiv" | "smc" | "formula";
export interface IndicatorParams { period?: number; fast?: number; slow?: number; signal?: number; mult?: number; smooth?: number; source?: IndicatorSource; anchor?: number; expression?: string }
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
  { kind: "vwapbands", name: "VWAP Bands", keywords: "vwap bands deviation volume weighted utc day", pane: false, defaults: { mult: 1 } },
  { kind: "rsidiv", name: "RSI Divergence", keywords: "rsi divergence bullish bearish pivot", pane: true, defaults: { period: 14 } },
  { kind: "smc", name: "SMC (lite)", keywords: "smc smart money bos choch order block structure swing", pane: false, defaults: { period: 5 } },
  { kind: "formula", name: "Formula", keywords: "formula custom expression arithmetic script", pane: false, defaults: { expression: DEFAULT_FORMULA_EXPRESSION } },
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
  if (kind === "vwapbands") return {
    mult: typeof p.mult === "number" && Number.isFinite(p.mult)
      ? Math.min(5, Math.max(0.1, Math.round(p.mult * 10) / 10)) : d.mult!,
  };
  if (kind === "rsidiv") return { period: clampPeriod(p.period, d.period!, 100) };
  // smc reuses `period` as the swing-pivot length (bars each side).
  if (kind === "smc") return { period: clampPeriod(p.period, d.period!, 20) };
  if (kind === "formula") return { expression: sanitizeFormulaExpression(p.expression) };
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
  if (inst.kind === "vwapbands") return `VWAP Bands ${p.mult ?? 1} (UTC day)`;
  if (inst.kind === "rsidiv") return `RSI Div ${p.period ?? 14}`;
  if (inst.kind === "smc") return `SMC lite · swing ${p.period ?? 5}`;
  if (inst.kind === "formula") {
    const expr = p.expression ?? DEFAULT_FORMULA_EXPRESSION;
    return `Formula: ${expr.length > 40 ? `${expr.slice(0, 39)}…` : expr}`;
  }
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
