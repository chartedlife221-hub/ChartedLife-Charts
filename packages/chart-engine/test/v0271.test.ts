import { describe, expect, it } from "vitest";
import {
  DOCK_WATCH_COLUMNS, DOCK_WIDTH_PX, alertLevelVisibility,
  alertRenderLines, alertTagTops, alignedTimeLabelIndices,
  dockWatchSymbolPx, priceGridLines, type PriceAlert,
} from "../src/index.js";

const base: PriceAlert = {
  id: "a1", symbol: "BTCUSDT", condition: "touch", price: 46828.25,
  state: "active", createdAt: 1,
};

describe("v0.27.1 D3.1 alert lines + axis spacing", () => {
  it("render lines: active current-symbol only, honest kinds", () => {
    const alerts: PriceAlert[] = [
      base,
      { ...base, id: "a2", condition: "above", price: 47000 },
      { ...base, id: "a3", condition: "pct", price: 46000, pct: 2 },
      { ...base, id: "a4", state: "paused" },
      { ...base, id: "a5", state: "triggered" },
      { ...base, id: "a6", symbol: "ETHUSDT" },
      { ...base, id: "a7", expiresAt: 100 },
      { ...base, id: "a8", condition: "rsi", price: 46000,
        rsiPeriod: 14, rsiThreshold: 70, rsiDirection: "above" },
      { ...base, id: "a9", condition: "trendline", price: 1,
        trendline: { a: { time: 0, price: 45000 },
          b: { time: 1000, price: 46000 } } },
    ];
    const lines = alertRenderLines(alerts, "BTCUSDT", 500);
    expect(lines.map((l) => l.id)).toEqual(["a1", "a2", "a3", "a8", "a9"]);
    // pct resolves to its firing level, not the reference price.
    expect(lines.find((l) => l.id === "a3")!.price).toBeCloseTo(46920);
    // RSI carries a threshold, never a fake price level.
    const rsi = lines.find((l) => l.id === "a8")!;
    expect(rsi.kind).toBe("rsi");
    expect(Number.isNaN(rsi.price)).toBe(true);
    expect(rsi.rsiThreshold).toBe(70);
    // Trendline follows its anchors: value at now=500 is midpoint.
    const tl = lines.find((l) => l.id === "a9")!;
    expect(tl.kind).toBe("trendline");
    expect(tl.price).toBeCloseTo(45500);
    // Deleting (removing) an alert removes its line immediately.
    expect(alertRenderLines(
      alerts.filter((a) => a.id !== "a1"), "BTCUSDT", 500,
    ).some((l) => l.id === "a1")).toBe(false);
  });

  it("visibility: on / above / below the visible range", () => {
    expect(alertLevelVisibility(46000, 45000, 47000)).toBe("on");
    expect(alertLevelVisibility(48000, 45000, 47000)).toBe("above");
    expect(alertLevelVisibility(44000, 45000, 47000)).toBe("below");
    expect(alertLevelVisibility(47000, 45000, 47000)).toBe("on");
  });

  it("axis tags: exact centre, yield only to live stack/each other", () => {
    // No reserved stack: tag centred on its line y.
    expect(alertTagTops([400], 800, null)).toEqual([390]);
    // Overlapping the live stack shifts below it, line unmoved.
    const [shifted] = alertTagTops([400], 800, { top: 372, bottom: 426 });
    expect(shifted).toBe(428);
    // Two close alerts keep 22px separation, order preserved by y.
    const tops = alertTagTops([410, 400], 800, null);
    expect(tops[1]).toBe(390);
    expect(tops[0]).toBe(412);
    // Edge clamp only.
    expect(alertTagTops([2, 798], 800, null)).toEqual([0, 780]);
  });

  it("price grid spacing lands ~60px in the audit range", () => {
    // Audit: 100-unit steps at ~40px (range 1700 over ~680px pane).
    const lines = priceGridLines(45200, 46900, 680, 60);
    const step = lines[1]! - lines[0]!;
    const spacingPx = (step / 1700) * 680;
    expect(step).toBe(150);
    expect(spacingPx).toBeGreaterThanOrEqual(50);
    expect(spacingPx).toBeLessThanOrEqual(75);
    for (const v of lines) expect(v % step).toBe(0);
  });

  it("time labels: epoch-aligned regular cadence", () => {
    const intervalMs = 15 * 60_000;
    const times = Array.from({ length: 96 },
      (_, i) => 1_700_000_000_000 + i * intervalMs);
    const idx = alignedTimeLabelIndices(times, intervalMs, 4, 10, 90);
    expect(idx.length).toBeGreaterThan(10);
    const gaps = idx.slice(1).map((v, i) => v - idx[i]!);
    // Regular rhythm: every gap is the cadence (first may be short
    // only if the window starts mid-bucket — here aligned start).
    for (const gap of gaps) expect(gap).toBe(4);
    expect(alignedTimeLabelIndices(times, 0, 4, 0, 10)).toEqual([]);
  });

  it("watch column budget: BTC last price fits the 300px dock", () => {
    const c = DOCK_WATCH_COLUMNS;
    expect(c.last).toBe(70);
    expect(c.spark).toBe(34);
    const fixed = c.padding * 2 + c.last + c.change + c.spark
      + c.remove + c.gap * 3;
    expect(fixed + dockWatchSymbolPx()).toBe(DOCK_WIDTH_PX);
    expect(dockWatchSymbolPx()).toBe(88);
    expect(dockWatchSymbolPx()).toBeGreaterThanOrEqual(c.symbolMin);
  });
});
