import { describe, expect, it } from "vitest";
import {
  DEFAULT_FORMULA_EXPRESSION, INDICATOR_CATALOG, addIndicatorInstance,
  createIndicatorInstance, emaSeries, formulaParseError, formulaSeries,
  indicatorInstanceLabel, isPaneKind, patchIndicatorInstance, rsiDivergenceMarkers,
  rsiDivergenceSeries, rsiSeries, searchIndicatorCatalog, smaSeries, smcLite,
  validateIndicatorInstances, vwapBandsSeries, vwapSeries, type Candle,
} from "../src/index.js";

const mk = (closes: number[], start = 0, step = 900_000, volume = 10): Candle[] =>
  closes.map((close, i) => ({
    time: start + i * step, open: close, high: close + 0.5, low: close - 0.5, close, volume,
  }));
const bar = (i: number, open: number, high: number, low: number, close: number): Candle =>
  ({ time: i * 900_000, open, high, low, close, volume: 10 });

describe("VWAP Bands (UTC day)", () => {
  const candles: Candle[] = [
    { time: 0, open: 10, high: 12, low: 9, close: 12, volume: 100 }, // typical 11
    { time: 900_000, open: 20, high: 21, low: 18, close: 21, volume: 300 }, // typical 20
  ];
  it("is VWAP +/- mult * volume-weighted stdev (default mult 1)", () => {
    const { vwap, upper, lower } = vwapBandsSeries(candles);
    expect(vwap[0]).toBeCloseTo(11);
    expect(upper[0]).toBeCloseTo(11); // one price so far: stdev 0
    expect(lower[0]).toBeCloseTo(11);
    // mean 17.75; variance (100*6.75^2 + 300*2.25^2)/400 = 15.1875
    const sd = Math.sqrt(15.1875);
    expect(vwap[1]).toBeCloseTo(17.75);
    expect(upper[1]).toBeCloseTo(17.75 + sd);
    expect(lower[1]).toBeCloseTo(17.75 - sd);
    const wide = vwapBandsSeries(candles, 2);
    expect(wide.upper[1]).toBeCloseTo(17.75 + 2 * sd);
    expect(wide.lower[1]).toBeCloseTo(17.75 - 2 * sd);
    expect(vwap).toEqual(vwapSeries(candles));
  });
  it("resets at the UTC day boundary, null on zero volume, slice-only", () => {
    const day: Candle[] = [
      { time: 86_400_000 - 900_000, open: 10, high: 10, low: 10, close: 10, volume: 5 },
      { time: 86_400_000, open: 50, high: 50, low: 50, close: 50, volume: 0 },
      { time: 86_400_000 + 900_000, open: 60, high: 60, low: 60, close: 60, volume: 5 },
    ];
    const bands = vwapBandsSeries(day);
    expect(bands.vwap).toEqual([10, null, 60]);
    expect(bands.upper).toEqual([10, null, 60]);
    const closes = Array.from({ length: 60 }, (_, i) => 100 + Math.sin(i / 4) * 5 + i / 3);
    const full = vwapBandsSeries(mk(closes), 1.5);
    const prefix = vwapBandsSeries(mk(closes.slice(0, 30)), 1.5);
    expect(prefix.vwap).toEqual(full.vwap.slice(0, 30));
    expect(prefix.upper).toEqual(full.upper.slice(0, 30));
    expect(prefix.lower).toEqual(full.lower.slice(0, 30));
  });
  it("rejects negative/NaN mult", () => {
    expect(() => vwapBandsSeries(candles, -1)).toThrow();
    expect(() => vwapBandsSeries(candles, Number.NaN)).toThrow();
  });
});

