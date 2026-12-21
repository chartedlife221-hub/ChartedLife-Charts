import { describe, expect, it } from "vitest";
import {
  DOCK_TAB_WIDTHS, DOCK_WIDTH_PX, chartContextActions,
  contextMenuPlacement, crosshairPriceTagY, crosshairTimeTagX,
  dockTabBudgetPx, priceGridLines,
} from "../src/workspace.js";

describe("v0.27.0 D3 feel polish logic", () => {
  it("dock tab budget: full Watchlist label fits the 300px dock", () => {
    expect(dockTabBudgetPx()).toBe(0);
    const tabs = Object.values(DOCK_TAB_WIDTHS).reduce((a, b) => a + b, 0);
    expect(tabs + 16 + 28 + 8).toBe(DOCK_WIDTH_PX);
    // Widest share to the primary tab; every tab holds its label
    // at 12.5px (~7px/char EN, Arabic labels are shorter).
    expect(DOCK_TAB_WIDTHS.watch).toBeGreaterThanOrEqual(72);
    expect(DOCK_TAB_WIDTHS.watch).toBe(
      Math.max(...Object.values(DOCK_TAB_WIDTHS)));
    expect(DOCK_TAB_WIDTHS.layouts).toBeGreaterThanOrEqual(56);
  });

  it("crosshair tags centre on the crosshair, clamp only at edges", () => {
    // Zero displacement mid-plot: tag centre == hover coordinate.
    expect(crosshairPriceTagY(400, 800, 20) + 10).toBe(400);
    expect(crosshairTimeTagX(900, 1800, 120) + 60).toBe(900);
    // Edge clamp keeps the whole tag inside the plot.
    expect(crosshairPriceTagY(2, 800, 20)).toBe(0);
    expect(crosshairPriceTagY(798, 800, 20)).toBe(780);
    expect(crosshairTimeTagX(10, 1800, 120)).toBe(0);
    expect(crosshairTimeTagX(1790, 1800, 120)).toBe(1680);
    // Degenerate sizes never go negative.
    expect(crosshairPriceTagY(50, 10, 20)).toBe(0);
    expect(crosshairTimeTagX(50, 80, 120)).toBe(0);
  });

  it("price grid: nice steps at ~60px spacing on desktop heights", () => {
    // BTC-like range over an 800px price pane.
    const lines = priceGridLines(44000, 48000, 800, 60);
    expect(lines.length).toBeGreaterThanOrEqual(10);
    const step = lines[1]! - lines[0]!;
    const spacingPx = (step / 4000) * 800;
    expect(spacingPx).toBeGreaterThanOrEqual(45);
    expect(spacingPx).toBeLessThanOrEqual(80);
    for (const v of lines) {
      expect(v).toBeGreaterThanOrEqual(44000);
      expect(v).toBeLessThanOrEqual(48000);
      expect(v % step).toBe(0); // exact nice multiples
    }
    // Small-price symbol: fractional nice step, no float dust.
    const small = priceGridLines(0.42, 0.58, 700, 60);
    expect(small.length).toBeGreaterThanOrEqual(8);
    for (const v of small) expect(String(v)).not.toMatch(/000000|999999/);
    // Degenerate ranges are honest-empty.
    expect(priceGridLines(10, 10, 800)).toEqual([]);
    expect(priceGridLines(10, 5, 800)).toEqual([]);
    expect(priceGridLines(NaN, 5, 800)).toEqual([]);
  });

  it("context menu actions carry the price only when it is real", () => {
    expect(chartContextActions(46200.42)).toEqual(
      ["alert", "hline", "copyPrice", "reset", "snapshot"]);
    expect(chartContextActions(0)).toEqual(["reset", "snapshot"]);
    expect(chartContextActions(NaN)).toEqual(["reset", "snapshot"]);
    expect(chartContextActions(-5)).toEqual(["reset", "snapshot"]);
  });

  it("context menu never covers the price axis / live edge", () => {
    const W = 1920, H = 887, MW = 232, MH = 196, AXIS = 72;
    // Mid-chart click: anchored at the click.
    expect(contextMenuPlacement(600, 300, W, H, MW, MH, AXIS))
      .toEqual({ x: 600, y: 300 });
    // Click at the live edge: flips left, right edge clear of axis.
    const edge = contextMenuPlacement(1830, 300, W, H, MW, MH, AXIS);
    expect(edge.x + MW).toBeLessThanOrEqual(W - AXIS - 8);
    expect(edge.x).toBe(1830 - MW);
    // Bottom click flips up inside the wrap.
    const bottom = contextMenuPlacement(600, 860, W, H, MW, MH, AXIS);
    expect(bottom.y + MH).toBeLessThanOrEqual(H - 8);
    // Split pane (narrow wrap): still inside, axis still clear.
    const split = contextMenuPlacement(700, 800, 786, H, MW, MH, AXIS);
    expect(split.x).toBeGreaterThanOrEqual(8);
    expect(split.x + MW).toBeLessThanOrEqual(786 - AXIS - 8);
    expect(split.y + MH).toBeLessThanOrEqual(H - 8);
  });
});
