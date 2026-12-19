import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
describe("v0.20.9 chevron placement clear zones", () => {
  it("top chevron below control pills, left of price axis", () => {
    expect(css).toContain(".edge-chevron.top{top:64px}");
    expect(css).not.toContain(".edge-chevron.top{top:0}");
    expect(css).toContain("left:calc(50% - 72px)");
  });
  it("bottom chevron above zoom/realtime row and volume edge", () => {
    // zoom row: bottom:54px + 44px tall intrudes ~40px into price
    // pane; priceH-104 leaves chevron bottom 60px above pane bottom.
    expect(canvas).toContain("Math.max(112, geom().priceH - 104)");
    expect(canvas).not.toContain("priceH - 46");
  });
  it("opacity idle .55, gesturing .95 with stronger backing", () => {
    expect(css).toContain("opacity:.55");
    expect(css).toContain(".edge-chevron.gesturing{opacity:.95}");
    expect(css).toContain(".edge-chevron.gesturing span{background:rgba(16,21,29,.88)}");
    expect(canvas).toContain("markGesture");
  });
  it("version bumped EN/AR", () => {
    expect(i18n.match(/v0\.20\.10/g)).toHaveLength(2);
  });
});
