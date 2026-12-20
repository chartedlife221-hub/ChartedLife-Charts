import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const icons = readFileSync(new URL("../src/ui/icons.tsx", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.24.2 dual-surface polish wiring", () => {
  it("layouts/help panels contained, save input readable", () => {
    expect(css).toContain(".layout-panel,.help-panel{");
    expect(css).toContain("overflow-x:hidden");
    expect(css).toContain(".layout-save input{flex:1 1 auto;min-width:120px");
    expect(css).toContain(".layout-save .option{flex:none;width:auto");
    expect(css).toContain("@media(max-width:640px){\n  .layout-panel,.help-panel{inset-inline:8px");
  });
  it("layouts header button has a visible icon", () => {
    expect(icons).toContain('"layouts"');
    expect(app).toContain('<Icon name="layouts" size={18} />');
  });
  it("share menu has one Download button", () => {
    expect(app).toContain('shareMode === "share" && (');
    expect(app.match(/downloadImageBtn/g)).toHaveLength(1);
  });
  it("split pane label in flow, stale candles cleared, realtime open", () => {
    expect(css).toContain(".split-pane .chart-wrap{position:relative");
    expect(app).toContain("split-pane-head");
    expect(app).toContain('setCandles2([]); setStatus2("loading"); setSymbol2');
    expect(canvas).toContain("prev.interval !== p.interval");
    expect(canvas).toContain("endOffset: 0");
  });
  it("control bar clear of docked column and second pane", () => {
    expect(css).toContain(".app:has(.content.docked) .control-bar");
    expect(css).toContain(".app:has(.chart-split.split-on) .control-bar");
  });
  it("Esc closes search; tz label in time-axis row", () => {
    expect(app).toContain("setSearchOpen(false); setSearchExpanded(false); setQuery(\"\");");
    expect(canvas).toContain("tzReserve");
    expect(canvas).toContain("timeAxisBaselineY(g.plotH));");
    expect(canvas).not.toContain("timeAxisBaselineY(g.plotH) - 14");
  });
  it("version v0.24.2 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.26.0");
    expect(makeT("ar")("appVersion")).toContain("v0.26.0");
    expect(readme).toContain("v0.26.0 beta");
    expect(changelog).toContain("## v0.24.2");
  });
});
