import { describe, expect, it } from "vitest";
import {
  DEFAULT_INDICATOR_SETTINGS, macdSeries, mergeIndicatorSettings, validateIndicatorSettings, vwapSeries,
  type Candle,
} from "../src/index.js";

const mk = (closes: number[], start = 0, step = 900_000, volume = 10): Candle[] =>
  closes.map((close, i) => ({
    time: start + i * step, open: close, high: close + 1, low: close - 1, close, volume,
  }));

describe("MACD", () => {
  it("is zero on a flat series once seeded", () => {
    const { macd, signal, histogram } = macdSeries(mk(Array(60).fill(100)));
    expect(macd[24]).toBeNull(); // slow EMA 26 not seeded yet
    expect(macd[25]).toBeCloseTo(0);
    expect(signal[33]).toBeCloseTo(0); // 9 MACD values: 25..33
    expect(histogram[59]).toBeCloseTo(0);
  });
  it("is positive in an uptrend, histogram = macd - signal", () => {
    const closes = Array.from({ length: 80 }, (_, i) => 100 + i);
    const { macd, signal, histogram } = macdSeries(mk(closes));
    expect(macd[79]!).toBeGreaterThan(0);
    expect(histogram[79]!).toBeCloseTo(macd[79]! - signal[79]!);
  });
  it("rejects fast >= slow", () => {
    expect(() => macdSeries(mk([1, 2, 3]), 26, 12)).toThrow();
  });
  it("replay slice-only: prefix values never change when future bars arrive", () => {
    const closes = Array.from({ length: 80 }, (_, i) => 100 + Math.sin(i / 5) * 10 + i / 4);
    const full = macdSeries(mk(closes));
    const slice = macdSeries(mk(closes.slice(0, 50)));
    expect(slice.macd).toEqual(full.macd.slice(0, 50));
    expect(slice.histogram).toEqual(full.histogram.slice(0, 50));
  });
});

describe("VWAP (UTC day)", () => {
  it("volume-weights typical price within a day", () => {
    const candles: Candle[] = [
      { time: 0, open: 10, high: 12, low: 9, close: 12, volume: 100 }, // typical 11
      { time: 900_000, open: 20, high: 21, low: 18, close: 21, volume: 300 }, // typical 20
    ];
    const v = vwapSeries(candles);
    expect(v[0]).toBeCloseTo(11);
    expect(v[1]).toBeCloseTo((11 * 100 + 20 * 300) / 400);
  });
  it("resets at the UTC day boundary and is null on zero volume", () => {
    const candles: Candle[] = [
      { time: 86_400_000 - 900_000, open: 10, high: 10, low: 10, close: 10, volume: 5 },
      { time: 86_400_000, open: 50, high: 50, low: 50, close: 50, volume: 0 },
      { time: 86_400_000 + 900_000, open: 60, high: 60, low: 60, close: 60, volume: 5 },
    ];
    expect(vwapSeries(candles)).toEqual([10, null, 60]);
  });
  it("replay slice-only", () => {
    const closes = Array.from({ length: 60 }, (_, i) => 100 + i);
    expect(vwapSeries(mk(closes.slice(0, 30)))).toEqual(vwapSeries(mk(closes)).slice(0, 30));
  });
});

describe("indicator settings validation", () => {
  it("defaults on garbage, legacy booleans preserved", () => {
    expect(validateIndicatorSettings(null)).toEqual(DEFAULT_INDICATOR_SETTINGS);
    const legacy = validateIndicatorSettings({ showEma: false, showRsi: true });
    expect(legacy.showEma).toBe(false);
    expect(legacy.showRsi).toBe(true);
    expect(legacy.macdFast).toBe(12);
  });
  it("merge: new indicators win, legacy only fills gaps", () => {
    const m = mergeIndicatorSettings({
      indicators: { showEma: true, showVwap: true, showMacd: true },
      showEma: false, showRsi: true,
    })!;
    expect(m.showEma).toBe(true); // legacy must not clear EMA
    expect(m.showVwap).toBe(true);
    expect(m.showMacd).toBe(true);
    expect(m.showRsi).toBe(true); // legacy fills missing field
    expect(mergeIndicatorSettings({ showEma: false })!.showEma).toBe(false);
    expect(mergeIndicatorSettings({ style: {} })).toBeNull();
    expect(mergeIndicatorSettings(null)).toBeNull();
  });
  it("clamps periods and enforces fast < slow", () => {
    const s = validateIndicatorSettings({ emaFast: 9999, emaSlow: 5, rsiPeriod: 0, macdFast: 30, macdSlow: 26 });
    expect(s.emaFast).toBeLessThan(s.emaSlow);
    expect(s.rsiPeriod).toBe(1);
    expect(s.macdFast).toBeLessThan(s.macdSlow);
  });
});
