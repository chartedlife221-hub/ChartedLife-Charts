import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
describe("v0.20.2 label stability guards", () => {
  it("user labels never enter system deconfliction", () => {
    expect(canvas).toContain('l.lane === "user"');
    expect(canvas).toContain('l.lane !== "user"');
    expect(canvas).toContain('lane: "user"');
  });
  it("system gap fixed, no focusY reshuffle", () => {
    expect(canvas).toContain("const labelGap = 19");
    expect(canvas).not.toContain("focusY: lastY");
    expect(canvas).not.toContain("clusterNearLabels(labelQueue, 28, lastY)");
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
