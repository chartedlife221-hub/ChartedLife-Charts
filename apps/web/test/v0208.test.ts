import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
describe("v0.20.8 kill pill, edge chevrons", () => {
  it("pill, dot and 4s timer deleted entirely", () => {
    expect(canvas).not.toContain("quiet-pill");
    expect(canvas).not.toContain("pillExpanded");
    expect(canvas).not.toContain("quietTotal");
    expect(css).not.toContain(".quiet-pill");
    expect(i18n).not.toContain("quietStatus");
  });
  it("directional chevrons split above/below, tap fits", () => {
    expect(canvas).toContain("offAbove");
    expect(canvas).toContain("offBelow");
    expect(canvas).toContain("▲{offAbove}");
    expect(canvas).toContain("▼{offBelow}");
    expect(canvas).toContain('onPointerDown={chevronTap}');
    expect(canvas).toContain('t("offscreenAbove"');
    expect(canvas).toContain('t("offscreenBelow"');
  });
  it("faint idle, clearer gesturing, >=40px hit area, plot edge", () => {
    expect(css).toContain(".edge-chevron{");
    expect(css).toContain("height:44px;min-height:44px");
    expect(css).toContain("opacity:.55"); // v0.20.10 idle raised
    expect(css).toContain(".edge-chevron.gesturing{opacity:.95}");
    expect(canvas).toContain("markGesture");
    expect(canvas).toContain("geom().priceH - 104"); // v0.20.10 above zoom row
  });
  it("counts in CLATS panel only EN/AR, legend teaches chevrons", () => {
    expect(app).toContain('t("clatsCounts"');
    expect(app).toContain("onClatsStatus={handleClatsStatus}");
    expect(canvas).toContain("onClatsStatus?.({ offscreen: offscreenMarks, hidden: hiddenLabels })");
    expect(i18n.match(/clatsCounts:/g)).toHaveLength(2);
    expect(i18n.match(/offscreenAbove:/g)).toHaveLength(2);
    expect(i18n.match(/offscreenBelow:/g)).toHaveLength(2);
    expect(i18n).toContain("▲▼ marks off-screen, tap to fit");
    expect(i18n).toContain("v0.20.10");
  });
});
