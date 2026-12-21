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

import {
  addIndicatorInstance, indicatorInstanceLabel, instancesToLegacySettings,
  mergeIndicatorInstances, migrateIndicatorSettings, patchIndicatorInstance,
  removeIndicatorInstance, searchIndicatorCatalog, validateIndicatorInstances,
} from "../src/index.js";

describe("indicator instances (v0.17.0 library)", () => {
  it("migrates legacy settings preserving what was on", () => {
    const list = migrateIndicatorSettings({
      showEma: true, emaFast: 9, emaSlow: 21, showRsi: true, rsiPeriod: 7,
      showMacd: false, macdFast: 12, macdSlow: 26, macdSignal: 9, showVwap: true,
    });
    expect(list.map(indicatorInstanceLabel)).toEqual(["EMA 9", "EMA 21", "VWAP (UTC day)", "RSI 7"]);
    expect(migrateIndicatorSettings({ ...DEFAULT_INDICATOR_SETTINGS, showEma: false })).toEqual([]);
  });
  it("search filters catalog by name and keyword", () => {
    expect(searchIndicatorCatalog("").length).toBe(14); // v0.28 catalog
    expect(searchIndicatorCatalog("ema").map((e) => e.kind)).toEqual(["ema"]);
    expect(searchIndicatorCatalog("momentum").map((e) => e.kind))
      .toEqual(["rsi", "stochastic", "cci", "williams"]);
    expect(searchIndicatorCatalog("zzz")).toEqual([]);
  });
  it("add allows duplicates, remove/patch work, caps hold", () => {
    let list = addIndicatorInstance([], "ema", "a");
    list = addIndicatorInstance(list, "ema", "b");
    list = patchIndicatorInstance(list, "b", { params: { period: 200 } });
    expect(list.map(indicatorInstanceLabel)).toEqual(["EMA 20", "EMA 200"]);
    list = patchIndicatorInstance(list, "a", { visible: false });
    expect(list[0]!.visible).toBe(false);
    expect(removeIndicatorInstance(list, "a").map((i) => i.id)).toEqual(["b"]);
    let panes = addIndicatorInstance([], "rsi", "r1");
    panes = addIndicatorInstance(panes, "rsi", "r2");
    panes = addIndicatorInstance(panes, "macd", "m1");
    expect(addIndicatorInstance(panes, "macd", "m2").length).toBe(3); // pane cap
  });
  it("validation clamps, dedupes, drops garbage; empty stays empty", () => {
    expect(validateIndicatorInstances("nope")).toBeNull();
    expect(validateIndicatorInstances([])).toEqual([]);
    const v = validateIndicatorInstances([
      { id: "x", kind: "ema", params: { period: 99999 }, color: "red" },
      { id: "x", kind: "rsi", params: { period: 14 } },
      { id: "y", kind: "bogus" },
      { id: "z", kind: "macd", params: { fast: 30, slow: 26, signal: 9 } },
      null, 42,
    ])!;
    expect(v.map((i) => i.id)).toEqual(["x", "z"]);
    expect(v[0]!.params.period).toBe(500);
    expect(v[0]!.color).toMatch(/^#[0-9a-f]{6}$/i);
    expect(v[1]!.params.fast).toBeLessThan(v[1]!.params.slow!);
  });
  it("sync merge: instances win, legacy migrates, empty never resurrects", () => {
    expect(mergeIndicatorInstances({ indicatorInstances: [], indicators: { showEma: true } })).toEqual([]);
    const fromLegacy = mergeIndicatorInstances({ indicators: { showEma: false, showRsi: true } })!;
    expect(fromLegacy.map((i) => i.kind)).toEqual(["rsi"]);
    expect(mergeIndicatorInstances({ style: {} })).toBeNull();
  });
  it("legacy derivation keeps old clients sane", () => {
    const list = migrateIndicatorSettings(DEFAULT_INDICATOR_SETTINGS);
    const legacy = instancesToLegacySettings(list);
    expect(legacy.showEma).toBe(true);
    expect(legacy.emaFast).toBe(20);
    expect(legacy.emaSlow).toBe(50);
    expect(instancesToLegacySettings([]).showEma).toBe(false);
  });
});
