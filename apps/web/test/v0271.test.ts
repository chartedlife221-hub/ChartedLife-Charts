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
const d31 = css.slice(css.indexOf("v0.27.1 D3.1 alert-line polish"));

describe("v0.27.1 D3.1 alert-line polish wiring", () => {
  it("alert lines render both surfaces, click opens alerts", () => {
    expect(canvas).toContain("alertRenderLines(p.alerts ?? [], p.symbol ?? \"\", now)");
    expect(canvas).toContain("alertLevelVisibility(line.price, g.scale.min, g.scale.max)");
    expect(canvas).toContain("alertTagTops(tagEntries.map((e) => e.y), g.priceH,");
    expect(canvas).toContain("pendingAlert");
    expect(canvas).toContain("p.onAlertLineClick?.()");
    // Hidden in replay (evaluation paused — honest).
    expect(canvas).toContain("p.replayMode ? []");
    // RSI threshold in its pane, never a fake price line.
    expect(canvas).toContain("🔔 RSI ${line.rsiThreshold}");
    // App wires primary (dock/sheet) + split pane symbols.
    expect(app).toContain("symbol={symbol}");
    expect(app).toContain("symbol={symbol2}");
    expect(app).toContain('openDock("alerts")');
    expect(app).toContain("setAlertsOpen(true)");
  });

  it("axis rhythm + grouped numbers consistent", () => {
    expect(canvas).toContain("alignedTimeLabelIndices(");
    expect(canvas).toContain("if (x < tzReserve || x + w > g.plotW - 4) continue;");
    expect(canvas).toContain("priceGridLines(g.scale.min, g.scale.max, g.priceH, 60)");
    // Grouped fmt (axis/crosshair/live) + raw clipboard copy.
    expect(canvas).toContain("toLocaleString(locale, { minimumFractionDigits: 2");
    expect(canvas).toContain("navigator.clipboard?.writeText(fmtRaw(price))");
  });

  it("copy closes + crosshair restored; volume keeps time tag", () => {
    expect(canvas).toContain("ctxCopyTimer.current = window.setTimeout");
    expect(canvas).toContain("}, 650);");
    expect(canvas).toContain("hover.y <= g.plotH - TIME_AXIS_H");
    expect(canvas).toContain("if (hover.y <= g.priceH) {");
    // Eased zoom/reset + reduced-motion instant path.
    expect(canvas).toContain("animateViewTo(zoomView(view, factor, frac, p.candles.length), manualRange)");
    expect(canvas).toContain('window.matchMedia("(prefers-reduced-motion: reduce)")');
    expect(d31).toContain("animation:d31-panel-in 180ms cubic-bezier(.2,.8,.2,1)");
    expect(d31).toContain("animation:d31-dock-in 180ms cubic-bezier(.2,.8,.2,1)");
    expect(d31).toContain("prefers-reduced-motion:reduce");
    expect(d31).toContain("animation:none");
  });

  it("dock height fit, toolbar single row, watch columns, pulse bidi", () => {
    expect(d31).toContain("scroll-padding-bottom:20px");
    expect(d31).toContain("padding-bottom:20px");
    expect(d31).toContain(
      "grid-template-columns:minmax(72px,1fr) 70px 50px");
    expect(d31).toContain(".app.dock-open .watch-last{white-space:nowrap");
    expect(d31).toContain(".watch-pulse-line bdi{white-space:nowrap");
    expect(d31).toContain(".drawing-toolbar.docked{bottom:30px");
    expect(d31).toContain(".drawing-toolbar.docked .dt-row{flex-wrap:nowrap");
    expect(d31).toContain(".drawing-toolbar.docked .dt-alert-note{display:none}");
    // Selected hline axis tag.
    expect(canvas).toContain('d.id === p.selectedId && d.kind === "hline"');
  });

  it("version v0.29.0 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.15");
    expect(makeT("ar")("appVersion")).toContain("v0.36.15");
    expect(readme).toContain("v0.36.15 beta");
    expect(changelog).toContain("## v0.29.0");
  });
});
