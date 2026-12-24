import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const read = (rel: string) => readFileSync(new URL(rel, import.meta.url), "utf8");
const app = read("../src/App.tsx");
const canvas = read("../src/chart/ChartCanvas.tsx");
const alertsPanel = read("../src/alerts/AlertsPanel.tsx");
const toolbar = read("../src/chart/DrawingToolbar.tsx");
const css = read("../src/styles.css");
const icons = read("../src/ui/icons.tsx");
const readme = read("../../../README.md");
const changelog = read("../../../CHANGELOG.md");

describe("v0.23.0 position tool wiring", () => {
  it("tools registered EN/AR with icons and a Position group", () => {
    expect(app).toContain('{ id: "longposition", label: "toolLong" }');
    expect(app).toContain('{ id: "shortposition", label: "toolShort" }');
    expect(icons).toContain("longposition:");
    expect(icons).toContain("shortposition:");
    expect(makeT("en")("toolLong")).toBe("Long position");
    expect(makeT("ar")("toolShort")).toBe("صفقة بيع");
  });
  it("canvas renders zones + anchored R:R labels + stop handle", () => {
    expect(canvas).toContain("positionMath(d.kind, d.a.price, d.b.price, stopPrice)");
    expect(canvas).toContain("defaultPositionStop(d.kind, d.a.price, d.b.price)");
    expect(canvas).toContain('t("posTarget")');
    expect(canvas).toContain('t("posStop")');
    // Stop handle drag reprices only; entry drag keeps stop time synced.
    expect(canvas).toContain('drag.which === "a" && isPositionKind(d.kind)');
  });
  it("floating toolbar style/delete/clone apply generically", () => {
    expect(toolbar).toContain('kind === "trendline"');
    expect(toolbar).not.toContain("longposition"); // no special-casing needed
  });
});

describe("v0.23.0 alerts wiring", () => {
  it("trendline alert follows line; no static snapshot note remains", () => {
    expect(app).toContain("createTrendlineAlert");
    expect(app).toContain("trendlineValueAt(selected.a, selected.b, Date.now())");
    // CLATS-mark snapshot disclosure remains; user trendline follows.
    expect(app).toContain("trendlinePriceAtTime(selectedMark.a");
    expect(makeT("en")("trendlineAlertNote")).toContain("tab is open");
    expect(makeT("ar")("trendlineAlertNote")).toContain("التبويب");
  });
  it("RSI alert evaluates only on open symbol, honest copy", () => {
    expect(app).toContain("rsiByAlertId");
    expect(app).toContain('a.symbol !== symbol');
    expect(alertsPanel).toContain('"rsiCross"');
    expect(makeT("en")("rsiAlertNote")).toContain("tab is open");
    expect(makeT("ar")("rsiAlertNote")).toContain("فتح هذا التبويب");
  });
  it("alerts panel lists trendlines with touch action", () => {
    expect(alertsPanel).toContain("yourTrendlines");
    expect(alertsPanel).toContain("onCreateFromTrendline");
    expect(app).toContain("onCreateFromTrendline={");
  });
});

describe("v0.23.0 overlay discipline + indicator settings", () => {
  it("style sheet capped, zoom hover-reveal desktop, hint compact", () => {
    expect(css).toContain(".drawing-toolbar.docked.expanded{max-height:min(34dvh,300px)}");
    expect(css).toContain("@media(hover:hover) and (min-width:900px)");
    expect(css).toContain(".chart-wrap:hover .chart-controls");
    expect(css).toContain(".first-run-hint{bottom:58px");
    // Dismiss-forever persistence already shipped; guard it stays.
    expect(app).toContain("chartedlife.firstRunHintSeen");
  });
  it("indicator settings collapsible with source + reset, EN/AR", () => {
    expect(app).toContain("indSettingsOpen");
    expect(app).toContain("INDICATOR_SOURCES.map");
    expect(app).toContain("resetIndicatorParams(prev, inst.id)");
    expect(makeT("ar")("indSource")).toContain("المصدر");
    expect(makeT("en")("indReset")).toContain("Reset");
  });
  it("version v0.23.0 EN/AR + README + CHANGELOG, honest claims", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.13");
    expect(makeT("ar")("appVersion")).toContain("v0.36.13");
    expect(readme).toContain("v0.36.13 beta");
    expect(readme).toContain("tab open only");
    expect(changelog).toContain("## v0.23.0");
    expect(changelog).toContain("no server/push alerts");
  });
});
