import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import {
  compareHelperKey, feedStatusView, formatBidiDateTime,
  nextPhonePanels, priceIsStale,
} from "../src/ui/personaFixes.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.30.3 persona repair", () => {
  it("version EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.10");
    expect(makeT("ar")("appVersion")).toContain("v0.36.10");
    expect(readme).toContain("v0.36.10 beta");
    expect(changelog).toContain("## v0.30.3");
    expect(changelog).toContain("## v0.30.2");
  });

  it("A: phone panels single-active, never stack", () => {
    expect([...nextPhonePanels(new Set(["layouts"]), "profile")]).toEqual(["profile"]);
    expect([...nextPhonePanels(new Set(["profile"]), "profile")]).toEqual([]);
    expect([...nextPhonePanels(new Set(["watchlist", "alerts"]), "help")]).toEqual(["help"]);
    expect(app).toContain('togglePhonePanel("profile")');
    expect(app).toContain('togglePhonePanel("layouts")');
    expect(app).toContain('togglePhonePanel("watchlist")');
    expect(app).toContain('togglePhonePanel("alerts")');
    // toast lane above toolbar
    expect(css).toContain("main:has(.drawing-toolbar.docked) .toast-stack{bottom:176px}");
    expect(css).toContain(".toast-stack{z-index:120}");
  });

  it("B: Arabic bidi date-time isolate, correct visual order", () => {
    const t = new Date("2026-12-21T17:00:00").getTime();
    const ar = formatBidiDateTime(t, "ar-KW-u-nu-latn");
    expect(ar).toContain("21 ديسمبر، 05:00 م");
    expect(ar.startsWith("⁨")).toBe(true);
    expect(ar.endsWith("⁩")).toBe(true);
    expect(formatBidiDateTime(t, "en")).toContain("Dec");
    expect(app).toContain("formatBidiDateTime(hoverCandle.time, locale)");
    expect(app).not.toContain('<span className="status-ohlc" dir="ltr">');
    expect(app).toContain('r.id === "All" ? t("allTimeframes") : r.id');
    expect(app).not.toContain('t("statusTimezone")');
    expect(css).toContain(".footer-copy{white-space:normal;overflow:visible");
  });

  it("C: compare helper matches mode, segmented nowrap", () => {
    expect(compareHelperKey("ratio")).toBe("compareNoteRatio");
    expect(compareHelperKey("percent")).toBe("compareNote");
    expect(makeT("en")("compareNoteRatio")).toContain("Ratio = main");
    expect(makeT("ar")("compareNoteRatio")).toContain("النسبة");
    expect(app).toContain("t(compareHelperKey(compareMode))");
    expect(css).toContain(".compare-mode{display:inline-flex;flex-wrap:nowrap");
  });

  it("D: single status source, stale price marked", () => {
    expect(feedStatusView("live", false)).toBe("reconnecting");
    expect(feedStatusView("live", true)).toBe("live");
    expect(feedStatusView("loading", false)).toBe("loading");
    expect(priceIsStale("live", false)).toBe(true);
    expect(priceIsStale("live", true)).toBe(false);
    expect(app).toContain("const rawStatusView = feedStatusView(status, tickerLive)"); // v0.30.4 display grace wraps it
    expect(app).toContain("streamDown={priceIsStale(status, tickerLive)");
    expect(app).toContain('"price-stale"');
  });

  it("E/F/G: legend keys, native controls, contrast, alert separator", () => {
    expect(canvas).toContain('className="legend-key"');
    expect(canvas).toContain('i.kind === "vrvp" ? "#f0b90b" : i.color');
    expect(css).toContain('input[type="file"]::file-selector-button');
    expect(css).toContain(":root{--muted:#b3c1d1}");
    expect(css).toContain(".tools-sheet .panel-group-label{margin-top:14px");
    const alerts = readFileSync(new URL("../src/alerts/AlertsPanel.tsx", import.meta.url), "utf8");
    expect(alerts).toContain("setPriceText(formatAlertPrice(v))");
  });
});
