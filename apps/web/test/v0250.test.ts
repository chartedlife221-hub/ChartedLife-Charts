import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
const d1 = css.slice(css.indexOf("v0.25.0 D1 desktop frame"));

describe("v0.25.0 D1 desktop frame", () => {
  it("chrome budget: 48px top bar + 24px status strip, desktop-gated", () => {
    expect(d1).toContain("@media(min-width:900px)");
    expect(d1).toContain("height:48px");
    expect(d1).toContain(".status-strip{display:flex");
    expect(d1).toContain("height:24px");
    // Pulse dissolved, footer/symbol-line/floating pills removed.
    expect(d1).toContain(".pulse-strip:not(.pulse-replay){display:none}");
    expect(d1).toContain("footer,.symbol-line{display:none}");
    expect(d1).toContain(".control-bar .pill{display:none}");
    expect(d1).toContain("main{margin:0;border:0;border-radius:0");
    expect(d1).toContain("font-variant-numeric:tabular-nums");
  });
  it("phone non-regression: new elements hidden below 900px", () => {
    expect(css).toContain(
      ".topbar-controls,.status-strip,.palette-head,.palette-cols,.palette-foot,\n.watch-pulse-line,.topbar-chg,.ohlc-legend{display:none}");
    // No D1 rule applies outside a min-width:900px block except the
    // display:none base above.
    const afterBase = d1.slice(d1.indexOf("@media(min-width:900px)"));
    expect(afterBase).toContain(".topbar-controls{display:flex");
  });
  it("top bar controls wired to existing state", () => {
    expect(app).toContain('className="topbar-controls" data-panel-root');
    expect(app).toContain('className="tf-seg"');
    expect(app).toContain("switchInterval(i)");
    expect(app).toContain('togglePanel("indicators")');
    expect(app).toContain("indicators.filter((i) => i.visible).length");
    expect(app).toContain("openDock(\"alerts\")");
    expect(app).toContain("setShareOpen((o) => !o)");
    expect(app).toContain('saveJson("chartedlife.paneCount", next)');
  });
  it("command palette columns + keyboard nav", () => {
    expect(app).toContain('className="palette-head"');
    expect(app).toContain("paletteVenue(s.pair, s.market)");
    expect(app).toContain("movePaletteIndex(cur, searchResults.length");
    expect(app).toContain("clampPaletteIndex(paletteIndex, searchResults.length)");
    expect(app).toContain("<kbd>Ctrl/⌘ K</kbd>");
    expect(d1).toContain("width:min(640px,92vw)");
  });
  it("status strip: feed honesty, OHLC idle-blank, pulse in watchlist", () => {
    expect(app).toContain('className="status-strip"');
    expect(app).toContain('symbol === "XAUUSDT" ? t("liveGoldPerp") : symbol === "XAUUSD" ? t("xauusdPersonalLive") : t("liveBinance")');
    expect(app).toContain('keyedDataWindowNext(prev, hoverKey, c, "hover"');
    expect(app).toContain('className="watch-pulse-line"');
    expect(canvas).toContain("onHoverCandle?: (c: Candle | null) => void");
  });
  it("flat chart background on desktop, phone ambience kept", () => {
    expect(canvas).toContain('window.matchMedia("(min-width: 900px)")');
    expect(canvas).toContain('ctx.fillStyle = "#0a0d12"');
    expect(canvas).toContain("createRadialGradient");
  });
  it("version v0.29.0 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.15");
    expect(makeT("ar")("appVersion")).toContain("v0.36.15");
    expect(makeT("ar")("paletteVenue")).toBe("السوق");
    expect(readme).toContain("v0.36.15 beta");
    expect(changelog).toContain("## v0.29.0");
  });
});
