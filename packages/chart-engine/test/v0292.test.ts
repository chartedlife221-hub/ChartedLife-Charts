import { describe, expect, it } from "vitest";
import {
  escapeTopLayer, parseImportText, shortcutAction,
} from "../src/index.js";

describe("v0.29.2 Escape while typing", () => {
  it("Escape reaches the app from textarea/input/select/editable", () => {
    expect(shortcutAction({ key: "Escape", targetTag: "TEXTAREA" }))
      .toEqual({ type: "escape" });
    expect(shortcutAction({ key: "Escape", targetTag: "INPUT" }))
      .toEqual({ type: "escape" });
    expect(shortcutAction({ key: "Escape", targetTag: "SELECT" }))
      .toEqual({ type: "escape" });
    expect(shortcutAction({ key: "Escape", targetEditable: true }))
      .toEqual({ type: "escape" });
  });

  it("other keys stay typing-guarded", () => {
    expect(shortcutAction({ key: "t", targetTag: "TEXTAREA" })).toBeNull();
    expect(shortcutAction({ key: "Delete", targetTag: "INPUT" })).toBeNull();
    expect(shortcutAction({ key: "/", targetTag: "TEXTAREA" })).toBeNull();
  });

  it("import dialog is topmost over dock/watch", () => {
    expect(escapeTopLayer({ import: true, dock: true, watchlist: true }))
      .toBe("import");
    expect(escapeTopLayer({})).toBe("none");
  });
});

describe("v0.29.2 import nothing-recognisable honesty", () => {
  it("valid watchlist text parses (no nothing message post-preview)", () => {
    const preview = parseImportText(
      "BINANCE:BTCUSDT", new Set(["BTCUSDT"]));
    expect(preview?.kind).toBe("watchlist");
  });

  it("truly unrecognisable input parses to null", () => {
    expect(parseImportText("!!! ???", new Set(["BTCUSDT"]))).toBeNull();
    expect(parseImportText("", new Set())).toBeNull();
  });
});
