import { describe, expect, it } from "vitest";
import {
  candleTimeRemaining, findGaps, findGapsForInterval, formatCountdown,
  measureLabelLayout, nextCandleOpen, rangeBarsNeeded,
  rangeIntervalForPreset, rangePresetState, timeAxisLabelKind,
  type Candle,
} from "../src/index.js";

const monthly = (y: number, m: number): Candle => ({
  time: Date.UTC(y, m, 1), open: 1, high: 1, low: 1, close: 1, volume: 1,
});

describe("v0.28.1 monthly/range polish engine", () => {
  it("axis label kind by timeframe", () => {
    expect(timeAxisLabelKind("1M")).toBe("month");
    expect(timeAxisLabelKind("1w")).toBe("date");
    expect(timeAxisLabelKind("1d")).toBe("date");
    expect(timeAxisLabelKind("15m")).toBe("time");
    expect(timeAxisLabelKind("4h")).toBe("time");
  });

  it("monthly gap detector: calendar spacing is not missing candles", () => {
    // Jan(31d) -> Feb -> Mar -> Apr: fixed-30d detector invents gaps.
    const series = [monthly(2025, 0), monthly(2025, 1), monthly(2025, 2), monthly(2025, 3)];
    expect(findGaps(series, 2_592_000_000).length).toBeGreaterThan(0);
    expect(findGapsForInterval(series, "1M")).toEqual([]);
    // A truly skipped month is reported at its true open.
    const skipped = [monthly(2025, 0), monthly(2025, 2)];
    expect(findGapsForInterval(skipped, "1M")).toEqual([Date.UTC(2025, 1, 1)]);
    expect(nextCandleOpen(Date.UTC(2025, 11, 1), "1M")).toBe(Date.UTC(2026, 0, 1));
    expect(nextCandleOpen(Date.UTC(2025, 1, 1), "1M")).toBe(Date.UTC(2025, 2, 1));
  });

  it("countdown carries a day unit, monthly closes on month boundary", () => {
    expect(formatCountdown(238.5 * 3600_000)).toBe("9d 22:30:00");
    expect(formatCountdown(3 * 3600_000 + 4 * 60_000 + 59_000)).toBe("3:04:59");
    expect(formatCountdown(4 * 60_000 + 59_000)).toBe("04:59");
    const open = Date.UTC(2025, 0, 1); // January: 31 days
    expect(candleTimeRemaining(open, "1M", open)).toBe(31 * 86_400_000);
    expect(formatCountdown(candleTimeRemaining(open, "1M", open)))
      .toBe("31d 00:00:00");
  });

  it("range presets pick a readable interval, never identical views", () => {
    expect(rangeIntervalForPreset("1D", "15m")).toBe("15m");
    expect(rangeIntervalForPreset("3M", "15m")).not.toBe("15m");
    expect(rangeIntervalForPreset("1Y", "15m")).toBe("1d");
    expect(rangeIntervalForPreset("All", "15m")).toBe("1w");
    const ivs = (["3M", "1Y", "All"] as const)
      .map((p) => rangeIntervalForPreset(p, "15m"));
    expect(new Set(ivs).size).toBe(3);
    expect(rangeBarsNeeded("1Y", "1d")).toBe(365);
  });

  it("range state is honest about capped history", () => {
    const capped = rangePresetState("1Y", "1d", 200, 123);
    expect(capped).toEqual({ bars: 200, capped: true, oldestTime: 123 });
    const full = rangePresetState("1Y", "1d", 400, 123);
    expect(full.capped).toBe(false);
    expect(full.bars).toBe(365);
    expect(rangePresetState("All", "1w", 450, 1).capped).toBe(false);
    expect(rangePresetState("All", "1w", 5000, 1).capped).toBe(true);
  });

  it("measure label flips to the fitting side on phone plot", () => {
    // 296px phone plot, 170px full readout anchored near right edge.
    expect(measureLabelLayout(280, 170, 296)).toEqual({ x: 272, align: "right" });
    expect(measureLabelLayout(60, 170, 296)).toEqual({ x: 68, align: "left" });
    const mid = measureLabelLayout(150, 260, 296);
    expect(mid.align).toBe("center");
    expect(mid.x - 130).toBeGreaterThanOrEqual(54);
  });
});
