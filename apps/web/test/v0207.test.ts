import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
describe("v0.20.7 quiet chart guards", () => {
  it("legend once: persisted dismissal across symbols/sessions, auto-hide", () => {
    expect(app).toContain('loadStored("chartedlife.clatsLegendSeen")');
    expect(app).toContain('saveJson("chartedlife.clatsLegendSeen", true)');
    expect(app).toContain("setTimeout(dismissLegend, 8000)");
    expect(app).not.toContain("legendDismissed");
  });
  it("legend x hit-testable above canvas", () => {
    expect(css).toContain(".clats-legend{pointer-events:auto;z-index:30}");
  });
  it("explanation inside CLATS panel EN/AR", () => {
    expect(app).toContain('t("clatsLegendExplain")');
    expect(i18n.match(/clatsLegendExplain:/g)).toHaveLength(2);
    expect(i18n.match(/hiddenLabels:/g)).toHaveLength(2);
  });
  it("one merged pill, separate chips removed, collapses to dot", () => {
    expect(canvas).toContain("quietTotal = offscreenMarks + hiddenLabels");
    expect(canvas).toContain("quiet-pill");
    expect(canvas).not.toContain("offscreen-marks");
    expect(canvas).not.toContain("labels hidden — zoom in`");
    expect(canvas).toContain("setTimeout(() => setPillExpanded(false), 4000)");
    expect(canvas).toContain("if (!pillExpanded)");
    expect(canvas).toContain("fitMarks()");
  });
});