describe("RSI divergence", () => {
  // Sharp drop to 90 (RSI 0), bounce, slower drop to a lower low 88
  // with higher RSI: classic bullish divergence at pivot index 11.
  const bullish = mk([100, 99, 98, 94, 90, 95, 97, 96, 93, 91, 89, 88, 92, 94]);
  const bearish = mk([100, 101, 102, 106, 110, 105, 103, 104, 107, 109, 111, 112, 108, 106]);
  it("marks bullish divergence between consecutive pivot lows", () => {
    const markers = rsiDivergenceMarkers(bullish, 3, 2);
    expect(markers).toHaveLength(1);
    const m = markers[0]!;
    expect(m.type).toBe("bullish");
    expect(m.index).toBe(11);
    expect(m.priorIndex).toBe(4);
    expect(m.price).toBeLessThan(m.priorPrice);
    expect(m.rsi).toBeGreaterThan(m.priorRsi);
    expect(m.confirmedIndex).toBe(13); // pivot 11 + lookback 2
    expect(m.confirmedTime).toBe(bullish[13]!.time);
  });
  it("marks bearish divergence between consecutive pivot highs", () => {
    const markers = rsiDivergenceMarkers(bearish, 3, 2);
    expect(markers).toHaveLength(1);
    const m = markers[0]!;
    expect(m.type).toBe("bearish");
    expect(m.index).toBe(11);
    expect(m.priorIndex).toBe(4);
    expect(m.price).toBeGreaterThan(m.priorPrice);
    expect(m.rsi).toBeLessThan(m.priorRsi);
  });
  it("no future leak: absent before the pivot confirmation bar, stable after", () => {
    // Slice ending at index 12 has not confirmed the pivot at 11.
    expect(rsiDivergenceMarkers(bullish.slice(0, 13), 3, 2)).toEqual([]);
    expect(rsiDivergenceMarkers(bullish.slice(0, 14), 3, 2))
      .toEqual(rsiDivergenceMarkers(bullish, 3, 2));
  });
  it("series payload carries the RSI line; flat/monotonic data has no markers", () => {
    const payload = rsiDivergenceSeries(bullish, 3, 2);
    expect(payload.rsi).toEqual(rsiSeries(bullish, 3));
    expect(payload.markers).toHaveLength(1);
    expect(rsiDivergenceMarkers(mk(Array(40).fill(100)), 14)).toEqual([]);
    expect(rsiDivergenceMarkers(mk(Array.from({ length: 40 }, (_, i) => 100 + i)), 14)).toEqual([]);
    expect(() => rsiDivergenceMarkers(bullish, 0)).toThrow();
    expect(() => rsiDivergenceMarkers(bullish, 14, 0)).toThrow();
  });
});

describe("SMC lite", () => {
  // Swing high 15 at index 2 (confirmed 4), close breaks it at 7.
  const bos: Candle[] = [
    bar(0, 9.5, 10, 9, 9.5), bar(1, 10.5, 11, 10, 10.5), bar(2, 11, 15, 11, 12),
    bar(3, 12, 12, 10, 11), bar(4, 11, 11, 9, 10), bar(5, 10, 12, 10, 11),
    bar(6, 11, 13, 11, 12), bar(7, 12, 16, 12, 15.5), bar(8, 13.5, 14, 10.5, 13),
  ];
  it("emits a bullish BOS and the last-opposite-candle order block", () => {
    const { swings, events, orderBlocks } = smcLite(bos, 2);
    expect(swings).toContainEqual(expect.objectContaining(
      { index: 2, kind: "high", price: 15, confirmedIndex: 4 }));
    expect(events).toEqual([expect.objectContaining({
      index: 7, kind: "BOS", direction: "bullish", level: 15,
      swingIndex: 2, swingConfirmedIndex: 4,
    })]);
    // Last bearish candle before the break is index 4 (11/9 zone);
    // bar 8 trades back into it (low 10.5 <= top 11): mitigated.
    expect(orderBlocks).toEqual([expect.objectContaining({
      direction: "bullish", top: 11, bottom: 9, startIndex: 4,
      createdIndex: 7, mitigatedIndex: 8, invalidatedIndex: null,
    })]);
  });
  it("emits CHoCH when a break goes against the established trend", () => {
    const candles: Candle[] = [
      bar(0, 9.5, 10, 9, 9.5), bar(1, 10, 14, 10, 13), bar(2, 12, 12, 10, 11),
      bar(3, 11, 15, 11, 14.5), bar(4, 13, 13, 11, 12), bar(5, 11, 12, 8, 9),
      bar(6, 9.5, 11, 9, 10), bar(7, 9, 10, 7, 7.5),
    ];
    const { events, orderBlocks } = smcLite(candles, 1);
    expect(events.map((e) => [e.index, e.kind, e.direction, e.level])).toEqual([
      [3, "BOS", "bullish", 14],
      [7, "CHoCH", "bearish", 8],
    ]);
    // Bearish zone = last bullish candle before bar 7 (index 6).
    expect(orderBlocks[1]).toEqual(expect.objectContaining({
      direction: "bearish", top: 11, bottom: 9, startIndex: 6, createdIndex: 7,
    }));
  });
  it("slice-safe: unconfirmed swings and future breaks never appear early", () => {
    expect(smcLite(bos.slice(0, 4), 2).swings).toEqual([]); // high confirms at 4
    expect(smcLite(bos.slice(0, 7), 2).events).toEqual([]); // break is bar 7
    const atBreak = smcLite(bos.slice(0, 8), 2);
    const full = smcLite(bos, 2);
    expect(atBreak.events).toEqual(full.events);
    expect(atBreak.orderBlocks[0]).toEqual(expect.objectContaining(
      { createdIndex: 7, mitigatedIndex: null })); // mitigation is bar 8
    expect(full.orderBlocks[0]!.mitigatedIndex).toBe(8);
  });
  it("flat data yields nothing; invalid swing throws", () => {
    const flat = smcLite(mk(Array(30).fill(100)));
    expect(flat.events).toEqual([]);
    expect(flat.orderBlocks).toEqual([]);
    expect(() => smcLite(bos, 0)).toThrow();
    expect(() => smcLite(bos, 2.5)).toThrow();
  });
});

