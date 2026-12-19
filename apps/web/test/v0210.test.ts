import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
describe("v0.20.10 chevron tap-fit reliable", () => {
  it("fit on pointerdown stopPropagation, click fallback both chevrons", () => {
    expect(canvas).toContain("const chevronTap");
    expect(canvas).toContain("e.stopPropagation()");
    expect(canvas.match(/onPointerDown=\{chevronTap\} onClick=\{chevronTap\}/g)).toHaveLength(2);
    expect(canvas).not.toContain("onClick={fitMarks}");
  });
  it("z38 above canvas/pills below panels, explicit hit handling 56x44", () => {
    expect(css).toContain("z-index:38;pointer-events:auto;touch-action:manipulation");
    expect(css).toContain("width:56px;height:44px");
    expect(css).toContain(".edge-chevron span{pointer-events:none;");
  });
  it("gesture brightening wired pan/zoom incl zoom buttons", () => {
    expect(canvas).toContain("markGesture();\n    viewTouchedRef.current = true;");
    expect(css).toContain(".edge-chevron.gesturing{opacity:.95}");
    expect(canvas).toContain('"edge-chevron top gesturing"');
  });
  it("version bumped EN/AR", () => {
    expect(i18n.match(/v0\.20\.10/g)).toHaveLength(2);
  });
});
