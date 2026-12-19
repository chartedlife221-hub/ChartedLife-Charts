import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// v0.20.1 live-audit fixes guards.
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const tail = css.slice(css.lastIndexOf("v0.20.1 live-audit"));

describe("v0.20.1 audit fixes", () => {
  it("overlay indicators band-clipped in data space before stroking", () => {
    expect(canvas).toContain("polylineBandPaths(points, 0, g.priceH)");
    // The old unclipped overlay stroke path is gone.
    expect(canvas).not.toContain('if (inst.kind === "vwap") started = false');
  });
  it("drawings/CLATS/draft paint inside price-pane clip, labels after", () => {
    const clipAt = canvas.indexOf("end drawings price-pane clip");
    const overlayAt = canvas.indexOf("for (const d of p.overlay");
    const draftAt = canvas.indexOf("if (draft) drawOne(draft, true);");
    const labelsAt = canvas.indexOf("const selection = selectAnchoredLabels");
    expect(overlayAt).toBeGreaterThan(-1);
    expect(draftAt).toBeGreaterThan(overlayAt);
    expect(clipAt).toBeGreaterThan(draftAt);
    expect(labelsAt).toBeGreaterThan(clipAt);
    // Clip opens before the overlay loop.
    const openAt = canvas.lastIndexOf("ctx.rect(0, 0, g.plotW, g.priceH); ctx.clip();", overlayAt);
    expect(openAt).toBeGreaterThan(-1);
    expect(openAt).toBeLessThan(overlayAt);
  });
  it("last-price line and vline stop at the price pane", () => {
    expect(canvas).toContain("if (lastY >= 0 && lastY <= g.priceH)");
    expect(canvas).not.toContain("g.priceH + g.volH); ctx.stroke()");
  });
  it("Pulse chips cannot shrink under nowrap contents, EN/AR same", () => {
    expect(tail).toContain(".pulse-strip{flex-wrap:wrap;overflow:visible}");
    expect(tail).toContain(".pulse-chip{flex:0 1 auto;min-width:0;max-width:100%");
    expect(tail).toContain('[dir="rtl"] .pulse-chip{flex:0 1 auto}');
    expect(tail).toContain(".pulse-chip b,.pulse-chip span{min-width:0;overflow:hidden;text-overflow:ellipsis");
    expect(tail).toContain(".pulse-distance{flex:0 1 auto;min-width:0;max-width:min(76vw,360px)");
  });
  it("distance chip colon spaced via flex gap (whitespace node drops)", () => {
    expect(tail).toContain("gap:4px}");
  });
  it("rail physical-left in RTL by design, pinned", () => {
    expect(tail).toContain('[dir="rtl"] .tool-rail{left:0;right:auto}');
  });
});
