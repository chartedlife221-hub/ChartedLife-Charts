import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
const read = (r: string) => readFileSync(new URL(r, import.meta.url), "utf8");

// v0.36.14: desktop watchlist/Pulse overlap (morning check
// 2026-12-24). One scroller + sticky header + sticky Add footer
// hid BTC/ETH under Add symbol at the initial position (false
// end of list) and let Pulse scroll under the transparent sticky
// header. Panel is now three in-flow zones; rows come before
// management chrome so the default rows show first on phone and
// desktop, fresh or returning, EN or Arabic. Rendered pixels are
// NOT proven here — live audit after deploy decides.
describe("v0.36.14 watchlist zones, no sticky overlap", () => {
  it("version everywhere EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.15");
    expect(makeT("ar")("appVersion")).toContain("v0.36.15");
    expect(PWA_VERSION).toBe("v0.36.15");
    expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.15"');
    expect(read("../../../README.md")).toContain("v0.36.15 beta");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.15");
  });
  it("structure: head(title+Pulse) -> scroll(tabs, rows, tools) -> footer", () => {
    const app = read("../src/App.tsx");
    const panel = app.indexOf("watchlist-panel");
    const head = app.indexOf('className="watch-head"', panel);
    const pulse = app.indexOf('className="watch-pulse-line"', panel);
    const scroll = app.indexOf('className="watch-scroll"', panel);
    const tabs = app.indexOf('className="watch-lists"', panel);
    const rows = app.indexOf("{groupWatchRows(", panel);
    const actions = app.indexOf('className="watch-list-actions"', panel);
    const screener = app.indexOf('className="option screener-entry"', panel);
    const footer = app.indexOf('className="watchlist-footer"', panel);
    const add = app.indexOf('className="option watchlist-add"', panel);
    for (const i of [panel, head, pulse, scroll, tabs, rows, actions, screener, footer, add])
      expect(i).toBeGreaterThan(-1);
    // Pulse lives in the fixed head, before the scroll region, so
    // it can never scroll under the title.
    expect(head).toBeLessThan(pulse);
    expect(pulse).toBeLessThan(scroll);
    // Rows render before management chrome: only head + Pulse +
    // list tabs sit above the default GOLD/DXY/BTC/ETH rows, so
    // Add symbol can never sit under CRYPTO hiding BTC/ETH.
    expect(scroll).toBeLessThan(tabs);
    expect(tabs).toBeLessThan(rows);
    expect(rows).toBeLessThan(actions);
    expect(rows).toBeLessThan(screener);
    // Footer is after (outside) the scroll region.
    expect(actions).toBeLessThan(footer);
    expect(footer).toBeLessThan(add);
  });
  it("CSS zones: flex column, head/footer static, only middle scrolls", () => {
    const css = read("../src/styles.css");
    const tail = css.slice(css.lastIndexOf("v0.36.13 watchlist/Pulse overlap fix"));
    expect(tail).toContain(".watchlist-panel{display:flex;flex-direction:column;overflow:hidden}");
    expect(tail).toContain(".watch-head{flex:none}");
    expect(tail).toContain(".watch-head .drawer-head{position:static");
    expect(tail).toContain(".watch-scroll{flex:1 1 auto;min-height:0;overflow-y:auto");
    expect(tail).toContain(".watchlist-panel .watchlist-footer{position:static;flex:none");
    // No sticky positioning anywhere in the new watchlist rules.
    expect(tail).not.toContain("position:sticky");
    // Desktop dock and phone both keep the panel itself unscrollable.
    expect(tail).toContain(".app.dock-open .watchlist-panel{overflow:hidden");
    expect(tail).toContain(".watchlist-panel{height:100dvh;max-height:100dvh");
  });
  it("Arabic RTL drawer mirroring untouched", () => {
    const css = read("../src/styles.css");
    expect(css).toContain('[dir="rtl"] .watchlist-drawer,[dir="rtl"] .alerts-drawer{right:auto;left:0');
    expect(css).toContain(".watch-pulse-line{unicode-bidi:plaintext}");
  });
});
