import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
describe("v0.20.3 literal label anchoring guards", () => {
  it("no deconfliction displacement machinery remains", () => {
    for (const banned of [
      "layoutChartLabels", "clusterNearLabels", "labelCapacity",
      "placed.moved", "dedupe", "clusterKey",
    ]) expect(canvas).not.toContain(banned);
  });
  it("labels painted at exact placed anchor", () => {
    expect(canvas).toContain("labelBg(l.text, placed.x, placed.y");
    expect(canvas).toContain("ctx.fillText(l.text, placed.x, placed.y)");
    expect(canvas).toContain("selectAnchoredLabels(labelQueue");
  });
  it("no label clamps detach text from its tool", () => {
    expect(canvas).not.toContain("clampLabelX");
    expect(canvas).not.toContain("Math.max(58, A.x + 4)");
    expect(canvas).not.toContain("g.plotW - w - 52");
  });
  it("hidden labels counted, not moved", () => {
    expect(canvas).toContain("selection.hiddenIds.length");
    expect(canvas).toContain("hidden: hiddenLabels"); // v0.20.8 count to CLATS panel, no canvas chip
  });
});
