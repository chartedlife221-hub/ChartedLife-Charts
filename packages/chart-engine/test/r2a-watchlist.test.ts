import { describe, expect, it } from "vitest";
import {
  MAX_WATCHLISTS, MAX_WATCHLIST_NAME, MAX_WATCHLIST_SYMBOLS,
  activeWatchlist, activeWatchlistSymbols, addSymbolToActive,
  createWatchlist, deleteWatchlist, moveSymbolToList, renameWatchlist,
  setActiveWatchlist, toggleSymbolInActive, validateWatchlists,
  type WatchlistsState,
} from "../src/index.js";

const FALLBACK = ["BTCUSDT", "ETHUSDT"];
const sym = (i: number) => `S${i}USDT`;
const many = (n: number) => Array.from({ length: n }, (_, i) => sym(i));

const twoLists = (): WatchlistsState => ({
  lists: [
    { id: "a", name: "Main", symbols: ["BTCUSDT", "DXY"] },
    { id: "b", name: "Alts", symbols: ["SOLUSDT"] },
  ],
  activeId: "a",
});

describe("R2a watchlist migration / validation", () => {
  it("migrates legacy string[] to one default list, sanitised + deduped", () => {
    const s = validateWatchlists(
      [" btcusdt ", "BTCUSDT", "DXY", "!!", 42, null, "ethusdt"], FALLBACK);
    expect(s).toEqual({
      lists: [{ id: "default", name: "Watchlist",
        symbols: ["BTCUSDT", "DXY", "ETHUSDT"] }],
      activeId: "default",
    });
  });

  it("legacy empty array stays deliberately empty, not the fallback", () => {
    expect(activeWatchlistSymbols(validateWatchlists([], FALLBACK))).toEqual([]);
  });

  it("invalid values and all-invalid legacy fall back (sanitised)", () => {
    for (const bad of [undefined, null, "BTCUSDT", 42, {}, { lists: "x" },
      { lists: [] }, { lists: [42, null] }, ["!!", 42, null]]) {
      const s = validateWatchlists(bad, [" btcusdt ", "BTCUSDT", "!!"]);
      expect(activeWatchlistSymbols(s)).toEqual(["BTCUSDT"]);
      expect(s.lists).toHaveLength(1);
      expect(s.activeId).toBe(s.lists[0]!.id);
    }
    // Even a junk fallback still yields one valid empty list.
    const s = validateWatchlists(null, ["!!"]);
    expect(s.lists).toHaveLength(1);
    expect(activeWatchlistSymbols(s)).toEqual([]);
  });

  it("sanitises stored state: names, symbols, duplicate ids, bad activeId", () => {
    const s = validateWatchlists({
      lists: [
        { id: "a", name: `  ${"x".repeat(60)}  `,
          symbols: ["solusdt", "SOLUSDT", "DXY", "bad-symbol!"] },
        { id: "a", name: "", symbols: ["ETHUSDT"] },
        { name: "No id", symbols: "junk" },
        "junk",
      ],
      activeId: "missing",
    }, FALLBACK);
    expect(s.lists).toHaveLength(3);
    expect(s.lists[0]!.name).toBe("x".repeat(MAX_WATCHLIST_NAME));
    expect(s.lists[0]!.symbols).toEqual(["SOLUSDT", "DXY"]);
    // Duplicate id regenerated, symbols kept; empty name defaulted.
    expect(s.lists[1]!.id).not.toBe("a");
    expect(s.lists[1]!.symbols).toEqual(["ETHUSDT"]);
    expect(s.lists[1]!.name).toBe("List 2");
    expect(s.lists[2]!.symbols).toEqual([]);
    expect(new Set(s.lists.map((l) => l.id)).size).toBe(3);
    expect(s.activeId).toBe("a");
  });

  it("keeps a valid activeId and allows same symbol in several lists", () => {
    const s = validateWatchlists({
      lists: [
        { id: "a", name: "A", symbols: ["BTCUSDT"] },
        { id: "b", name: "B", symbols: ["BTCUSDT"] },
      ],
      activeId: "b",
    }, FALLBACK);
    expect(s.activeId).toBe("b");
    expect(activeWatchlist(s).name).toBe("B");
    expect(s.lists[0]!.symbols).toEqual(["BTCUSDT"]);
  });

  it("caps lists at MAX_WATCHLISTS and symbols per list", () => {
    const lists = Array.from({ length: MAX_WATCHLISTS + 5 }, (_, i) => ({
      id: `l${i}`, name: `L${i}`, symbols: many(MAX_WATCHLIST_SYMBOLS + 10),
    }));
    const s = validateWatchlists({ lists, activeId: "l0" }, FALLBACK);
    expect(s.lists).toHaveLength(MAX_WATCHLISTS);
    expect(s.lists[0]!.symbols).toHaveLength(MAX_WATCHLIST_SYMBOLS);
    // Legacy migration honours the per-list cap too.
    const legacy = validateWatchlists(many(80), FALLBACK);
    expect(activeWatchlistSymbols(legacy)).toHaveLength(MAX_WATCHLIST_SYMBOLS);
  });
});

