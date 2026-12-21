import { describe, expect, it } from "vitest";
import {
  aggregateCandles, anchoredVwapSeries, baselineSeries, candlesToCsv,
  compareSeries, explainAlert, heatIntensity, journalR, journalToCsv,
  parseCustomInterval, renkoCandles, sortWatchRows, validateChartType,
  validateIndicatorInstances, validateIndicatorTemplates, validateJournal,
  volumeProfile, type Candle,
} from "../src/index.js";

const c = (time: number, close: number, volume = 10): Candle => ({
  time, open: close, high: close + 1, low: close - 1, close, volume,
});

describe("v0.30 best-of-best math", () => {
  it("compare percent normalizes both, ratio divides, gaps null", () => {
    const main = [c(0, 100), c(1, 110), c(2, 99)];
    const other = [c(0, 50), c(2, 55)];
    const pct = compareSeries(main, other, "percent");
    expect(pct.main[0]).toBeCloseTo(0); expect(pct.main[1]).toBeNull();
    expect(pct.other[2]).toBeCloseTo(10);
    const ratio = compareSeries(main, other, "ratio");
    expect(ratio.other[0]).toBeCloseTo(2); expect(ratio.other[2]).toBeCloseTo(1.8);
  });
  it("anchored VWAP cumulative from anchor", () => {
    const rows = [c(0, 10, 1), c(1, 20, 3), c(2, 30, 1)];
    const s = anchoredVwapSeries(rows, 1);
    expect(s[0]).toBeNull();
    // typical prices 20,30 with vols 3,1 -> (60+30)/4=22.5
    expect(s[2]).toBeCloseTo(22.5);
  });
  it("volume profile POC and value area", () => {
    const rows = [c(0, 10, 5), c(1, 11, 50), c(2, 12, 5), c(3, 20, 1)];
    const p = volumeProfile(rows, 10)!;
    expect(p.poc).toBeGreaterThan(10); expect(p.poc).toBeLessThan(12.5);
    expect(p.vah).toBeGreaterThanOrEqual(p.poc);
    expect(p.val).toBeLessThanOrEqual(p.poc);
    expect(p.totalVolume).toBe(61);
  });
  it("renko bricks and reversal", () => {
    const rows = [100, 101, 102, 103, 100].map((v, i) => c(i, v));
    const bricks = renkoCandles(rows, 1);
    expect(bricks.map((b) => b.close)).toEqual([101, 102, 103, 101, 100]);
  });
  it("baseline, aggregate, custom interval", () => {
    expect(baselineSeries([c(0, 50), c(1, 55)])[1]).toBeCloseTo(10);
    const agg = aggregateCandles([c(0, 10), c(1, 12), c(2, 11)], 2);
    expect(agg).toHaveLength(2);
    expect(agg[0]).toMatchObject({ open: 10, close: 12, volume: 20 });
    expect(parseCustomInterval("90m")).toMatchObject({ base: "30m", factor: 3 });
    expect(parseCustomInterval("3d")).toMatchObject({ base: "1d", factor: 3 });
    expect(parseCustomInterval("7x")).toBeNull();
    expect(validateChartType("renko")).toBe("renko");
    expect(validateChartType("baseline")).toBe("baseline");
  });
  it("csv, heat, journal R, explanation, templates validate", () => {
    expect(candlesToCsv([c(0, 10)])).toContain("time_iso,open");
    expect(heatIntensity(2.5)).toBeCloseTo(0.5);
    expect(heatIntensity(undefined)).toBe(0);
    const e = { id: "1", symbol: "BTCUSDT", side: "long" as const, entry: 100, exit: 110, stop: 95, note: "a,b", time: 0 };
    expect(journalR(e)).toBeCloseTo(2);
    expect(journalToCsv([e])).toContain('"a,b"');
    expect(validateJournal([e, { bad: 1 }])).toHaveLength(1);
    expect(explainAlert("above", 100, 101, 99).relation).toBe("crossed-up");
    expect(explainAlert("below", 100, 99).distancePct).toBeCloseTo(-1);
    const tpl = validateIndicatorTemplates([{ name: "Mine", instances: [{ id: "a", kind: "avwap", visible: true, params: { anchor: 5 }, color: "#ffffff" }] }]);
    expect(tpl[0]?.instances[0]?.kind).toBe("avwap");
    expect(validateIndicatorInstances([{ id: "v", kind: "vrvp", visible: true, params: { period: 999 }, color: "#ffffff" }])?.[0]?.params.period).toBe(64);
  });
  it("watchlist price sort keeps missing last", () => {
    const rows = [{ symbol: "A", price: 2 }, { symbol: "B" }, { symbol: "C", price: 5 }];
    expect(sortWatchRows(rows, "priceDesc").map((r) => r.symbol)).toEqual(["C", "A", "B"]);
  });
});
