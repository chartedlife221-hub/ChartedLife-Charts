import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.30.3 best-of-best wiring", () => {
  it("version EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.13");
    expect(makeT("ar")("appVersion")).toContain("v0.36.13");
    expect(readme).toContain("v0.36.13 beta");
    expect(changelog).toContain("## v0.30.0");
  });
  it("compare, renko/baseline, avwap/vrvp render paths", () => {
    expect(app).toContain("aggregateCandles(compareCandles, customInterval.factor)");
    expect(canvas).toContain("compareSeries(p.candles, p.compareCandles");
    expect(canvas).toContain('chartType === "renko"');
    expect(canvas).toContain('chartType === "baseline"');
    expect(canvas).toContain("anchoredVwapSeries");
    expect(canvas).toContain("volumeProfileVisible(p.candles, g.start, g.end");
    expect(app).toContain('["renko", "typeRenko"]');
  });
  it("data window, csv, templates, journal, explanation, custom", () => {
    expect(app).toContain('t("dataWindow")');
    expect(app).toContain("candlesToCsv(displayCandles)");
    expect(app).toContain("chartedlife.indTemplates");
    expect(app).toContain("chartedlife.journal");
    expect(app).toContain("explainAlert(");
    expect(app).toContain("parseCustomInterval(customDraft)");
    expect(app).toContain("heatIntensity(tick.changePct)");
    expect(makeT("ar")("compareTitle")).not.toBe(makeT("en")("compareTitle"));
  });
});