describe("R2a watchlist list operations", () => {
  it("create appends empty list, activates it, defaults/trims name", () => {
    const s = createWatchlist(twoLists(), "  Gold  ", "gold")!;
    expect(s.lists).toHaveLength(3);
    expect(s.lists[2]).toEqual({ id: "gold", name: "Gold", symbols: [] });
    expect(s.activeId).toBe("gold");
    expect(createWatchlist(twoLists(), "   ", "x")!.lists[2]!.name).toBe("List 3");
    expect(createWatchlist(twoLists(), "y".repeat(60), "x")!.lists[2]!.name)
      .toBe("y".repeat(MAX_WATCHLIST_NAME));
  });

  it("create returns null at cap, on duplicate or empty id", () => {
    let s = validateWatchlists([], FALLBACK);
    for (let i = 1; i < MAX_WATCHLISTS; i++) {
      s = createWatchlist(s, `L${i}`, `l${i}`)!;
    }
    expect(s.lists).toHaveLength(MAX_WATCHLISTS);
    expect(createWatchlist(s, "One more", "overflow")).toBeNull();
    expect(createWatchlist(twoLists(), "Dup", "a")).toBeNull();
    expect(createWatchlist(twoLists(), "Empty", "  ")).toBeNull();
  });

  it("rename trims/caps; empty name or unknown id is a no-op", () => {
    const s = renameWatchlist(twoLists(), "b", "  Majors  ");
    expect(s.lists[1]!.name).toBe("Majors");
    expect(renameWatchlist(twoLists(), "b", "   ")).toEqual(twoLists());
    expect(renameWatchlist(twoLists(), "nope", "X")).toEqual(twoLists());
  });

  it("delete never removes the last list; unknown id is a no-op", () => {
    const one = validateWatchlists(["BTCUSDT"], FALLBACK);
    expect(deleteWatchlist(one, "default")).toEqual(one);
    expect(deleteWatchlist(twoLists(), "nope")).toEqual(twoLists());
  });

  it("delete removes list and re-activates a neighbour when needed", () => {
    const s = deleteWatchlist(twoLists(), "a"); // active deleted
    expect(s.lists.map((l) => l.id)).toEqual(["b"]);
    expect(s.activeId).toBe("b");
    const keep = deleteWatchlist(twoLists(), "b"); // non-active deleted
    expect(keep.activeId).toBe("a");
    // Deleting the active last list activates the previous one.
    const three: WatchlistsState = {
      lists: [...twoLists().lists, { id: "c", name: "C", symbols: [] }],
      activeId: "c",
    };
    expect(deleteWatchlist(three, "c").activeId).toBe("b");
    expect(deleteWatchlist({ ...three, activeId: "b" }, "b").activeId).toBe("c");
  });

  it("setActive switches only to a known list", () => {
    expect(setActiveWatchlist(twoLists(), "b").activeId).toBe("b");
    expect(setActiveWatchlist(twoLists(), "nope")).toEqual(twoLists());
  });
});

