import { describe, expect, it } from "vitest";
import {
  cciSeries, dockPanelsVisible, endOffsetForTime, extendedLineSegmentPx,
  fibExtensionLines, ichimokuSeries, indicatorInstanceLabel, isInterval,
  measureReadout, obvSeries, searchIndicatorCatalog, supertrendSeries,
  validateDrawings, validateIndicatorInstances, visibleBarsForRange,
  williamsRSeries, type Candle,
} from "../src/index.js";

const mk = (closes: number[], vol = 100): Candle[] =>
  closes.map((close, i) => ({
    time: i * 900_000, open: close, high: close + 1, low: close - 1,
    close, volume: vol,
  }));

describe("v0.28 competitor-gap batch 1 engine", () => {
  it("ichimoku math fixture (linear series)", () => {
    // close = i+10, high = close+1, low = close-1.
    const candles = mk(Array.from({ length: 90 }, (_, i) => i + 10));
    const ich = ichimokuSeries(candles);
    expect(ich.tenkan[7]).toBeNull();
    expect(ich.tenkan[20]).toBeCloseTo(26); // i+6
    expect(ich.kijun[30]).toBeCloseTo(27.5); // i-2.5
    // senkou at i reads src=i-26: A=(src+6 + src-2.5)/2, B=src-15.5
    expect(ich.senkouA[80]).toBeCloseTo(54 + 1.75);
    expect(ich.senkouB[80]).toBeCloseTo(54 - 15.5);
    expect(ich.senkouB[60]).toBeNull(); // src 34 < 52-bar warm-up
    expect(ich.chikou[0]).toBe(36); // close[26]
    expect(ich.chikou[89]).toBeNull(); // tail: not yet knowable
  });

  it("supertrend flat fixture + direction flip", () => {
    const flat = mk(new Array(30).fill(100));
    const st = supertrendSeries(flat, 10, 3);
    // ATR=2, hl2=100 -> lower band 94, uptrend line = 94.
    expect(st.line[29]).toBeCloseTo(94);
    expect(st.direction[29]).toBe(1);
    const falling = mk([...new Array(20).fill(100),
      ...Array.from({ length: 20 }, (_, i) => 99 - i * 2)]);
    const st2 = supertrendSeries(falling, 10, 3);
    expect(st2.direction.at(-1)).toBe(-1);
  });

  it("cci / williams / obv fixtures", () => {
    const tpCandles: Candle[] = [1, 2, 3].map((v, i) => ({
      time: i, open: v, high: v, low: v, close: v, volume: 1,
    }));
    expect(cciSeries(tpCandles, 3)[2]).toBeCloseTo(100);
    const w: Candle[] = [{ time: 0, open: 5, high: 10, low: 0, close: 5, volume: 1 }];
    expect(williamsRSeries(w, 1)[0]).toBeCloseTo(-50);
    expect(williamsRSeries([{ ...w[0]!, close: 10 }], 1)[0]).toBeCloseTo(0);
    expect(williamsRSeries([{ ...w[0]!, close: 0 }], 1)[0]).toBeCloseTo(-100);
    const obvCandles: Candle[] = [10, 11, 11, 9].map((close, i) => ({
      time: i, open: close, high: close, low: close, close,
      volume: [5, 7, 100, 3][i]!,
    }));
    expect(obvSeries(obvCandles)).toEqual([0, 7, 7, 4]);
  });

  it("catalog search + params sanitize + labels for batch 2", () => {
    expect(searchIndicatorCatalog("ichimoku").map((e) => e.kind)).toEqual(["ichimoku"]);
    expect(searchIndicatorCatalog("cloud").map((e) => e.kind)).toEqual(["ichimoku"]);
    expect(searchIndicatorCatalog("volume").map((e) => e.kind)).toContain("obv");
    const list = validateIndicatorInstances([
      { id: "i1", kind: "ichimoku", visible: true, params: { fast: 9, slow: 26, signal: 52 }, color: "#5aa7e8" },
      { id: "s1", kind: "supertrend", visible: true, params: { period: 10, mult: 99 }, color: "#5aa7e8" },
      { id: "o1", kind: "obv", visible: true, params: {}, color: "#5aa7e8" },
    ])!;
    expect(list).toHaveLength(3);
    expect(list[1]!.params.mult).toBe(10); // clamped
    expect(indicatorInstanceLabel(list[0]!)).toBe("Ichimoku 9,26,52");
    expect(indicatorInstanceLabel(list[2]!)).toBe("OBV");
  });

  it("ray / extended geometry", () => {
    const a = { x: 100, y: 100 }; const b = { x: 200, y: 50 };
    // slope -0.5: ray to x=1000 -> y=100-0.5*900=-350
    expect(extendedLineSegmentPx(a, b, 1000, "ray"))
      .toEqual({ p1: a, p2: { x: 1000, y: -350 } });
    // ray pointing left extends to x=0
    expect(extendedLineSegmentPx(b, a, 1000, "ray").p2).toEqual({ x: 0, y: 150 });
    const ext = extendedLineSegmentPx(a, b, 1000, "extended");
    expect(ext.p1).toEqual({ x: 0, y: 150 });
    expect(ext.p2).toEqual({ x: 1000, y: -350 });
  });

  it("fib extension + measure math", () => {
    const lines = fibExtensionLines(
      { time: 0, price: 100 }, { time: 1, price: 200 }, { time: 2, price: 150 });
    expect(lines.find((l) => l.level === 1)!.price).toBe(250);
    expect(lines.find((l) => l.level === 1.618)!.price).toBeCloseTo(311.8);
    expect(lines.find((l) => l.level === 0)!.price).toBe(150);
    const m = measureReadout(
      { time: 0, price: 100 }, { time: 10 * 900_000, price: 110 }, 900_000);
    expect(m.deltaPrice).toBe(10);
    expect(m.deltaPct).toBeCloseTo(10);
    expect(m.bars).toBe(10);
  });

  it("new drawing kinds validate/persist; fibext c defaults", () => {
    const base = { color: "#f0b90b", width: 2, lineStyle: "solid" };
    const out = validateDrawings([
      { id: "r1", kind: "ray", a: { time: 0, price: 1 }, b: { time: 1, price: 2 }, ...base },
      { id: "e1", kind: "extended", a: { time: 0, price: 1 }, b: { time: 1, price: 2 }, ...base },
      { id: "m1", kind: "measure", a: { time: 0, price: 1 }, b: { time: 1, price: 2 }, ...base },
      { id: "f1", kind: "fibext", a: { time: 0, price: 1 }, b: { time: 1, price: 2 }, ...base },
    ]);
    expect(out.map((d) => d.kind)).toEqual(["ray", "extended", "measure", "fibext"]);
    expect(out[3]!.c).toEqual({ time: 1, price: 2 });
  });

  it("monthly interval + range presets + go-to-date + objects tab", () => {
    expect(isInterval("1M")).toBe(true);
    expect(isInterval("1m")).toBe(true);
    // 1D on 15m = 96 bars; clamped to loaded history.
    expect(visibleBarsForRange("1D", 900_000, 1000)).toBe(96);
    expect(visibleBarsForRange("1Y", 86_400_000, 100)).toBe(100);
    expect(visibleBarsForRange("All", 900_000, 777)).toBe(777);
    const times = Array.from({ length: 100 }, (_, i) => i * 1000);
    // centre idx 50 in 20-bar view: end=60, offset=40
    expect(endOffsetForTime(times, 50_000, 20)).toBe(40);
    expect(endOffsetForTime(times, 99_000, 20)).toBe(0);
    expect(dockPanelsVisible("objects")).toEqual({
      watch: false, alerts: false, layouts: false, clats: false, objects: true,
    });
  });
});
