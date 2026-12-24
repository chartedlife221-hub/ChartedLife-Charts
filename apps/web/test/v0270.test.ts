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
const d3 = css.slice(css.indexOf("v0.27.0 D3 feel polish"));

describe("v0.29.0 D3 feel polish wiring", () => {
  it("crosshair axis tags desktop fine-pointer, zero displacement", () => {
    expect(canvas).toContain("crosshairPriceTagY(hover.y, g.priceH, 20)");
    expect(canvas).toContain("crosshairTimeTagX(hover.x, g.plotW, tw)");
    expect(canvas).toContain('window.matchMedia("(hover: hover) and (pointer: fine)")');
    expect(canvas).toContain("desktopFrame && fineHover && hover");
    // Latin numerals in Arabic tags via the existing locale helper.
    expect(canvas).toContain('dateLocale(p.lang)');
    expect(canvas).toContain('ar-KW-u-nu-latn');
  });

  it("context menu: actions wired, keyboard + outside close", () => {
    expect(canvas).toContain("onContextMenu={onContextMenu}");
    expect(canvas).toContain("contextMenuPlacement(x, y, size.w, size.h, 232, 196, g.axisW)");
    expect(canvas).toContain("chartContextActions(ctxMenu.price)");
    expect(canvas).toContain('e.key === "ArrowDown"');
    expect(canvas).toContain('e.key === "Escape"');
    expect(canvas).toContain('document.addEventListener("pointerdown", onDown)');
    // Right-click never pans; phone keeps native long-press.
    expect(canvas).toContain("if (e.button === 2) return");
    expect(canvas).toContain("if (!desktop) return");
    // Alert at exact price + snapshot open the real flows.
    expect(app).toContain("createLevelAlert(price, t(\"alertFromChart\"))");
    expect(app).toContain("onSnapshot={() => { setShareOpen(true)");
    expect(d3).toContain(".chart-ctx-menu{display:block");
    expect(css).toContain(".chart-ctx-menu{display:none}");
  });

  it("motion/type/scrollbars desktop-gated, reduced motion honoured", () => {
    expect(d3).toContain("animation:d3-panel-in 150ms ease-out");
    expect(d3).toContain("animation:d3-palette-in 160ms ease-out");
    expect(d3).toContain("prefers-reduced-motion:reduce");
    expect(d3).toContain("animation:none");
    expect(d3).toContain("header .symbol-btn span{font-size:15px");
    expect(d3).toContain(".app *{scrollbar-width:thin");
    expect(d3).toContain(".chart-wrap:focus-within .chart-controls");
  });

  it("D2.1 minors: tab budget, circular close, pulse wrap, dock fill", () => {
    expect(d3).toContain(".dock-tab:nth-child(1){width:76px}");
    expect(d3).toContain(".dock-tab:nth-child(4){width:54px}");
    expect(d3).toContain("aspect-ratio:1");
    expect(d3).toContain(".watch-pulse-line{white-space:normal");
    expect(d3).toContain(".app.dock-open .layout-panel .object-list{flex:1");
    expect(d3).toContain(".app.dock-open .panel-clats .option.selected{margin-top:auto}");
    expect(d3).toContain("unicode-bidi:plaintext");
    expect(d3).toContain("grid-template-columns:112px 1fr 96px 84px 64px 36px");
    expect(app).toContain("title={symbolDisplayName(info2)}");
  });

  it("axis density: nice grid + readable volume on desktop only", () => {
    expect(canvas).toContain("priceGridLines(g.scale.min, g.scale.max, g.priceH, 60)");
    expect(canvas).toContain("Math.max(56, Math.min(88, Math.floor(plotH * 0.08)))");
    // Phone grid/volume formulas preserved.
    expect(canvas).toContain("Math.floor(plotH * 0.06)");
  });

  it("version v0.29.0 EN/AR + docs + ctx strings", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.12");
    expect(makeT("ar")("appVersion")).toContain("v0.36.12");
    expect(makeT("en")("ctxAlertAt", { price: "100" })).toContain("100");
    expect(makeT("ar")("ctxHlineHere")).not.toBe(makeT("en")("ctxHlineHere"));
    expect(readme).toContain("v0.36.12 beta");
    expect(changelog).toContain("## v0.29.0");
  });
});
