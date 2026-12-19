import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
describe("v0.20.2 label stability guards (superseded by v0.20.3 anchoring)", () => {
  it("no lane split, no system deconfliction at all", () => {
    expect(canvas).not.toContain('lane: "user"');
    expect(canvas).toContain("selectAnchoredLabels(labelQueue");
  });
  it("no gap layout, no focusY reshuffle, no clustering", () => {
    expect(canvas).not.toContain("labelGap");
    expect(canvas).not.toContain("focusY");
    expect(canvas).not.toContain("clusterNearLabels");
    expect(canvas).not.toContain("layoutChartLabels");
  });
  it("selection does not change label priority", () => {
    expect(canvas).not.toContain("priority: selected ?");
  });
});
const toolbar = readFileSync(new URL("../src/chart/DrawingToolbar.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
describe("v0.20.2 adjustment UX guards", () => {
  it("label glyphs hit-test to the drawing", () => {
    expect(canvas).toContain("labelHitBox");
    expect(canvas).toContain("labelDist");
  });
  it("text handle hit matches drawn handle, fatter radius", () => {
    expect(canvas).toContain("A.y + 16)) <= 34");
  });
  it("Save closes, sheet compact while editing, step buttons", () => {
    expect(toolbar).toContain("onSave={() => setOpen(null)}");
    expect(toolbar).toContain("editing-text");
    expect(toolbar).toContain("dt-step");
    expect(css).toContain(".drawing-toolbar.docked.editing-text");
  });
});