describe("Formula", () => {
  const candles = mk(Array.from({ length: 80 }, (_, i) => 100 + Math.sin(i / 5) * 10 + i / 4));
  it("default expression is price-scale EMA(close,20)", () => {
    expect(DEFAULT_FORMULA_EXPRESSION).toBe("EMA(close,20)");
    expect(formulaSeries(candles)).toEqual(emaSeries(candles, 20));
    expect(formulaParseError(DEFAULT_FORMULA_EXPRESSION)).toBeNull();
  });
  it("evaluates arithmetic with precedence, parens and unary minus", () => {
    const small = mk([10, 20, 30]);
    expect(formulaSeries(small, "close+2*3")).toEqual([16, 26, 36]);
    expect(formulaSeries(small, "(close+2)*3")).toEqual([36, 66, 96]);
    expect(formulaSeries(small, "-close")).toEqual([-10, -20, -30]);
    expect(formulaSeries(small, "high-low")).toEqual([1, 1, 1]);
    expect(formulaSeries(small, "volume/2")).toEqual([5, 5, 5]);
    expect(formulaSeries(small, "close/0")).toEqual([null, null, null]);
    expect(formulaSeries(small, "close/(close-close)")).toEqual([null, null, null]);
  });
  it("EMA/SMA/RSI calls match the engine series; nulls propagate", () => {
    expect(formulaSeries(candles, "SMA(close,20)")).toEqual(smaSeries(candles, 20));
    expect(formulaSeries(candles, "RSI(close,14)")).toEqual(rsiSeries(candles, 14));
    expect(formulaSeries(candles, "ema(Close, 20)")).toEqual(emaSeries(candles, 20));
    const spread = formulaSeries(candles, "EMA(close,20)-EMA(close,50)");
    const fast = emaSeries(candles, 20);
    const slow = emaSeries(candles, 50);
    expect(spread[48]).toBeNull();
    expect(spread[49]).toBeCloseTo(fast[49]! - slow[49]!);
    expect(formulaSeries(candles, "SMA(close,3)+close").slice(0, 2)).toEqual([null, null]);
    // Volume is a valid function source too.
    expect(formulaSeries(candles, "EMA(volume,3)")[2]).toBeCloseTo(10);
  });
  it("rejects eval-ish, global and property access with null series + error", () => {
    const invalid = [
      "eval(close)", "globalThis.process", "close.constructor", "constructor",
      "process.exit()", "close[0]", "EMA(close,20);close", "close()", "foo",
      "EMA(close)", "EMA(foo,20)", "EMA(close,0)", "EMA(close,2.5)",
      "EMA(close,501)", "", "close+", "((close)", "close close", "'close'",
      "close**2", "close,20", "EMA(close,20)()", "this.close", "window.close",
      "(".repeat(40) + "close" + ")".repeat(40),
      "-".repeat(40) + "close",
      "close+".repeat(60) + "close", // > 200 chars
    ];
    for (const expr of invalid) {
      expect(formulaParseError(expr), expr).not.toBeNull();
      expect(formulaSeries(candles, expr), expr)
        .toEqual(new Array(candles.length).fill(null));
    }
    expect(formulaParseError(null)).not.toBeNull();
    expect(formulaParseError(42)).not.toBeNull();
  });
});

