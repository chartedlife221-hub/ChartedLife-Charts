import { describe, expect, it } from "vitest";
import {
  GOLD_GAP_OPTIONS, clatsLabelX, findGapsForInterval, goldMarketClosedAt,
  isExpectedGoldMissing, selectAnchoredLabels, type Candle,
} from "@chartedlife/chart-engine";
import { analyzeChart, usableCandles } from "@chartedlife/clats-core";
import { makeT } from "../src/i18n.js";

const M15 = 900_000, H1 = 3_600_000;
// Fri 2026-12-18 12:00 UTC -> Tue 2026-12-22 12:00 UTC, trading bars only.
function goldBars(step: number): Candle[] {
  const out: Candle[] = [];
  const start = Date.UTC(2026, 11, 18, 12), end = Date.UTC(2026, 11, 23, 12);
  let price = 3600;
  for (let t = start; t <= end; t += step) {
    if (goldMarketClosedAt(t)) continue;
    price = 3600 + Math.sin(out.length / 9) * 25 + (out.length % 37);
    out.push({ time: t, open: price, high: price + 3, low: price - 3,
      close: price + 1, volume: 10, closed: true });
  }
  return out;
}

describe("v0.36.10 XAUUSD market breaks + CLATS labels", () => {
  it("version", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.10");
    expect(makeT("ar")("appVersion")).toContain("v0.36.10");
  });
  it("gold closures: daily break + weekend, DST-aware ET", () => {
    // Mon 2026-12-21 22:30 UTC = 17:30 ET daily break; 20:30 UTC open.
    expect(goldMarketClosedAt(Date.UTC(2026, 11, 21, 22, 30))).toBe(true);
    expect(goldMarketClosedAt(Date.UTC(2026, 11, 21, 20, 30))).toBe(false);
    // Sat closed; Sun 22:00 UTC (17 ET) closed, Sun 23:30 UTC open.
    expect(goldMarketClosedAt(Date.UTC(2026, 11, 19, 15))).toBe(true);
    expect(goldMarketClosedAt(Date.UTC(2026, 11, 20, 22))).toBe(true);
    expect(goldMarketClosedAt(Date.UTC(2026, 11, 20, 23, 30))).toBe(false);
    // Summer DST: break 21:00-22:00 UTC.
    expect(goldMarketClosedAt(Date.UTC(2026, 6, 20, 21, 30))).toBe(true);
    expect(isExpectedGoldMissing(Date.UTC(2026, 11, 21, 22, 15))).toBe(true);
    expect(isExpectedGoldMissing(Date.UTC(2026, 11, 21, 15, 0))).toBe(false);
  });
  it("gap banner: closures silent, real missing bar still warns", () => {
    const bars = goldBars(M15);
    expect(findGapsForInterval(bars, "15m").length).toBeGreaterThan(100);
    expect(findGapsForInterval(bars, "15m", GOLD_GAP_OPTIONS)).toEqual([]);
    const holed = bars.filter((c) => c.time !== Date.UTC(2026, 11, 21, 15, 0));
    expect(findGapsForInterval(holed, "15m", GOLD_GAP_OPTIONS))
      .toEqual([Date.UTC(2026, 11, 21, 15, 0)]);
    // Daily bars: Sat/Sun opens are not gaps, missing Monday is.
    const daily = [18, 21, 22].map((d) => ({ time: Date.UTC(2026, 11, d),
      open: 1, high: 2, low: 0.5, close: 1.5, volume: 1, closed: true }));
    expect(findGapsForInterval(daily, "1d", GOLD_GAP_OPTIONS)).toEqual([]);
  });
  it("CLATS segment spans breaks/weekend; real gap still cuts", () => {
    const bars = goldBars(H1);
    expect(bars.length).toBeGreaterThan(50);
    // Without closure awareness the segment restarts after the break.
    expect(usableCandles(bars, H1).length).toBeLessThan(bars.length);
    expect(usableCandles(bars, H1, isExpectedGoldMissing)).toHaveLength(bars.length);
    const r = analyzeChart(bars, H1, { isExpectedMissing: isExpectedGoldMissing });
    expect(r.candlesUsed).toBe(bars.length);
    expect(r.marks.length).toBeGreaterThan(0);
    const holed = bars.filter((c) => c.time !== Date.UTC(2026, 11, 22, 10));
    expect(usableCandles(holed, H1, isExpectedGoldMissing).length)
      .toBeLessThan(bars.length - 1);
  });
  it("CLATS label x inside plot phone+desktop, selection places it", () => {
    for (const plotW of [320, 1440]) {
      const x = clatsLabelX(-4000, 110, plotW); // anchor far left of viewport
      expect(x).toBeGreaterThanOrEqual(60);
      expect(x + 110).toBeLessThanOrEqual(plotW);
      const sel = selectAnchoredLabels(
        [{ id: "r", x, y: 100, width: 110, height: 12, priority: 3 }],
        { visibleTop: 0, visibleBottom: 400, visibleLeft: 54, visibleRight: plotW });
      expect(sel.placed).toHaveLength(1);
      // Old behaviour: anchored off-plot -> excluded, line unlabeled.
      const old = selectAnchoredLabels(
        [{ id: "r", x: -4000, y: 100, width: 110, height: 12, priority: 2 }],
        { visibleTop: 0, visibleBottom: 400, visibleLeft: 54, visibleRight: plotW });
      expect(old.placed).toHaveLength(0);
    }
    expect(clatsLabelX(500, 110, 1440)).toBe(500); // in-plot anchor untouched
  });
});
