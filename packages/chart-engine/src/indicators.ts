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
