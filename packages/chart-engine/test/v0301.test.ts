import { describe, expect, it } from "vitest";
import {
  aggregateCandles, candleTimeRemainingMs, compareScaleTicks,
  compareSeries, compareVisibleValues, findGapsMs, parseCustomInterval,
  renkoBrickFromPct, type Candle,
} from "../src/index.js";

const c = (time: number, close: number): Candle => ({
  time, open: close, high: close + 1, low: close - 1, close, volume: 10,
});

describe("v0.30.1 repair math", () => {
  it("ratio compare visible values survive slicing (root cause)", () => {
    const main = Array.from({ length: 10 }, (_, i) => c(i, 100 + i));
    const other = Array.from({ length: 10 }, (_, i) => c(i, 50));
    const ratio = compareSeries(main, other, "ratio");
    // Old concat-then-slice returned [] here; ratio must be visible.
    expect(compareVisibleValues(ratio, 5, 10)).toHaveLength(5);
    expect(compareVisibleValues(ratio, 5, 10)[0]).toBeCloseTo(2.1);
    expect(compareScaleTicks(2, 4)).toEqual([2, 3, 4]);
    expect(compareScaleTicks(3, 3)).toEqual([3]);
  });
  it("custom interval gaps use aggregated width, countdown aggregated", () => {
    const base = Array.from({ length: 12 }, (_, i) => c(i * 1_800_000, 100));
    const agg = aggregateCandles(base, 3); // 90m from 30m
    expect(findGapsMs(agg, 5_400_000)).toEqual([]);
    expect(findGapsMs(agg, 1_800_000).length).toBeGreaterThan(0); // old false banner
    const plan = parseCustomInterval("90m")!;
    expect(plan.ms).toBe(5_400_000);
    expect(candleTimeRemainingMs(0, plan.ms, 1_800_000)).toBe(3_600_000);
  });
  it("renko brick from chosen pct", () => {
    const rows = [c(0, 200)];
    expect(renkoBrickFromPct(rows, 0.5)).toBeCloseTo(1);
    expect(renkoBrickFromPct(rows, 0.1)).toBeCloseTo(0.2);
    expect(renkoBrickFromPct([], 0.5)).toBe(1);
  });
});
