import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
describe("v0.30.2 focused repair wiring (version superseded)", () => {
  it("version EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.13");
    expect(makeT("ar")("appVersion")).toContain("v0.36.13");
    expect(readme).toContain("v0.36.13 beta");
    expect(changelog).toContain("## v0.30.3");
  });
  it("VP single source, compare ticks in plot, baseline zero", () => {
    expect(canvas).toContain("volumeProfileVisible(p.candles, g.start, g.end");
    expect(canvas).toContain("volumeProfileVisible(p.candles, gv.start, gv.end");
    expect(canvas).not.toContain("volumeProfile(p.candles,");
    expect(canvas).toContain("compareTickLabels(mn, mx");
    expect(canvas).toContain("ctx.fillRect(56, y - 8, 50, 15)");
    expect(canvas).toContain("baselineScale(nums)");
    expect(canvas).toContain('p.chartType !== "baseline" || i.kind === "vrvp"');
  });
  it("data window pin, lanes, watchlist sparkline yields", () => {
    expect(app).toContain("onTapCandle");
    expect(app).toContain('"Asia/Kuwait"');
    expect(app).toContain("GMT+3");
    expect(canvas).toContain("p.onTapCandle?.(p.candles[idx])");
    expect(css).toContain(".app.dock-open .watch-row .sparkline{display:none}");
    expect(css).toContain("minmax(64px,1fr) 62px 52px 46px");
  });
});
