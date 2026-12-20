import { describe, expect, it } from "vitest";
import {
  clampPaletteIndex, movePaletteIndex, paletteVenue, shortcutAction,
} from "../src/workspace.js";

const ev = (key: string, extra: object = {}) => ({
  key, ctrlKey: false, metaKey: false, altKey: false,
  targetTag: "BODY", targetEditable: false, ...extra,
});

describe("v0.25.0 D1 command palette logic", () => {
  it("Ctrl/⌘+K opens search, even from a field", () => {
    expect(shortcutAction(ev("k", { metaKey: true }))).toEqual({ type: "search" });
    expect(shortcutAction(ev("K", { ctrlKey: true }))).toEqual({ type: "search" });
    expect(shortcutAction(ev("k", { metaKey: true, targetTag: "INPUT" })))
      .toEqual({ type: "search" });
    expect(shortcutAction(ev("k"))).toBeNull();
  });
  it("typing guard unchanged for other shortcuts", () => {
    expect(shortcutAction(ev("/", { targetTag: "INPUT" }))).toBeNull();
    expect(shortcutAction(ev("z", { ctrlKey: true, targetTag: "TEXTAREA" }))).toBeNull();
    expect(shortcutAction(ev("1", { targetEditable: true }))).toBeNull();
    expect(shortcutAction(ev("/"))).toEqual({ type: "search" });
  });
  it("palette index clamps and wraps", () => {
    expect(clampPaletteIndex(0, 5)).toBe(0);
    expect(clampPaletteIndex(99, 5)).toBe(4);
    expect(clampPaletteIndex(-3, 5)).toBe(0);
    expect(clampPaletteIndex(2, 0)).toBe(0);
    expect(movePaletteIndex(0, 5, 1)).toBe(1);
    expect(movePaletteIndex(4, 5, 1)).toBe(0);
    expect(movePaletteIndex(0, 5, -1)).toBe(4);
    expect(movePaletteIndex(0, 0, 1)).toBe(0);
  });
  it("venue label is honest", () => {
    expect(paletteVenue("BTCUSDT")).toBe("Binance Spot");
    expect(paletteVenue("XAUUSDT", "futures")).toBe("Binance Futures");
    expect(paletteVenue(null)).toBe("—");
  });
});
