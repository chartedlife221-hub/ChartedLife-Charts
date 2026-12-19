import { describe, expect, it } from "vitest";
import { polylineBandPaths } from "../src/index.js";

// v0.20.1: EMA50 must never paint below the price pane into Volume.
// The band clip is in data space, independent of canvas clip state.
describe("v0.20.1 polyline band clip (EMA into Volume)", () => {
  const priceH = 600;
  it("cuts a line diving below the pane at the exact edge", () => {
    // EMA at left edge far below range, rising into the pane.
    const paths = polylineBandPaths(
      [{ x: 0, y: 900 }, { x: 100, y: 700 }, { x: 200, y: 500 }, { x: 300, y: 400 }],
      0, priceH,
    );
    expect(paths).toHaveLength(1);
    // Crossing y=600 halfway between x=100 (700) and x=200 (500).
    expect(paths[0]![0]).toEqual({ x: 150, y: 600 });
    expect(paths[0]!.at(-1)).toEqual({ x: 300, y: 400 });
    for (const path of paths) for (const pt of path) {
      expect(pt.y).toBeGreaterThanOrEqual(0);
      expect(pt.y).toBeLessThanOrEqual(priceH);
    }
  });
  it("fully below / above the pane paints nothing", () => {
    expect(polylineBandPaths([{ x: 0, y: 700 }, { x: 100, y: 800 }], 0, priceH)).toEqual([]);
    expect(polylineBandPaths([{ x: 0, y: -50 }, { x: 100, y: -10 }], 0, priceH)).toEqual([]);
  });
  it("exit and re-entry produce separate subpaths, no edge-hugging", () => {
    const paths = polylineBandPaths(
      [{ x: 0, y: 300 }, { x: 100, y: 900 }, { x: 200, y: 300 }],
      0, priceH,
    );
    expect(paths).toHaveLength(2);
    expect(paths[0]!.at(-1)!.y).toBe(600);
    expect(paths[1]![0]!.y).toBe(600);
  });
  it("null breaks the line (VWAP day / warm-up), inside points kept", () => {
    const paths = polylineBandPaths(
      [null, { x: 0, y: 100 }, { x: 50, y: 120 }, null, { x: 100, y: 200 }, { x: 150, y: 220 }],
      0, priceH,
    );
    expect(paths).toHaveLength(2);
    expect(paths[0]).toEqual([{ x: 0, y: 100 }, { x: 50, y: 120 }]);
  });
  it("degenerate band / non-finite points are safe", () => {
    expect(polylineBandPaths([{ x: 0, y: 1 }, { x: 1, y: 2 }], 10, 10)).toEqual([]);
    expect(polylineBandPaths([{ x: 0, y: NaN }, { x: 1, y: 2 }], 0, priceH)).toEqual([]);
  });
});
