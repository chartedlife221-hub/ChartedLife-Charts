import { describe, expect, it } from "vitest";
import { axisTagRect, clampLabelX } from "../src/index.js";

describe("v0.20.0 text + axis tag geometry", () => {
  it("text box clamped so full string stays in plot", () => {
    // Anchor near right edge, 90px text, 300px plot: shifts left.
    expect(clampLabelX(280, 90, 300)).toBe(202);
    expect(clampLabelX(10, 90, 300)).toBe(58); // clear of rail
    expect(clampLabelX(120, 90, 300)).toBe(120); // untouched inside
    // Wider than plot: pinned at rail, start never lost.
    expect(clampLabelX(200, 400, 300)).toBe(58);
  });
  it("axis tags inset from canvas edge", () => {
    const r = axisTagRect(300, 72);
    expect(r.x).toBe(304);
    expect(r.x + r.w).toBe(368); // 4px margin inside 372 canvas
    expect(axisTagRect(300, 56).w).toBe(48);
  });
});
