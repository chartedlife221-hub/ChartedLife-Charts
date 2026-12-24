import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { INDICATOR_CATALOG } from "@chartedlife/chart-engine";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const app = read("../src/App.tsx");
const canvas = read("../src/chart/ChartCanvas.tsx");
const sw = read("../public/sw.js");
const readme = read("../../../README.md");
const changelog = read("../../../CHANGELOG.md");

describe("v0.32.1 R2-A improvement batch", () => {
  it("version EN/AR + docs + SW cache bump", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.12");
    expect(makeT("ar")("appVersion")).toContain("v0.36.12");
    expect(readme).toContain("v0.36.12 beta");
    expect(changelog).toContain("## v0.32.1");
    expect(PWA_VERSION).toBe("v0.36.12");
    expect(sw).toContain('const VERSION = "v0.36.12"');
  });
  it("honest counts: 19 tools, 20 indicator kinds, cap 500", () => {
    expect(INDICATOR_CATALOG).toHaveLength(20);
    expect(makeT("en")("trustDrawings")).toContain("19 drawing tools");
    expect(makeT("en")("trustDrawings")).toContain("500");
    expect(makeT("en")("trustRowIndicators")).toContain("20 kinds");
    expect(makeT("ar")("trustRowIndicators")).toContain("20");
  });
  it("arc + magnet + multi-select wired dual-surface", () => {
    expect(app).toContain('"arc"');
    expect(app).toContain("chartedlife.magnet");
    expect(app).toContain("multi-select-bar");
    expect(canvas).toContain("magnetSnapAnchor");
    expect(canvas).toContain("toggleSelectedId");
    expect(canvas).toContain("drawingsInBox");
    expect(canvas).toContain("moveDrawings");
    expect(canvas).toContain("distanceToArc");
    expect(makeT("ar")("magnet")).not.toBe(makeT("en")("magnet"));
    expect(makeT("ar")("multiSelectHint")).not.toBe(makeT("en")("multiSelectHint"));
  });
  it("new indicators render + formula safe-parser copy", () => {
    for (const k of ["vwapbands", "rsidiv", "smc", "formula"]) {
      expect(INDICATOR_CATALOG.some((e) => e.kind === k)).toBe(true);
    }
    expect(canvas).toContain("vwapBandsSeries");
    expect(canvas).toContain("rsiDivergenceSeries");
    expect(canvas).toContain("smcLite");
    expect(canvas).toContain("formulaSeries");
    expect(app).toContain("formula-input");
    expect(makeT("en")("smcSub")).toContain("not advice");
    expect(makeT("en")("formulaSub")).toContain("no code");
  });
  it("watchlist multi-list + alert-from-row, server flag still off", () => {
    expect(app).toContain("validateWatchlists");
    expect(app).toContain("moveSymbolToList");
    expect(app).toContain("alertFromRow");
    expect(app).toContain("settings.watchlists");
    expect(makeT("en")("alertQuickSet")).toContain("tab-open");
    const server = read("../src/alerts/serverAlerts.ts");
    expect(server).toContain("VITE_VAPID_PUBLIC_KEY");
  });
  it("performance proof script exists, no FPS claim", () => {
    const perf = read("../../../scripts/perf-benchmark.mjs");
    expect(perf).toContain("5000");
    expect(perf).toContain("No browser FPS");
    expect(perf).not.toContain("requestAnimationFrame");
  });
});
