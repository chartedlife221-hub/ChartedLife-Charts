import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(
  new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const feed = readFileSync(
  new URL("../src/feed/binance.ts", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(
  new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
const v0290 = css.slice(css.indexOf("v0.29.0 gap batch 2"));

describe("v0.29.0 gap batch 2 wiring", () => {
  it("version v0.29.0 EN/AR + docs + bundle proof", () => {
    expect(makeT("en")("appVersion")).toContain("v0.30.11");
    expect(makeT("ar")("appVersion")).toContain("v0.30.11");
    expect(readme).toContain("v0.30.11 beta");
    expect(changelog).toContain("## v0.29.0");
    expect(readme).toContain("241.44 kB gzip");
    expect(changelog).toContain("814.65 kB");
  });

  it("4-pane grid: count cycle, extra panes, phone single", () => {
    expect(app).toContain("validatePaneCount(loadStored(\"chartedlife.paneCount\")");
    expect(app).toContain("gridVisible === 4");
    expect(app).toContain("<ExtraPane");
    expect(app).toContain("visiblePaneCount(paneCount,");
    expect(v0290).toContain(".chart-split.grid-4{display:grid");
    expect(v0290).toContain("grid-template-columns:1fr 1fr");
    expect(makeT("en")("gridPhoneNote")).toContain("900px+");
    expect(makeT("ar")("gridFour")).toContain("٢×٢");
  });

  it("synced crosshair wired through every pane", () => {
    expect(app).toContain("paneCrosshairTimes(");
    expect(app).toContain("reportCrosshair(0, time)");
    expect(app).toContain("reportCrosshair(i + 2, time)");
    expect(canvas).toContain("syncCrosshairTime");
    expect(canvas).toContain("onCrosshairTime?.(hover");
  });

  it("layout + cloud grid persistence", () => {
    expect(app).toContain("gridPanesAll.slice(0, paneCount)");
    expect(app).toContain("syncCrosshair,");
    expect(app).toContain("grid: gridState");
    expect(app).toContain("normalizeGridPanes(st.grid.panes)");
  });

  it("import preview/merge/replace-confirm + drawings export", () => {
    expect(app).toContain("parseImportText(text, knownImportSymbols())");
    expect(app).toContain("applyImport(\"merge\")");
    expect(app).toContain("importReplaceArmed");
    expect(app).toContain("applyImport(\"replace\")");
    expect(app).toContain("buildDrawingsExport(symbol, drawings,");
    expect(app).toContain('accept=".json,.csv,.txt');
    expect(makeT("en")("importUnmapped", { list: "X" }))
      .toContain("not imported");
    expect(makeT("ar")("importTitle")).toBe("استيراد");
  });

  it("feed dedupe + measure pill clamp/pick", () => {
    expect(feed).toContain("klinesInFlight");
    expect(feed).toContain("sharedKlineStreams");
    expect(canvas).toContain("measurePillHitBox(");
    expect(canvas).toContain("measureLabelLayout(B.x, mW, g.plotW)");
  });
});
