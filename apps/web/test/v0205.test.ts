import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const toolbar = readFileSync(new URL("../src/chart/DrawingToolbar.tsx", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
describe("v0.20.5 hline extent guards", () => {
  it("canvas paints/hits only the extent span", () => {
    expect(canvas).toContain("hlineSpanPx(hlineExtentOf(d), A, B, g.plotW)");
    expect(canvas).toContain("distanceToSegment(x, y, sp.x1, A.y, sp.x2, A.y)");
  });
  it("segment endpoints drag horizontally, price locked", () => {
    expect(canvas).toContain('hlineExtentOf(d) === "segment"');
    expect(canvas).toContain("price: d.a.price");
  });
  it("docked sheet offers all four extents", () => {
    for (const k of ["extentBoth", "extentLeft", "extentRightFull", "extentSegment"])
      expect(toolbar).toContain(k);
  });
  it("choosing segment creates two time anchors", () => {
    expect(app).toContain('patch.hlineExtent === "segment"');
    expect(app).toContain("20 * INTERVAL_MS[interval]");
  });
});
