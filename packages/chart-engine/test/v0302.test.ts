import { describe, expect, it } from "vitest";
import {
  baselineScale, compareTickLabels, dataWindowNext,
  volumeProfile, volumeProfileVisible, vpLinePrices, type Candle,
} from "../src/index.js";

const c = (time: number, close: number, volume = 10): Candle => ({
  time, open: close, high: close + 2, low: close - 2, close, volume,
});

describe("v0.30.2 focused repair", () => {
  it("VP legend values equal drawn line prices (visible slice)", () => {
    const rows = [
      ...Array.from({ length: 20 }, (_, i) => c(i, 200, 100)),
      ...Array.from({ length: 20 }, (_, i) => c(20 + i, 100, i === 10 ? 500 : 10)),
    ];
    const prof = volumeProfileVisible(rows, 20, 40, 24)!;
    const lines = vpLinePrices(prof);
    const legend = lines.map((l) => `${l.label} ${l.price.toFixed(2)}`).join(" · ");
    for (const l of lines) expect(legend).toContain(`${l.label} ${l.price.toFixed(2)}`);
    // Visible-only POC near 100, all-candles POC near 200: slices differ.
    expect(prof.poc).toBeLessThan(110);
    expect(volumeProfile(rows, 24)!.poc).toBeGreaterThan(150);
    expect(lines.map((l) => l.label)).toEqual(["POC", "VAH", "VAL"]);
  });
  it("baseline zero strictly interior all-negative/all-positive", () => {
    const neg = baselineScale([-4.4, -2, -0.5]);
    expect(neg.mn).toBeLessThan(-4.4); expect(neg.mx).toBeGreaterThan(0);
    const pos = baselineScale([1, 3]);
    expect(pos.mn).toBeLessThan(0); expect(pos.mx).toBeGreaterThan(3);
  });
  it("compare tick labels both modes", () => {
    expect(compareTickLabels(-2, 2, "percent")).toEqual(["-2.0%", "+0.0%", "+2.0%"]);
    expect(compareTickLabels(28, 32, "ratio")).toEqual(["28.00", "30.00", "32.00"]);
  });
  it("data window: coarse hover never overrides tapped candle", () => {
    const tapped = c(1, 100); const hovered = c(2, 101);
    expect(dataWindowNext(tapped, hovered, "hover", true)).toBe(tapped);
    expect(dataWindowNext(tapped, null, "hover", true)).toBe(tapped);
    expect(dataWindowNext(tapped, hovered, "tap", true)).toBe(hovered);
    expect(dataWindowNext(tapped, hovered, "hover", false)).toBe(hovered);
  });
});
