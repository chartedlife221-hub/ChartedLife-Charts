import { describe, expect, it } from "vitest";
import {
  DEFAULT_GRID_PANES, LINK_GROUPS, MAX_GRID_PANES, PANE_COUNTS,
  THREE_POINT_KINDS, TWO_POINT_KINDS, applyLinkedSymbol, createLayout,
  defaultFibChannelThird, defaultPitchforkThird, distanceToFibChannel,
  distanceToPitchfork, fibChannelLines, fibChannelSegmentsPx,
  gridOrientation, isThreePointKind, normalizeGridPanes, paneCrosshairTimes,
  pickThresholdPx, pitchforkLines, pitchforkSegmentsPx, placementOnRelease,
  setGridPane, validateDrawings, validateFavourites, validateLayouts,
  validateLinkGroup, validatePaneCount, visiblePaneCount,
  type LayoutPane,
} from "../src/index.js";

const pane = (symbol: string, patch: Partial<LayoutPane> = {}): LayoutPane =>
  ({ symbol, interval: "15m", ...patch });

describe("R2-B 6-pane grid", () => {
  it("pane count includes 6, junk still falls back", () => {
    expect(PANE_COUNTS).toEqual([1, 2, 4, 6]);
    expect(validatePaneCount(6)).toBe(6);
    expect(validatePaneCount(3)).toBe(1);
    expect(validatePaneCount("6")).toBe(1);
    expect(validatePaneCount(undefined, true)).toBe(2);
    expect(visiblePaneCount(6, 899)).toBe(1);
    expect(visiblePaneCount(6, 900)).toBe(6);
    expect(paneCrosshairTimes(6, 2, 99, true)).toEqual([99, 99, 99, 99, 99, 99]);
    expect(paneCrosshairTimes(6, 2, 99, false))
      .toEqual([null, null, 99, null, null, null]);
  });

  it("defaults + normalize fill exactly 6 slots, extras dropped", () => {
    expect(MAX_GRID_PANES).toBe(6);
    expect(DEFAULT_GRID_PANES).toHaveLength(6);
    expect(normalizeGridPanes(undefined)).toEqual(DEFAULT_GRID_PANES);
    const panes = normalizeGridPanes([
      { symbol: "btcusdt", interval: "5m", linkGroup: "red" },
      { symbol: "bad symbol!" }, null,
      { symbol: "SOLUSDT", interval: "bogus" },
      { symbol: "DOGEUSDT", interval: "1d", linkGroup: "purple" },
      { symbol: "ADAUSDT", interval: "4h", linkGroup: "none" },
      { symbol: "LINKUSDT", interval: "1h" },
    ]);
    expect(panes).toHaveLength(6);
    expect(panes[0]).toEqual({ symbol: "BTCUSDT", interval: "5m", linkGroup: "red" });
    expect(panes[1]!.symbol).toBe("ETHUSDT"); // default fill
    expect(panes[3]).toEqual({ symbol: "SOLUSDT", interval: "15m" });
    // Invalid group dropped (absent = none), explicit none preserved.
    expect(panes[4]).toEqual({ symbol: "DOGEUSDT", interval: "1d" });
    expect(panes[5]).toEqual({ symbol: "ADAUSDT", interval: "4h", linkGroup: "none" });
  });

  it("setGridPane patches slots 4-5 and linkGroup, rejects 6+", () => {
    const base = normalizeGridPanes([]);
    const next = setGridPane(base, 5, { symbol: "DOGEUSDT", linkGroup: "gold" });
    expect(next[5]).toEqual({ symbol: "DOGEUSDT", interval: "4h", linkGroup: "gold" });
    expect(next[4]).toEqual(base[4]);
    expect(setGridPane(base, 6, { symbol: "DOGEUSDT" })).toEqual(base);
    expect(setGridPane(base, -1, { symbol: "DOGEUSDT" })).toEqual(base);
    // Clearing a group back to none is preserved explicitly.
    expect(setGridPane(next, 5, { linkGroup: "none" })[5]!.linkGroup).toBe("none");
  });

  it("orientation: 6 is 3x2 wide, 2x3 tall; cols*rows == count", () => {
    expect(gridOrientation(6, 1600, 900)).toEqual({ cols: 3, rows: 2, label: "3x2" });
    expect(gridOrientation(6, 900, 1600)).toEqual({ cols: 2, rows: 3, label: "2x3" });
    expect(gridOrientation(6, 1000, 1000).label).toBe("3x2"); // square = wide
    expect(gridOrientation(6, NaN, NaN).label).toBe("3x2"); // unknown = wide
    expect(gridOrientation(4, 900, 1600)).toEqual({ cols: 2, rows: 2, label: "2x2" });
    expect(gridOrientation(2, 1600, 900).label).toBe("2x1");
    expect(gridOrientation(2, 900, 1600).label).toBe("1x2");
    expect(gridOrientation(1, 900, 1600)).toEqual({ cols: 1, rows: 1, label: "1x1" });
    for (const n of PANE_COUNTS) {
      for (const [w, h] of [[1600, 900], [900, 1600]] as const) {
        const o = gridOrientation(n, w, h);
        expect(o.cols * o.rows).toBe(n);
      }
    }
  });

  it("layout capture/validate keep up to 6 panes + link groups", () => {
    const capture = {
      name: "Six", chartType: "candles" as const, indicators: [],
      showClats: false, drawingsVisible: true,
      panes: [
        pane("BTCUSDT", { linkGroup: "red" }), pane("ETHUSDT"),
        pane("XAUUSDT"), pane("SOLUSDT"), pane("BNBUSDT"),
        pane("XRPUSDT", { linkGroup: "blue" }), pane("DOGEUSDT"),
      ],
    };
    const made = createLayout([], capture, "g6", 100)!;
    expect(made[0]!.panes).toHaveLength(6);
    expect(made[0]!.panes[0]!.linkGroup).toBe("red");
    expect(made[0]!.panes[5]!.linkGroup).toBe("blue");
    const round = validateLayouts(JSON.parse(JSON.stringify(made)));
    expect(round[0]!.panes).toEqual(made[0]!.panes);
    // Legacy layout without linkGroup round-trips without the field.
    const legacy = validateLayouts([{
      id: "old", name: "Old", chartType: "candles", indicators: [],
      showClats: false, drawingsVisible: true, updatedAt: 1,
      panes: [{ symbol: "BTCUSDT", interval: "15m" }],
    }]);
    expect(legacy[0]!.panes[0]).toEqual({ symbol: "BTCUSDT", interval: "15m" });
  });
});

