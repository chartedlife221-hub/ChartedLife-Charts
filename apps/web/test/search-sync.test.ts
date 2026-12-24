import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Regression guard v0.19.7 (Founder-reported):
// 1) Search results were hidden behind Pulse: phone header
//    overflow:hidden + backdrop-filter containing block clipped
//    the fixed dropdown at the header's bottom edge.
// 2) "Synced" label near profile button removed; only a sync
//    failure shows, as a retry bar under Pulse.
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
const tail = css.slice(css.lastIndexOf("v0.19.7: search results visible"));

describe("search dropdown + sync label guard", () => {
  it("final block un-clips header after every overflow:hidden header rule", () => {
    const finalBlock = css.lastIndexOf("v0.19.7: search results visible");
    expect(css.lastIndexOf("header{overflow:visible}")).toBeGreaterThan(css.lastIndexOf("header{overflow:hidden}"));
    expect(tail).toContain("header{overflow:visible}");
    expect(tail).toContain(".top-stack{position:relative;z-index:90;overflow:visible}");
  });

  it("results layer above dim backdrop/Pulse, scroll, tappable rows", () => {
    expect(tail).toContain(".search-box .panel-backdrop{z-index:139}");
    expect(tail).toContain("z-index:141");
    expect(tail).toContain("max-height:min(58dvh,560px);overflow-y:auto");
    expect(tail).toContain("overscroll-behavior:contain");
    expect(tail).toContain(".search-main{min-height:48px}");
    // Phone: fixed sheet below input, physical left/right = EN/AR same.
    expect(tail).toContain("position:fixed;top:calc(64px + env(safe-area-inset-top))");
    expect(tail).toContain("left:10px;right:10px;width:auto");
    // Close paths kept: outside tap, Escape, cancel button.
    expect(app).toContain('closest("[data-search-root]")');
    expect(app).toContain('e.key === "Escape"');
    expect(app).toContain('className="search-cancel"');
    expect(app).toContain('className="search-results"');
  });

  it("no Synced/Syncing/paused label; error-only retry bar under Pulse", () => {
    expect(app).not.toContain('"syncSynced"');
    expect(app).not.toContain('"syncSyncing"');
    expect(app).not.toContain('"syncPaused"');
    expect(app).not.toContain("sync-indicator");
    expect(i18n).not.toContain("syncSynced:");
    // Error bar is outside <header>, after the Pulse strip.
    const headerEnd = app.indexOf("</header>");
    const bar = app.indexOf('className="sync-error-bar"');
    expect(bar).toBeGreaterThan(headerEnd);
    expect(bar).toBeGreaterThan(app.indexOf('className="pulse-strip"'));
    expect(app).toContain('cloudUser && syncStatus === "error"');
    expect(app).toContain('t("syncErrorRetry")');
    expect(tail).toContain(".sync-error-bar{");
    expect(tail).toContain("min-height:44px");
  });
});
