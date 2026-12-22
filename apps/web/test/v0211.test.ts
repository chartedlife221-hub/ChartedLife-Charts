import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
describe("v0.21.1 chevrons removed completely", () => {
  it("no chevron/pill/tap-fit chrome on chart", () => {
    expect(canvas).not.toContain("edge-chevron");
    expect(canvas).not.toContain("chevronTap");
    expect(canvas).not.toContain("fitMarks");
    expect(css).not.toContain(".edge-chevron");
    expect(i18n).not.toContain("offscreenAbove");
    expect(i18n).not.toContain("▲");
  });
  it("counts remain CLATS panel only", () => {
    expect(app).toContain('t("clatsCounts"');
    expect(canvas).toContain("onClatsStatus?.({ offscreen: offscreenMarks, hidden: hiddenLabels })");
    expect(i18n.match(/clatsCounts:/g)).toHaveLength(2);
  });
  it("version superseded by v0.22.0 EN/AR", () => {
    expect(i18n.match(/v0\.30\.10/g)).toHaveLength(2);
  });
});
