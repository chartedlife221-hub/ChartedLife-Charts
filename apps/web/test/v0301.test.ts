import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.30.3 repair wiring", () => {
  it("version EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.12");
    expect(makeT("ar")("appVersion")).toContain("v0.36.12");
    expect(readme).toContain("v0.36.12 beta");
    expect(changelog).toContain("## v0.30.3");
  });
  it("ratio/compare, custom interval, persistent data window", () => {
    expect(canvas).toContain("compareVisibleValues(cmp, g.start, g.end)");
    expect(canvas).toContain("compareScaleTicks(mn, mx)");
    expect(app).toContain("compareQuery");
    expect(app).toContain("displayIntervalLabel");
    expect(app).toContain("findGapsMs(displayCandles, customInterval.ms,");
    expect(app).toContain('t("customIntervalRemove")');
    expect(app).toContain("keyedDataWindowNext(prev, hoverKey, c, \"hover\"");
    expect(canvas).toContain("candleTimeRemainingMs(last.time, p.customIntervalMs, now)");
  });
  it("watchlist, renko/baseline, vp/avwap", () => {
    expect(app).toContain("heatmapOn");
    expect(app).toContain('t("watchSortScope")');
    expect(css).toContain("grid-template-columns:minmax(64px,1fr) 62px 52px 46px");
    expect(app).toContain("renkoBrickPct");
    expect(canvas).toContain("renkoBrickFromPct(p.candles, brickPct)");
    expect(canvas).toContain('"#26c6da"');
    expect(canvas).toContain("vpLinePrices(prof)");
    expect(canvas).toContain('t("avwapAnchor")');
    expect(app).toContain('t("avwapReanchor")');
    expect(makeT("ar")("heatmap")).not.toBe(makeT("en")("heatmap"));
  });
});
