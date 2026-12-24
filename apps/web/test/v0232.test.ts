import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.23.2 R:R label + desktop minors", () => {
  it("summary label anchored to fitting side, priority 5", () => {
    expect(canvas).toContain("positionSummaryLayout(A.x, widths, g.plotW)");
    expect(canvas).toContain("align: at.align, alwaysShow: true");
    expect(canvas).toContain("x1 + 12"); // labels clear selection handle
  });
  it("desktop a11y wording click, phone tap, EN/AR", () => {
    expect(app).toContain('finePointer ? "clickAgainDeselect" : "tapAgainDeselect"');
    expect(app).toContain('finePointer ? "barReplayFreeClick" : "barReplayFree"');
    expect(makeT("en")("clickAgainDeselect", { label: "Fibonacci" })).toContain("click again");
    expect(makeT("ar")("clickAgainDeselect", { label: "x" })).toContain("انقر");
  });
  it("version v0.23.2 EN/AR + changelog", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(changelog).toContain("## v0.23.2");
  });
});
