import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.23.1 polish wiring", () => {
  it("position placement applies the minimum-span guard; labels reselect", () => {
    expect(canvas).toContain("ensurePositionSpan(dft.a, dft.b, INTERVAL_MS[p.interval])");
    expect(canvas).toContain("onLabel ? -1");
    expect(canvas).toContain("visibleLeft: 54");
  });
  it("one-tap drawing alerts offer Undo (trendline + hline + level)", () => {
    expect(app).toContain("offerAlertUndo(alert.id, t(\"alertSetTrendline\"");
    expect(app.match(/offerAlertUndo\(alert\.id, t\("alertSetTouch"/g)).toHaveLength(2);
    expect(app).toContain("setAlerts((prev) => prev.filter((a) => a.id !== alertCreated.id))");
  });
  it("toasts stack; zoom anchored to main pane; settings scroll into view", () => {
    expect(app).toContain('className="toast-stack"');
    expect(css).toContain(".toast-stack{position:absolute");
    expect(canvas).toContain("mainPaneBottomPx");
    expect(canvas).toContain("style={{ bottom: controlsBottom }}");
    expect(canvas).toContain("bottom: controlsBottom + 48");
    expect(app).toContain("scrollIntoView({ block: \"nearest\"");
  });
  it("toolbar/tiles/RTL CSS guards present", () => {
    expect(css).toContain(".drawing-toolbar.docked .dt-row{flex-wrap:wrap;overflow:visible");
    expect(css).toContain(".drawing-toolbar.docked .dt-alert{flex:2.4 1 132px}");
    expect(css).toContain("width:min(760px,calc(100% - 170px))");
    expect(css).toContain(".tools-sheet .tool-label{overflow-wrap:normal;word-break:normal");
    expect(css).toContain(".alerts-expiry{display:flex;flex-direction:column");
  });
  it("pointer-aware hints EN/AR + version v0.23.1, honest claims kept", () => {
    expect(makeT("en")("hintClickPlace")).toContain("Click");
    expect(makeT("en")("hintTapPlace")).toContain("Tap");
    expect(makeT("ar")("hintClickPlace")).not.toBe(makeT("en")("hintClickPlace"));
    expect(canvas).toContain("finePointer");
    expect(makeT("en")("appVersion")).toContain("v0.36.15");
    expect(makeT("ar")("appVersion")).toContain("v0.36.15");
    expect(readme).toContain("v0.36.15 beta");
    expect(changelog).toContain("## v0.23.1");
    expect(changelog).toContain("tab-open only");
  });
});
