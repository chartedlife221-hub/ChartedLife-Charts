import { describe, expect, it } from "vitest";
import {
  createLayout, escapeTopLayer, paneCrosshairTimes,
  resolveSyncCrosshair, splitAlreadyWatched, validateLayouts,
} from "../src/index.js";

describe("v0.29.1 synced crosshair default", () => {
  it("defaults on; only explicit false is off", () => {
    expect(resolveSyncCrosshair(undefined)).toBe(true);
    expect(resolveSyncCrosshair(null)).toBe(true);
    expect(resolveSyncCrosshair(true)).toBe(true);
    expect(resolveSyncCrosshair(false)).toBe(false);
    expect(resolveSyncCrosshair("yes")).toBe(true);
  });

  it("explicit off survives layout capture + validate round-trip", () => {
    const made = createLayout([], {
      name: "Grid", chartType: "candles", indicators: [],
      showClats: false, drawingsVisible: true, syncCrosshair: false,
      panes: [{ symbol: "BTCUSDT", interval: "15m" },
        { symbol: "ETHUSDT", interval: "1h" }],
    }, "g-off", 100)!;
    expect(made[0]!.syncCrosshair).toBe(false);
    const round = validateLayouts(JSON.parse(JSON.stringify(made)));
    expect(round[0]!.syncCrosshair).toBe(false);
    expect(resolveSyncCrosshair(round[0]!.syncCrosshair)).toBe(false);
  });

  it("legacy layout without the field resolves to on", () => {
    const legacy = validateLayouts([{
      id: "old", name: "Old", chartType: "candles", indicators: [],
      showClats: false, drawingsVisible: true, updatedAt: 1,
      panes: [{ symbol: "BTCUSDT", interval: "15m" },
        { symbol: "ETHUSDT", interval: "1h" }],
    }]);
    expect(legacy[0]!.syncCrosshair).toBeUndefined();
    expect(resolveSyncCrosshair(legacy[0]!.syncCrosshair)).toBe(true);
  });

  it("mirrors time to other panes, clears on leave (null)", () => {
    expect(paneCrosshairTimes(4, 0, 999, true))
      .toEqual([999, 999, 999, 999]);
    expect(paneCrosshairTimes(4, 0, null, true))
      .toEqual([null, null, null, null]);
  });
});

describe("v0.29.1 escape topmost layer", () => {
  it("dialog beats dock (shortcuts-over-dock audit defect)", () => {
    expect(escapeTopLayer({ help: true, dock: true })).toBe("help");
    expect(escapeTopLayer({ import: true, dock: true })).toBe("import");
    expect(escapeTopLayer({ share: true, panel: true })).toBe("share");
  });

  it("menus/search/panel beat dock; dock beats focus", () => {
    expect(escapeTopLayer({ gridMenu: true, dock: true })).toBe("gridMenu");
    expect(escapeTopLayer({ sortMenu: true, dock: true })).toBe("sortMenu");
    expect(escapeTopLayer({ search: true, dock: true })).toBe("search");
    expect(escapeTopLayer({ panel: true, dock: true })).toBe("panel");
    expect(escapeTopLayer({ dock: true, focus: true })).toBe("dock");
    expect(escapeTopLayer({ focus: true })).toBe("focus");
    expect(escapeTopLayer({})).toBe("none");
  });
});

describe("v0.29.1 import already-watched split", () => {
  it("flags duplicates, keeps fresh in order", () => {
    expect(splitAlreadyWatched(
      ["BTCUSDT", "ETHUSDT", "SOLUSDT"], ["BTCUSDT", "ETHUSDT"]))
      .toEqual({ fresh: ["SOLUSDT"], already: ["BTCUSDT", "ETHUSDT"] });
    expect(splitAlreadyWatched([], ["BTCUSDT"]))
      .toEqual({ fresh: [], already: [] });
    expect(splitAlreadyWatched(["btcusdt"], ["BTCUSDT"]).already)
      .toEqual(["btcusdt"]);
  });
});