describe("R2a watchlist symbol operations", () => {
  it("move removes from source and appends to destination", () => {
    const s = moveSymbolToList(twoLists(), "dxy", "a", "b");
    expect(s.lists[0]!.symbols).toEqual(["BTCUSDT"]);
    expect(s.lists[1]!.symbols).toEqual(["SOLUSDT", "DXY"]);
    expect(s.activeId).toBe("a");
  });

  it("move dedupes when destination already holds the symbol", () => {
    const state = twoLists();
    state.lists[1]!.symbols.push("DXY");
    const s = moveSymbolToList(state, "DXY", "a", "b");
    expect(s.lists[0]!.symbols).toEqual(["BTCUSDT"]);
    expect(s.lists[1]!.symbols).toEqual(["SOLUSDT", "DXY"]);
  });

  it("move into a full destination is a no-op (symbol never lost)", () => {
    const state = twoLists();
    state.lists[1]!.symbols = many(MAX_WATCHLIST_SYMBOLS);
    expect(moveSymbolToList(state, "DXY", "a", "b")).toEqual(state);
    // ...unless the full destination already holds it (dedupe path).
    state.lists[1]!.symbols[0] = "DXY";
    const s = moveSymbolToList(state, "DXY", "a", "b");
    expect(s.lists[0]!.symbols).toEqual(["BTCUSDT"]);
    expect(s.lists[1]!.symbols).toHaveLength(MAX_WATCHLIST_SYMBOLS);
  });

  it("move no-ops: same list, unknown list, absent or invalid symbol", () => {
    const state = twoLists();
    expect(moveSymbolToList(state, "DXY", "a", "a")).toEqual(state);
    expect(moveSymbolToList(state, "DXY", "a", "nope")).toEqual(state);
    expect(moveSymbolToList(state, "DXY", "nope", "b")).toEqual(state);
    expect(moveSymbolToList(state, "ETHUSDT", "a", "b")).toEqual(state);
    expect(moveSymbolToList(state, "!!", "a", "b")).toEqual(state);
  });

  it("add/toggle act on the active list only, honouring cap + dedupe", () => {
    let s = addSymbolToActive(twoLists(), " ethusdt ");
    expect(activeWatchlistSymbols(s)).toEqual(["BTCUSDT", "DXY", "ETHUSDT"]);
    expect(s.lists[1]!.symbols).toEqual(["SOLUSDT"]);
    s = addSymbolToActive(s, "ETHUSDT"); // duplicate
    s = addSymbolToActive(s, "!!"); // invalid
    expect(activeWatchlistSymbols(s)).toEqual(["BTCUSDT", "DXY", "ETHUSDT"]);
    s = toggleSymbolInActive(s, "ETHUSDT"); // off
    expect(activeWatchlistSymbols(s)).toEqual(["BTCUSDT", "DXY"]);
    s = toggleSymbolInActive(s, "ETHUSDT"); // back on
    expect(activeWatchlistSymbols(s)).toEqual(["BTCUSDT", "DXY", "ETHUSDT"]);

    const full: WatchlistsState = {
      lists: [{ id: "a", name: "A", symbols: many(MAX_WATCHLIST_SYMBOLS) }],
      activeId: "a",
    };
    expect(addSymbolToActive(full, "NEWUSDT")).toEqual(full);
    expect(toggleSymbolInActive(full, "NEWUSDT")).toEqual(full);
    // Toggling off still works at cap.
    expect(activeWatchlistSymbols(toggleSymbolInActive(full, sym(0))))
      .toHaveLength(MAX_WATCHLIST_SYMBOLS - 1);
  });

  it("operations never mutate their input; symbol copy is detached", () => {
    const state = twoLists();
    const snapshot = structuredClone(state);
    moveSymbolToList(state, "DXY", "a", "b");
    addSymbolToActive(state, "ETHUSDT");
    deleteWatchlist(state, "b");
    renameWatchlist(state, "a", "New");
    createWatchlist(state, "New", "c");
    expect(state).toEqual(snapshot);
    const copy = activeWatchlistSymbols(state);
    copy.push("HACKUSDT");
    expect(activeWatchlistSymbols(state)).toEqual(["BTCUSDT", "DXY"]);
  });
});
