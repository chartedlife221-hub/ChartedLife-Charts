import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.23.3 R:R summary always visible on-plot", () => {
  it("fit-aware variants + alwaysShow + on-plot gate wired", () => {
    expect(canvas).toContain("positionSummaryLayout(A.x, widths, g.plotW)");
    expect(canvas).toContain("if (A.x >= 0 && A.x <= g.plotW)");
    expect(canvas).toContain("align: at.align, alwaysShow: true");
    expect(canvas).toContain("`${rrText} · ${pct}`");
  });
  it("version v0.23.3 EN/AR + changelog", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.18");
    expect(makeT("ar")("appVersion")).toContain("v0.36.18");
    expect(changelog).toContain("## v0.23.3");
  });
});
