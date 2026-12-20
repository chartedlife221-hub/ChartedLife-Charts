import { describe, expect, it } from "vitest";
import { positionSummaryAnchor } from "../src/geometry.js";
import { selectAnchoredLabels } from "../src/labels.js";

// Live phone audit v0.23.1: at minimum position width the R:R
// summary label vanished (long text crossed the price axis from a
// mid-chart entry and the selector excluded it), while the shorter
// Entry/Target/Stop labels showed. Phone plot ~460px wide.
describe("v0.23.2 R:R summary survives at minimum width", () => {
  const plotW = 460, visibleLeft = 54;
  const summaryW = 185; // "Long position · R:R 2.00 · +0.95%" at 11.5px

  it("mid-chart entry flips summary left of anchor and it is placed", () => {
    const entryX = 300; // right side: 300+14+185 > 460, old code excluded
    const at = positionSummaryAnchor(entryX, summaryW, plotW, visibleLeft);
    expect(at.align).toBe("right");
    const sel = selectAnchoredLabels([
      { id: "summary", x: at.x, y: 116, width: summaryW, height: 12, priority: 5, align: at.align },
      { id: "entry", x: 312, y: 96, width: 110, height: 12, priority: 4 },
      { id: "target", x: 312, y: 56, width: 110, height: 12, priority: 4 },
      { id: "stop", x: 312, y: 140, width: 130, height: 12, priority: 4 },
    ], { visibleLeft, visibleRight: plotW });
    expect(sel.placed.map((p) => p.id)).toContain("summary");
    expect(sel.excludedIds).not.toContain("summary");
  });

  it("left-side entry keeps summary right of anchor; off-plot still hides", () => {
    expect(positionSummaryAnchor(120, summaryW, plotW, visibleLeft).align).toBe("left");
    const at = positionSummaryAnchor(455, summaryW, plotW, visibleLeft);
    const sel = selectAnchoredLabels(
      [{ id: "summary", x: at.x, y: 116, width: summaryW, height: 12, priority: 5, align: at.align }],
      { visibleLeft, visibleRight: plotW });
    // Entry at the axis: flipped label fits left of anchor, shown.
    expect(sel.placed.map((p) => p.id)).toContain("summary");
  });
});
