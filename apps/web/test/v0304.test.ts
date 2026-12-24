import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { INDICATOR_CATALOG, MAX_INDICATOR_INSTANCES } from "@chartedlife/chart-engine";
import { makeT, type StringKey } from "../src/i18n.js";
import {
  BASELINE_LABEL_X, BASELINE_ZERO_PILL, COMPARE_TICK_TOP_LANE_PX,
  compareScaleY, displayStatusView, priceIsStale, shouldShowStale,
  STALE_SHOW_AFTER_MS,
} from "../src/ui/personaFixes.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const legal = readFileSync(new URL("../src/legal/LegalPanel.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
const types = readFileSync(
  new URL("../../../packages/chart-engine/src/types.ts", import.meta.url), "utf8");

const TRUST_KEYS: StringKey[] = [
  "trustTitle", "trustShort", "readTrust", "trustIntro", "trustDataH",
  "trustBinance", "trustGold", "trustDxy", "trustAlertsH", "trustAlerts",
  "trustDrawingsH", "trustDrawings", "trustAccount", "trustBetaH",
  "trustBeta", "trustCompareH", "trustCompareNote", "trustColFeature",
  "trustColTv", "trustColCharts", "trustRowDrawings", "trustRowTools",
  "trustRowIndicators", "trustRowVolumeProfile", "trustRowAlerts",
  "trustRowAds", "trustRowPhone", "trustRowData", "trustRowPine",
];