describe("R2-B colour link groups (symbol only)", () => {
  const panes: LayoutPane[] = [
    pane("BTCUSDT", { linkGroup: "red" }),
    pane("ETHUSDT", { interval: "1h", linkGroup: "red" }),
    pane("SOLUSDT", { linkGroup: "blue" }),
    pane("XAUUSDT"), // unlinked
    pane("BNBUSDT", { linkGroup: "none" }),
    pane("XRPUSDT", { linkGroup: "red" }),
  ];

  it("validateLinkGroup accepts the palette, else none", () => {
    expect(LINK_GROUPS).toEqual(["none", "red", "blue", "green", "gold"]);
    for (const g of LINK_GROUPS) expect(validateLinkGroup(g)).toBe(g);
    expect(validateLinkGroup("purple")).toBe("none");
    expect(validateLinkGroup(undefined)).toBe("none");
  });

  it("linked symbol updates same group only, intervals untouched", () => {
    const next = applyLinkedSymbol(panes, 0, "dogeusdt");
    expect(next.map((p) => p.symbol))
      .toEqual(["DOGEUSDT", "DOGEUSDT", "SOLUSDT", "XAUUSDT", "BNBUSDT", "DOGEUSDT"]);
    expect(next[1]!.interval).toBe("1h"); // symbol-only linking
    expect(panes[0]!.symbol).toBe("BTCUSDT"); // input not mutated
  });

  it("unlinked / none source changes only itself", () => {
    expect(applyLinkedSymbol(panes, 3, "ADAUSDT").map((p) => p.symbol))
      .toEqual(["BTCUSDT", "ETHUSDT", "SOLUSDT", "ADAUSDT", "BNBUSDT", "XRPUSDT"]);
    expect(applyLinkedSymbol(panes, 4, "ADAUSDT")[5]!.symbol).toBe("XRPUSDT");
  });

  it("invalid symbol / index is an unchanged copy; short lists stay short", () => {
    expect(applyLinkedSymbol(panes, 0, "bad symbol!")).toEqual(panes);
    expect(applyLinkedSymbol(panes, 9, "DOGEUSDT")).toEqual(panes);
    const two = [pane("BTCUSDT", { linkGroup: "green" }), pane("ETHUSDT", { linkGroup: "green" })];
    const next = applyLinkedSymbol(two, 1, "SOLUSDT");
    expect(next).toHaveLength(2);
    expect(next.map((p) => p.symbol)).toEqual(["SOLUSDT", "SOLUSDT"]);
  });
});

