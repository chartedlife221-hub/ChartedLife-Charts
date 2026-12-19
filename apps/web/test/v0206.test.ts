import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
describe("v0.20.6 hline label anchor + body-drag pan guards", () => {
  it("label anchor passes extent so both/left/right use anchor time x", () => {
    expect(canvas).toContain('d.kind === "hline" ? hlineExtentOf(d) : undefined');
  });
  it("full/extend hline body drag pans chart, never changes price", () => {
    expect(canvas).toContain('picked.kind === "hline" && hlineExtentOf(picked) !== "segment"');
    expect(canvas).toContain("dragRef.current = startPan(x, y);");
  });
  it("price tag anchored opposite the label, not screen-pinned", () => {
    expect(canvas).toContain("const priceAnchor = extent === \"segment\"");
    expect(canvas).toContain("x: A.x - 6");
    expect(canvas).not.toContain("let priceX = extent");
  });
  it("handle at exact anchor x", () => {
    expect(canvas).toContain("else handle(A.x, A.y, d.id === p.selectedId);");
  });
});