describe("v0.30.4 comparison + trust", () => {
  it("version EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(readme).toContain("v0.36.17 beta");
    expect(changelog).toContain("## v0.30.4");
    expect(changelog).toContain("## v0.30.3");
  });

  it("actual counts: 19 drawing kinds, 20 indicator kinds, 12 instances", () => {
    const kindBlock = types.split("export type DrawingKind =")[1]!.split(";")[0]!;
    expect(kindBlock.match(/"[a-z]+"/g)).toHaveLength(19);
    expect(INDICATOR_CATALOG).toHaveLength(20);
    expect(MAX_INDICATOR_INSTANCES).toBe(12);
    expect(INDICATOR_CATALOG.some((e) => e.kind === "vrvp")).toBe(true);
    expect(INDICATOR_CATALOG.some((e) => e.kind === "avwap")).toBe(true);
  });

  it("trust strings present both languages, rows well-formed", () => {
    for (const lang of ["en", "ar"] as const) {
      const t = makeT(lang);
      for (const key of TRUST_KEYS) expect(t(key).length, `${lang}:${key}`).toBeGreaterThan(1);
      for (const key of TRUST_KEYS.filter((k) => k.startsWith("trustRow")))
        expect(t(key).split(" | "), `${lang}:${key}`).toHaveLength(3);
    }
    // Arabic is a real translation, not English fallback.
    expect(makeT("ar")("trustTitle")).toContain("الثقة");
    expect(makeT("ar")("trustGold")).toContain("ليس ذهبًا فوريًا");
    expect(makeT("ar")("trustCompareNote")).toContain("2026-12-24");
  });

  it("honest claims, no overclaim (EN)", () => {
    const t = makeT("en");
    const all = TRUST_KEYS.map((k) => t(k)).join("\n");
    expect(t("trustGold")).toContain("perpetual");
    expect(t("trustGold")).toContain("not spot XAUUSD");
    expect(t("trustDxy")).toContain("DXY is not connected");
    expect(t("trustAlerts")).toContain("while your tab is open");
    expect(t("trustAlerts")).toContain("not live yet");
    expect(t("trustDrawings")).toContain("500");
    expect(t("trustDrawings")).toContain("never the paywall");
    expect(t("trustDrawings")).toContain("19 drawing tools");
    expect(t("trustAccount")).toContain("Export");
    expect(t("trustAccount")).toContain("delete your synced cloud data");
    expect(t("trustBeta")).toContain("not a free-forever promise");
    expect(t("trustBeta")).toContain("legal text and CLATS analysis text stay English");
    expect(t("trustCompareNote")).toContain("checked 2026-12-24");
    expect(t("trustCompareNote")).toContain("plans change");
    expect(t("trustCompareNote")).toContain("not a complete TradingView replacement");
    expect(t("trustRowAds")).toContain("No ads on Charts");
    expect(t("trustRowIndicators")).toContain("12 instances from 20 kinds");
    expect(t("trustRowVolumeProfile")).toContain("Both free");
    expect(t("trustRowData")).toContain("Spot gold (XAUUSD), DXY");
    expect(t("trustRowPine")).toContain("Huge library");
    expect(all.toLowerCase()).not.toContain("unlimited");
    expect(all).not.toContain("free forever.");
  });

  it("trust page wired: panel, hash, footer/profile/status entries", () => {
    expect(legal).toContain('"privacy" | "terms" | "trust"');
    expect(legal).toContain("trust-table");
    expect(app).toContain('"#trust" ? "trust"');
    expect(app.match(/openLegal\("trust"\)/g)!.length).toBeGreaterThanOrEqual(3);
    expect(css).toContain(".legal-body.trust-body p{direction:inherit");
    expect(css).toContain(".trust-table-wrap{overflow-x:auto");
  });

  it("STALE only after sustained disconnect, no flicker", () => {
    const t0 = 1_000_000;
    expect(shouldShowStale(null, t0)).toBe(false);
    expect(shouldShowStale(t0, t0)).toBe(false);
    expect(shouldShowStale(t0, t0 + STALE_SHOW_AFTER_MS - 1)).toBe(false);
    expect(shouldShowStale(t0, t0 + STALE_SHOW_AFTER_MS)).toBe(true);
    // Brief drop: label stays live; sustained: STALE shows.
    expect(displayStatusView("reconnecting", true, t0, t0 + 1_000)).toBe("live");
    expect(displayStatusView("live", false, t0, t0 + 1_000)).toBe("live");
    expect(displayStatusView("reconnecting", true, t0, t0 + STALE_SHOW_AFTER_MS))
      .toBe("reconnecting");
    // Other states pass through immediately.
    expect(displayStatusView("error", true, null, t0)).toBe("error");
    expect(displayStatusView("not-connected", true, null, t0)).toBe("not-connected");
    expect(displayStatusView("loading", true, null, t0)).toBe("loading");
    // Never-connected: no grace, no fake live.
    expect(displayStatusView("reconnecting", true, null, t0)).toBe("reconnecting");
    expect(displayStatusView("live", true, null, t0)).toBe("live");
    // Alert pausing stays immediate during the display grace.
    expect(priceIsStale("reconnecting", true)).toBe(true);
    expect(app).toContain("displayStatusView(status, tickerLive, disconnectedSince");
    expect(app).toContain("streamDown={priceIsStale(status, tickerLive)");
  });

  it("label lanes: compare top tick below legend, baseline label clear of 0%", () => {
    // Top compare tick pill (y-8) starts at/below the reserved lane,
    // clear of the legend row (~y 10-34).
    expect(compareScaleY(10, 0, 10, 400)).toBe(COMPARE_TICK_TOP_LANE_PX);
    expect(compareScaleY(10, 0, 10, 400) - 8).toBeGreaterThanOrEqual(34);
    expect(compareScaleY(0, 0, 10, 400)).toBe(388);
    expect(compareScaleY(5, 5, 5, 400)).toBeGreaterThan(COMPARE_TICK_TOP_LANE_PX);
    expect(canvas).toContain("compareScaleY(v, mn, mx, g.priceH)");
    // Baseline % label starts right of the 0% pill lane.
    expect(BASELINE_LABEL_X).toBeGreaterThan(BASELINE_ZERO_PILL.x + BASELINE_ZERO_PILL.w);
    expect(canvas).toContain("BASELINE_LABEL_X, 86");
    expect(canvas).toContain("BASELINE_ZERO_PILL.x");
  });
});