describe("R2-B pitchfork geometry", () => {
  const a = { time: 0, price: 100 };
  const b = { time: 10, price: 120 };
  const c = { time: 20, price: 90 };

  it("median bisects b/c, parallels share its direction", () => {
    const lines = pitchforkLines(a, b, c);
    expect(lines.map((l) => l.role)).toEqual(["median", "b", "c"]);
    // Midpoint of b/c = (15, 105); median a -> a + 2*(mid-a).
    expect(lines[0]).toEqual({ role: "median", p1: a, p2: { time: 30, price: 110 } });
    expect(lines[1]).toEqual({ role: "b", p1: b, p2: { time: 40, price: 130 } });
    expect(lines[2]).toEqual({ role: "c", p1: c, p2: { time: 50, price: 100 } });
    for (const l of lines) {
      expect(l.p2.time - l.p1.time).toBe(30);
      expect(l.p2.price - l.p1.price).toBe(10);
    }
  });

  it("default third mirrors b across pivot price, after b", () => {
    expect(defaultPitchforkThird(a, b)).toEqual({ time: 20, price: 80 });
  });

  it("pixel segments extend to right edge; hit distance matches paint", () => {
    const A = { x: 0, y: 100 }, B = { x: 10, y: 80 }, C = { x: 20, y: 110 };
    const finite = pitchforkSegmentsPx(A, B, C);
    expect(finite[0]!.p2).toEqual({ x: 30, y: 90 });
    const extended = pitchforkSegmentsPx(A, B, C, 300);
    for (const s of extended) expect(s.p2.x).toBe(300);
    // On the median line: distance 0. Far away: large.
    expect(distanceToPitchfork(15, 95, A, B, C)).toBeCloseTo(0);
    expect(distanceToPitchfork(15, 0, A, B, C)).toBeGreaterThan(50);
    // Extended tail is pickable only when plotW is passed.
    const { p1, p2 } = extended[0]!;
    const tail = { x: p1.x + (p2.x - p1.x) * 0.95, y: p1.y + (p2.y - p1.y) * 0.95 };
    expect(distanceToPitchfork(tail.x, tail.y, A, B, C, 300)).toBeLessThan(1);
    expect(distanceToPitchfork(tail.x, tail.y, A, B, C)).toBeGreaterThan(100);
  });
});

