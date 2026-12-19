import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
describe("v0.20.4 user label always visible guards", () => {
  it("user tool label and text drawing are alwaysShow at top priority", () => {
    // Regression: hline label invisible after Save until dragged.
    expect(canvas).toContain("priority: 6, align: anchor.align, alwaysShow: true");
    expect(canvas).toContain("priority: 6, alwaysShow: true");
    // Own price tag stays below the user label.
    expect(canvas).toContain("text: fmt(d.a.price)");
    expect(canvas).not.toContain("priority: 4, align: anchor.align");
  });
  it("user labels paint last, after the hidden-count chip", () => {
    const chip = canvas.indexOf("const chip = `+${totalHidden}");
    const pinnedPaint = canvas.indexOf("if (byId.get(placed.id)!.alwaysShow) paintLabel(placed);");
    const systemPaint = canvas.indexOf("if (!byId.get(placed.id)!.alwaysShow) paintLabel(placed);");
    expect(systemPaint).toBeGreaterThan(-1);
    expect(chip).toBeGreaterThan(systemPaint);
    expect(pinnedPaint).toBeGreaterThan(chip);
  });
});
