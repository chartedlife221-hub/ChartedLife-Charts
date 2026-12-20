import { describe, expect, it } from "vitest";
import { positionSummaryLayout } from "../src/geometry.js";
import { anchoredLabelBox, selectAnchoredLabels } from "../src/labels.js";

// Live phone audit v0.23.2 FAIL: R:R summary missing mid-chart,
// near rail, and Arabic mid-chart; flipped OK at right axis.
// Root cause: real phone CSS plot ~296px (360 screen - 64 axis),
// not 460px. Full summary ~185px fits neither side of a mid entry.
describe("v0.23.3 summary always visible on-plot (real phone geometry)", () => {
  const plotW = 296, visibleLeft = 54; // 360px CSS phone, 64px axis
  // Variant widths at 600 11.5px: full / R:R+pct / R:R only.
  const EN = [185, 108, 56];
  const AR = [168, 108, 56]; // صفقة شراء · R:R 2.00 · +0.95%

  const place = (entryX: number, widths: number[], extra: object[] = []) => {
    const at = positionSummaryLayout(entryX, widths, plotW, visibleLeft);
    const sel = selectAnchoredLabels([
      { id: "summary", x: at.x, y: 116, width: widths[at.variant]!, height: 12, priority: 5, align: at.align, alwaysShow: true },
      { id: "entry", x: entryX + 12, y: 96, width: 110, height: 12, priority: 4 },
      { id: "target", x: entryX + 12, y: 56, width: 110, height: 12, priority: 4 },
      { id: "stop", x: entryX + 12, y: 128, width: 130, height: 12, priority: 4 },
      ...extra,
    ] as never, { visibleLeft, visibleRight: plotW });
    return { at, sel };
  };

  it.each([60, 80, 110, 140, 150, 170, 200, 240, 280, 296])(
    "EN entry x=%i: summary placed, box inside visible plot", (entryX) => {
      const { at, sel } = place(entryX, EN);
      expect(sel.placed.map((p) => p.id)).toContain("summary");
      const box = anchoredLabelBox({ x: at.x, y: 116, width: EN[at.variant]!, height: 12, align: at.align });
      expect(box.left).toBeGreaterThanOrEqual(visibleLeft);
      expect(box.right).toBeLessThanOrEqual(plotW);
    });

  it.each([60, 110, 150, 200, 280])(
    "AR entry x=%i: summary placed inside visible plot", (entryX) => {
      const { at, sel } = place(entryX, AR);
      expect(sel.placed.map((p) => p.id)).toContain("summary");
      const box = anchoredLabelBox({ x: at.x, y: 116, width: AR[at.variant]!, height: 12, align: at.align });
      expect(box.left).toBeGreaterThanOrEqual(visibleLeft);
      expect(box.right).toBeLessThanOrEqual(plotW);
    });

  it("mid-chart chooses a fitting shorter variant, not exclusion", () => {
    const { at } = place(150, EN);
    expect(at.variant).toBeGreaterThan(0); // full 185 fits neither side
    expect(EN[at.variant]).toBeLessThanOrEqual(108);
  });

  it("summary wins collisions vs Entry/Target/Stop and user label", () => {
    // Selected state: user label + stop label overlap summary area.
    const { sel } = place(150, EN, [
      { id: "user", x: 150, y: 116, width: 90, height: 12, priority: 6, alwaysShow: true },
    ]);
    expect(sel.placed.map((p) => p.id)).toContain("summary");
  });

  it("desktop-width plot keeps full variant", () => {
    const at = positionSummaryLayout(900, EN, 1824, visibleLeft);
    expect(at.variant).toBe(0);
    expect(at.align).toBe("left");
  });
});