describe("R2-B fib channel geometry", () => {
  const a = { time: 0, price: 100 };
  const b = { time: 10, price: 110 };
  const c = { time: 0, price: 80 }; // level-1 parallel below a

  it("levels offset base line by f*(c-a); level 1 passes through c", () => {
    const lines = fibChannelLines(a, b, c);
    expect(lines.map((l) => l.level)).toEqual([0, 0.236, 0.382, 0.5, 0.618, 0.786, 1]);
    expect(lines[0]).toMatchObject({ p1: a, p2: b });
    expect(lines.at(-1)).toMatchObject({ p1: c, p2: { time: 10, price: 90 } });
    const half = lines.find((l) => l.level === 0.5)!;
    expect(half.p1).toEqual({ time: 0, price: 90 });
    expect(half.p2).toEqual({ time: 10, price: 100 });
    expect(lines[0]!.color).toBeUndefined();
  });

  it("fib settings filter hidden levels and carry colours", () => {
    const lines = fibChannelLines(a, b, c, {
      showLabels: true, extend: false,
      levels: [
        { level: 0, color: "#111111", visible: true },
        { level: 0.5, color: "#222222", visible: false },
        { level: 1, color: "#333333", visible: true },
      ],
    });
    expect(lines.map((l) => [l.level, l.color]))
      .toEqual([[0, "#111111"], [1, "#333333"]]);
  });

  it("default third sits below a; pixel hit distance works", () => {
    expect(defaultFibChannelThird(a, b)).toEqual({ time: 0, price: 95 });
    expect(defaultFibChannelThird({ time: 0, price: 200 }, { time: 10, price: 200 }))
      .toEqual({ time: 0, price: 198 });
    const A = { x: 0, y: 100 }, B = { x: 100, y: 90 }, C = { x: 0, y: 140 };
    const segs = fibChannelSegmentsPx(A, B, C, undefined, 400);
    for (const s of segs) expect(s.p2.x).toBe(400);
    expect(distanceToFibChannel(50, 95, A, B, C)).toBeCloseTo(0); // on base line
    expect(distanceToFibChannel(50, 0, A, B, C)).toBeGreaterThan(50);
  });
});

describe("R2-B drawing kind registration", () => {
  it("both kinds are two-point placement + three-anchor, fat pick", () => {
    for (const kind of ["pitchfork", "fibchannel"] as const) {
      expect(TWO_POINT_KINDS.has(kind)).toBe(true);
      expect(THREE_POINT_KINDS.has(kind)).toBe(true);
      expect(isThreePointKind(kind)).toBe(true);
      expect(placementOnRelease(kind, 2)).toBe("await-end");
      expect(placementOnRelease(kind, 40)).toBe("place");
      expect(pickThresholdPx(kind)).toBe(24);
    }
    expect(isThreePointKind("trendline")).toBe(false);
  });

  it("validateDrawings keeps stored c, defaults missing c, drops degenerate", () => {
    const out = validateDrawings([
      { id: "p1", kind: "pitchfork", a: { time: 0, price: 100 },
        b: { time: 10, price: 120 }, c: { time: 20, price: 90 }, color: "#f0b90b" },
      { id: "p2", kind: "pitchfork", a: { time: 0, price: 100 },
        b: { time: 10, price: 120 }, color: "#f0b90b" },
      { id: "f1", kind: "fibchannel", a: { time: 0, price: 100 },
        b: { time: 10, price: 110 }, color: "#f0b90b" },
      { id: "x1", kind: "pitchfork", a: { time: 0, price: 100 },
        b: { time: 0, price: 100 }, color: "#f0b90b" },
    ]);
    expect(out.map((d) => d.id)).toEqual(["p1", "p2", "f1"]);
    expect(out[0]!.c).toEqual({ time: 20, price: 90 });
    expect(out[1]!.c).toEqual(defaultPitchforkThird(out[1]!.a, out[1]!.b));
    expect(out[2]!.c).toEqual(defaultFibChannelThird(out[2]!.a, out[2]!.b));
  });

  it("favourites accept both tools, unknown still dropped", () => {
    const fav = validateFavourites({ tools: ["pitchfork", "fibchannel", "bogus"] });
    expect(fav.tools).toEqual(["pitchfork", "fibchannel"]);
  });
});
