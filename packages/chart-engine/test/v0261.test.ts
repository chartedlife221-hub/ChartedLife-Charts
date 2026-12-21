import { describe, expect, it } from "vitest";
import {
  DOCK_WATCH_COLUMNS, DOCK_WIDTH_PX, dedupePalettePopular,
  dockPanelsVisible, dockWatchSymbolPx, shortcutAction,
} from "../src/workspace.js";

const ev = (key: string, extra: object = {}) => ({
  key, ctrlKey: false, metaKey: false, altKey: false, shiftKey: false,
  targetTag: "BODY", targetEditable: false, ...extra,
});

describe("v0.26.1 D2.1 repair logic", () => {
  it("Shift+F focus precedence however the browser reports it", () => {
    // key "F" (normal) and key "f" + shiftKey (automation/some layouts)
    expect(shortcutAction(ev("F", { shiftKey: true }))).toEqual({ type: "focus" });
    expect(shortcutAction(ev("f", { shiftKey: true }))).toEqual({ type: "focus" });
    expect(shortcutAction(ev("F"))).toEqual({ type: "focus" });
    // plain f stays Fibonacci; other Shift+letters are not tools
    expect(shortcutAction(ev("f"))).toEqual({ type: "tool", tool: "fib" });
    expect(shortcutAction(ev("C", { shiftKey: true }))).toBeNull();
    expect(shortcutAction(ev("c", { shiftKey: true }))).toBeNull();
    // typing guard + browser combos still hold
    expect(shortcutAction(ev("f", { shiftKey: true, targetTag: "INPUT" }))).toBeNull();
    expect(shortcutAction(ev("F", { shiftKey: true, ctrlKey: true }))).toBeNull();
    expect(shortcutAction(ev("Escape"))).toEqual({ type: "escape" });
  });

  it("dock geometry: one 300px width, watch columns fit inside it", () => {
    expect(DOCK_WIDTH_PX).toBe(300);
    const c = DOCK_WATCH_COLUMNS;
    const fixed = c.padding * 2 + c.last + c.change + c.spark
      + c.remove + c.gap * 3;
    expect(fixed + dockWatchSymbolPx()).toBe(DOCK_WIDTH_PX);
    expect(dockWatchSymbolPx()).toBe(94);
    expect(dockWatchSymbolPx()).toBeGreaterThanOrEqual(c.symbolMin);
  });

  it("exactly one dock panel visible per tab, none when closed", () => {
    for (const tab of ["watch", "alerts", "layouts", "clats"] as const) {
      const vis = dockPanelsVisible(tab);
      expect(Object.values(vis).filter(Boolean)).toHaveLength(1);
      expect(vis[tab]).toBe(true);
    }
    expect(Object.values(dockPanelsVisible(null)).filter(Boolean)).toHaveLength(0);
  });

  it("palette popular never duplicates recent", () => {
    const popular = [{ symbol: "BTCUSDT" }, { symbol: "ETHUSDT" }, { symbol: "SOLUSDT" }];
    expect(dedupePalettePopular(["BTCUSDT", "SOLUSDT"], popular))
      .toEqual([{ symbol: "ETHUSDT" }]);
    expect(dedupePalettePopular([], popular)).toEqual(popular);
  });
});
