import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { symbolDisplayName, symbolInfo } from "../src/feed/binance.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
const d2 = css.slice(css.indexOf("v0.26.0 D2 dock"));

describe("v0.29.0 D2 dock + panels", () => {
  it("tabbed dock wiring, persisted, top-bar opens tabs", () => {
    expect(app).toContain('className="dock-tabs"');
    expect(app).toContain('saveJson("chartedlife.dockTab", tab)');
    expect(app).toContain('openDock("watch")');
    expect(app).toContain('openDock("alerts")');
    expect(app).toContain('openDock("layouts")');
    expect(app).toContain('openDock("clats")');
    expect(d2).toContain(".app.dock-open .content{margin-inline-end:300px}");
    expect(d2).toContain("width:300px");
    expect(d2).toContain(".drawer-backdrop{display:none}");
  });
  it("palette one unit, real names, ticker columns", () => {
    expect(d2).toContain("header .search-box.expanded{position:fixed");
    expect(d2).toContain("width:min(640px,92vw)");
    expect(app).toContain("symbolDisplayName(s)");
    expect(app).toContain("symbolDisplayName(info2)");
    expect(app).not.toContain('<span className="palette-name">{symbolNote(s)}</span>');
    expect(symbolDisplayName(symbolInfo("BTCUSDT"))).toBe("Bitcoin");
    expect(symbolDisplayName(symbolInfo("XAUUSDT"))).toContain("not spot");
    expect(symbolDisplayName(symbolInfo("DXY"))).toBe("US Dollar Index");
  });
  it("rail dedupe, split parity, focus mode, sort menu", () => {
    expect(d2).toContain(".tool-rail .share-rail-btn,.tool-rail .alerts-rail-btn{display:none}");
    expect(app).toContain("pane-active");
    expect(app).toContain("setActivePane(2)");
    expect(app).toContain('case "focus":');
    expect(d2).toContain(".app.focus-mode .top-stack");
    expect(app).toContain('className="sort-menu"');
    expect(d2).toContain(".watch-sort-native{display:none}");
    expect(app).toContain("<kbd>Shift+F</kbd>");
  });
  it("phone sign-in fit + version/docs", () => {
    expect(d2).toContain("header .watchlist-label{display:none}");
    expect(makeT("en")("appVersion")).toContain("v0.30.11");
    expect(makeT("ar")("appVersion")).toContain("v0.30.11");
    expect(makeT("ar")("scFocus")).not.toBe(makeT("en")("scFocus"));
    expect(readme).toContain("v0.30.11 beta");
    expect(changelog).toContain("## v0.29.0");
  });
});
