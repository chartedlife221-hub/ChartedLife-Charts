import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { parseTickerSnapshots } from "../src/feed/binance.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
const d21 = css.slice(css.indexOf("v0.26.1 D2.1 repair"));

describe("v0.26.1 D2.1 repair wiring", () => {
  it("dock single-active, no legacy watchlist mount, Esc order", () => {
    expect(app).toContain("dockPanelsVisible(tab)");
    expect(app).toContain('wideViewport && dockTab === "watch"');
    expect(app).not.toContain("dockWatch && wideViewport");
    expect(app).not.toContain('className="content docked"');
    expect(app).toContain("if (sortMenuOpen) { setSortMenuOpen(false); return; }");
    expect(app).toContain("shiftKey: e.shiftKey");
    // one width everywhere: margin = tabs = panel = 300px
    expect(d21).toContain(".app.dock-open .content{margin-inline-end:300px}");
    expect(d21).toContain(".dock-tabs{width:300px");
    expect(d21).toContain("width:300px;max-width:300px;min-width:300px");
    expect(d21).toContain("inset-inline-start:auto");
    expect(d21).not.toContain("left:auto;right:auto");
    expect(d21).toContain("grid-template-columns:minmax(72px,1fr) 58px 50px");
    expect(d21).toContain("white-space:nowrap;overflow:hidden");
  });

  it("palette one grid unit, snapshot columns, dedupe", () => {
    expect(d21).toContain("header .search-box.expanded{display:grid");
    expect(d21).toContain("grid-column:1/-1");
    expect(d21).toContain("overflow-x:hidden;scrollbar-width:thin");
    expect(app).toContain("fetchTickerSnapshots(palettePairsKey.split(\",\"))");
    expect(app).toContain("dedupePalettePopular(recentSymbols, searchResults)");
    expect(parseTickerSnapshots([
      { symbol: "BTCUSDT", lastPrice: "100.5", priceChangePercent: "-1.25" },
      { symbol: "BAD", lastPrice: "x", priceChangePercent: "1" },
      null,
    ])).toEqual({ BTCUSDT: { price: 100.5, changePct: -1.25 } });
    expect(parseTickerSnapshots("nope")).toEqual({});
  });

  it("split active pane, rail tooltips, indicators anchor", () => {
    expect(app).toContain("pane-head-active");
    expect(app).toContain("splitActive && activePane === 2 ? info2 : info");
    expect(app).toContain("data-tip=");
    expect(d21).toContain(".pane-head-primary{padding-inline-start:58px}");
    expect(d21).toContain("content:attr(data-tip)");
    expect(d21).toContain("justify-content:flex-start");
    expect(d21).toContain("inset-inline-start:clamp(520px,44vw,880px)");
  });

  it("phone header budget icon-only + version/docs", () => {
    expect(d21).toContain("header .signin-label{display:none}");
    expect(d21).toContain("header .profile-btn{flex:0 0 44px;width:44px");
    expect(d21).toContain("flex-wrap:nowrap");
    expect(makeT("en")("appVersion")).toContain("v0.27.0");
    expect(makeT("ar")("appVersion")).toContain("v0.27.0");
    expect(makeT("en")("alertsShort")).toBe("Alerts");
    expect(makeT("ar")("alertsShort")).not.toBe("Alerts");
    expect(readme).toContain("v0.27.0 beta");
    expect(changelog).toContain("## v0.27.0");
  });
});
