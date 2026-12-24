import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

// Phase A scorecard defect: re-selecting the current symbol cleared
// candles, but the feed effect is keyed on symbol/interval and
// neither changed, so history never reloaded — one live candle with
// a mismatched axis. Same class for the active timeframe.
describe("v0.22.3 reselect no-op guards", () => {
  it("switchSymbol returns early for the current symbol, before clearing candles", () => {
    const guard = app.indexOf("if (target.symbol === symbol &&");
    const clear = app.indexOf("setCandles([]); setStatus(\"loading\"); // no stale-candle flash");
    expect(guard).toBeGreaterThan(-1);
    expect(clear).toBeGreaterThan(guard);
    // The guard closes sheets and exits replay, but never clears data.
    const guardBlock = app.slice(guard, app.indexOf("return;", guard));
    expect(guardBlock).toContain("exitReplay()");
    expect(guardBlock).toContain("setSearchOpen(false)");
    expect(guardBlock).not.toContain("setCandles");
    expect(guardBlock).not.toContain("setStatus");
  });

  it("switchInterval guards the active interval and owns both timeframe buttons", () => {
    expect(app).toContain("const switchInterval = useCallback((next: Interval)");
    const guard = app.indexOf("if (next === interval) return;");
    const clear = app.indexOf("setCandles([]);", guard);
    expect(guard).toBeGreaterThan(-1);
    expect(clear).toBeGreaterThan(guard);
    // Favourites row + full grid + v0.29.0 segmented top bar all
    // route through the guard; no inline clear-and-setInterval remains.
    expect(app.match(/onClick=\{\(\) => switchInterval\(i\)\}/g)).toHaveLength(3);
    expect(app).toContain("if (next !== interval2)");
    expect(app).not.toContain('setInterval(i); setOpenPanel(null)');
  });

  it("version v0.22.3 in EN/AR + changelog entry", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(changelog).toContain("## v0.22.3");
    expect(changelog).toContain("reselect");
  });
});