describe("R2A catalog / sanitize / labels", () => {
  it("catalog totals 20 with pane flags and defaults for the new kinds", () => {
    expect(INDICATOR_CATALOG).toHaveLength(20);
    expect(isPaneKind("rsidiv")).toBe(true);
    expect(isPaneKind("vwapbands")).toBe(false);
    expect(isPaneKind("smc")).toBe(false);
    expect(isPaneKind("formula")).toBe(false);
    expect(createIndicatorInstance("vwapbands", "a").params).toEqual({ mult: 1 });
    expect(createIndicatorInstance("rsidiv", "b").params).toEqual({ period: 14 });
    expect(createIndicatorInstance("smc", "c").params).toEqual({ period: 5 });
    expect(createIndicatorInstance("formula", "d").params)
      .toEqual({ expression: DEFAULT_FORMULA_EXPRESSION });
    expect(searchIndicatorCatalog("divergence").map((e) => e.kind)).toEqual(["macd", "rsidiv"]);
    expect(searchIndicatorCatalog("order block").map((e) => e.kind)).toEqual(["smc"]);
    expect(searchIndicatorCatalog("formula").map((e) => e.kind)).toEqual(["formula"]);
  });
  it("labels name the new kinds honestly", () => {
    expect(indicatorInstanceLabel(createIndicatorInstance("vwapbands", "a")))
      .toBe("VWAP Bands 1 (UTC day)");
    expect(indicatorInstanceLabel(createIndicatorInstance("rsidiv", "b"))).toBe("RSI Div 14");
    expect(indicatorInstanceLabel(createIndicatorInstance("smc", "c"))).toBe("SMC lite · swing 5");
    expect(indicatorInstanceLabel(createIndicatorInstance("formula", "d")))
      .toBe("Formula: EMA(close,20)");
  });
  it("sanitize clamps params and guards the expression", () => {
    const list = validateIndicatorInstances([
      { id: "a", kind: "vwapbands", visible: true, params: { mult: 99 }, color: "#5aa7e8" },
      { id: "b", kind: "rsidiv", visible: true, params: { period: 0 }, color: "#5aa7e8" },
      { id: "c", kind: "smc", visible: true, params: { period: 99 }, color: "#5aa7e8" },
      { id: "d", kind: "formula", visible: true, params: { expression: "close;evil()" }, color: "#5aa7e8" },
      { id: "e", kind: "formula", visible: true, params: { expression: "  EMA(close,)  " }, color: "#5aa7e8" },
      { id: "f", kind: "formula", visible: true, params: { expression: "x".repeat(201) }, color: "#5aa7e8" },
    ])!;
    expect(list.map((i) => i.params)).toEqual([
      { mult: 5 }, { period: 1 }, { period: 20 },
      { expression: DEFAULT_FORMULA_EXPRESSION },
      // Parse-invalid but safe-character input is kept so the UI can
      // surface the error instead of silently swapping the formula.
      { expression: "EMA(close,)" },
      { expression: DEFAULT_FORMULA_EXPRESSION },
    ]);
    expect(formulaParseError(list[4]!.params.expression)).not.toBeNull();
    const patched = patchIndicatorInstance(
      addIndicatorInstance([], "formula", "g"), "g",
      { params: { expression: "SMA(close,50)" } });
    expect(patched[0]!.params).toEqual({ expression: "SMA(close,50)" });
  });
});
