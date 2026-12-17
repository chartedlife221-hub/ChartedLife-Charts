import type { Candle } from "./types.js";

/** Exponential moving average of closes. Null until `period` closes exist. */
export function emaSeries(candles: readonly Candle[], period: number): (number | null)[] {
  if (period < 1) throw new Error("EMA period must be >= 1");
  const k = 2 / (period + 1);
  const out: (number | null)[] = new Array(candles.length).fill(null);
  let ema: number | null = null;
  let seed = 0;
  for (let i = 0; i < candles.length; i++) {
    const close = candles[i]!.close;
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
export function rsiSeries(candles: readonly Candle[], period = 14): (number | null)[] {
  if (period < 1) throw new Error("RSI period must be >= 1");
  const out: (number | null)[] = new Array(candles.length).fill(null);
  if (candles.length <= period) return out;
  let gain = 0;
  let loss = 0;
  for (let i = 1; i <= period; i++) {
    const d = candles[i]!.close - candles[i - 1]!.close;
    if (d > 0) gain += d;
    else loss -= d;
  }
  gain /= period;
  loss /= period;
  out[period] = loss === 0 ? 100 : 100 - 100 / (1 + gain / loss);
  for (let i = period + 1; i < candles.length; i++) {
    const d = candles[i]!.close - candles[i - 1]!.close;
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
export function macdSeries(candles: readonly Candle[], fast = 12, slow = 26, signalPeriod = 9): MacdSeries {
  if (fast < 1 || slow <= fast || signalPeriod < 1) throw new Error("MACD needs 1 <= fast < slow, signal >= 1");
  const fastEma = emaSeries(candles, fast);
  const slowEma = emaSeries(candles, slow);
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
