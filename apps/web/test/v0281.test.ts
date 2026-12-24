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
const v0281 = css.slice(css.indexOf("v0.28.1 monthly/range polish"));

describe("v0.28.1 monthly/range polish wiring", () => {
  it("version v0.29.0 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(readme).toContain("v0.36.17 beta");
    expect(changelog).toContain("## v0.29.0");
  });

  it("axis/crosshair labels format by timeframe kind", () => {
    expect(canvas).toContain('timeAxisLabelKind(p.interval)');
    expect(canvas).toContain('{ month: "short", year: "numeric" }');
    expect(canvas).toContain('{ month: "long", year: "numeric" }');
    expect(app).toContain("findGapsForInterval(displayCandles, interval,");
  });

  it("range presets: backfill, active state, capped note", () => {
    expect(app).toContain("rangeIntervalForPreset(preset, interval)");
    expect(app).toContain("rangePresetState(preset, iv, loaded.length,");
    expect(app).toContain('aria-pressed={activeRange === r.id}');
    expect(app).toContain('t("rangeCapped"');
    expect(makeT("en")("rangeCapped", { date: "x" })).toContain("loaded history");
    expect(v0281).toContain(".status-range-btn.active");
  });

  it("fibext third click, measure pill, session subtlety", () => {
    expect(canvas).toContain("justArmedThird");
    expect(canvas).toContain("measureLabelLayout(B.x, mW, g.plotW)");
    expect(canvas).toContain("pill: true");
    expect(canvas).toContain("bandAlpha");
  });

  it("toolbar/objects/ichimoku/search-clear polish", () => {
    expect(v0281).toContain("bottom:124px");
    expect(v0281).toContain(".object-row.is-hidden{opacity:.45}");
    expect(app).toContain('d.hidden ? " is-hidden" : ""');
    expect(app).toContain('className="ind-search-clear"');
    expect(canvas).toContain('color: "#4fc3f7"');
    expect(canvas).toContain('color: "#ff7043"');
    expect(app).toContain('t("statusDrawingOne")');
  });
});
