import { describe, expect, it } from "vitest";
import {
  createWatchlist, deleteDrawings, insertSymbolInList,
  multiSelectLongPress, multiSelectTap, quickAlertTarget,
  replaceActiveWatchlistSymbols, toggleSymbolInActive,
  validateWatchlists,
} from "../src/index.js";

describe("v0.32.1 multi-select logic", () => {
  it("long-press selected drawing enters mode, tap another adds", () => {
    // Audit repro: drawing A single-selected, long-press A, tap B.
    let ids = multiSelectLongPress(["a"], "a", "a");
    expect(ids).toEqual(["a"]); // not toggled off
    ids = multiSelectTap(ids, "b");
    expect(ids).toEqual(["a", "b"]);
    ids = multiSelectTap(ids, "a");
    expect(ids).toEqual(["b"]); // tap member toggles off
  });
  it("long-press with no selection / other selection includes pressed", () => {
    expect(multiSelectLongPress([], null, "x")).toEqual(["x"]);
    expect(multiSelectLongPress(["a"], "a", "b")).toEqual(["a", "b"]);
    expect(multiSelectLongPress(["a", "b"], "b", "a")).toEqual(["b"]);
  });
  it("group delete removes selected, locked kept", () => {
    const d = (id: string, locked = false) => ({
      id, kind: "hline", a: { time: 1, price: 1 }, b: { time: 1, price: 1 },
      locked,
    }) as never;
    expect(deleteDrawings([d("a"), d("b"), d("c", true)], ["a", "c"])
      .map((x: { id: string }) => x.id)).toEqual(["b", "c"]);
  });
});

describe("v0.32.1 watchlist isolation", () => {
  it("adding to custom list never touches main; counts consistent", () => {
    let s = validateWatchlists(null, ["BTCUSDT", "ETHUSDT"]);
    s = createWatchlist(s, "Gold", "gold")!;
    s = toggleSymbolInActive(s, "XAUUSDT");
    const main = s.lists.find((l) => l.id !== "gold")!;
    const gold = s.lists.find((l) => l.id === "gold")!;
    expect(main.symbols).toEqual(["BTCUSDT", "ETHUSDT"]);
    expect(gold.symbols).toEqual(["XAUUSDT"]);
    expect(s.lists.map((l) => l.symbols.length)).toEqual([2, 1]);
  });
  it("replace-active and insert-in-list touch only their list", () => {
    let s = validateWatchlists(null, ["BTCUSDT"]);
    s = createWatchlist(s, "Gold", "gold")!;
    s = replaceActiveWatchlistSymbols(s, ["PAXGUSDT"]);
    expect(s.lists[0]!.symbols).toEqual(["BTCUSDT"]);
    s = insertSymbolInList(s, s.lists[0]!.id, "ETHUSDT", 0);
    expect(s.lists[0]!.symbols).toEqual(["ETHUSDT", "BTCUSDT"]);
    expect(s.lists[1]!.symbols).toEqual(["PAXGUSDT"]);
  });
});

describe("v0.32.1 quick alert target", () => {
  it("±0.5% away from current, never instant cross", () => {
    expect(quickAlertTarget(100, 0.5)).toBeCloseTo(100.5);
    expect(quickAlertTarget(100, -0.5)).toBeCloseTo(99.5);
    expect(Number.isNaN(quickAlertTarget(0, 0.5))).toBe(true);
  });
});
