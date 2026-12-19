import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
describe("superseded by v0.21.1 chevron removal", () => {
  it("no chevron chrome remains", () => {
    expect(canvas).not.toContain("edge-chevron");
    expect(css).not.toContain(".edge-chevron");
    expect(i18n).not.toContain("tap to fit");
  });
});
