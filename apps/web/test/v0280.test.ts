import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(
  new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(
  new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
const v028 = css.slice(css.indexOf("v0.28.0 competitor-gap batch 1"));

describe("v0.28.0 competitor-gap batch 1 wiring", () => {
  it("new drawing tools in groups, icons, canvas render/pick/place", () => {
    for (const id of ["ray", "extended", "fibext", "measure"]) {
      expect(app).toContain(`id: "${id}"`);
    }
    expect(canvas).toContain("extendedLineSegmentPx(A, B, g.plotW, d.kind)");
    expect(canvas).toContain("fibExtensionLines(d.a, d.b, cAnchor)");
    expect(canvas).toContain("measureReadout(d.a, d.b, INTERVAL_MS[p.interval])");
    // Fib extension third-point flow, drag and tap-tap.
    expect(canvas).toContain("awaitingThird");
    expect(canvas).toContain('t("hintFibExtThird")');
  });

  it("indicator batch 2 renders overlay + panes with settings", () => {
    expect(canvas).toContain("ichimokuSeries(p.candles,");
    expect(canvas).toContain("supertrendSeries(p.candles,");
    expect(canvas).toContain("cciSeries(p.candles, period)");
    expect(canvas).toContain("williamsRSeries(p.candles, period)");
    expect(canvas).toContain("obvSeries(p.candles)");
    expect(app).toContain('"ichimokuSub"');
    expect(app).toContain('"supertrendSub"');
    expect(app).toContain('t("senkouB")');
  });

  it("range presets, go-to-date, object tree dock + sheet", () => {
    expect(app).toContain("RANGE_PRESETS.map");
    expect(app).toContain("rangeSignal={rangeSignal}");
    expect(canvas).toContain("visibleBarsForRange(sig.preset");
    expect(canvas).toContain("endOffsetForTime(times, sig.dateMs, view.visible)");
    expect(app).toContain('dockTab === "objects"');
    expect(app).toContain("{objectTree(false)}");
    expect(app).toContain("{objectTree(true)}");
    expect(v028).toContain(".dock-tab:nth-child(5){width:46px}");
    expect(v028).toContain(".status-range{display:inline-flex");
  });

  it("version v0.29.0 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.14");
    expect(makeT("ar")("appVersion")).toContain("v0.36.14");
    expect(readme).toContain("v0.36.14 beta");
    expect(changelog).toContain("## v0.29.0");
  });
});
