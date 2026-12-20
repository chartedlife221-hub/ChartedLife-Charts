import { describe, expect, it } from "vitest";
import { MIN_POSITION_BARS, ensurePositionSpan } from "../src/geometry.js";
import { selectAnchoredLabels } from "../src/labels.js";

const H = 3_600_000; // 1h bars

describe("v0.23.1 zero-width position guard", () => {
  it("entry/target same time extends target to the minimum span, price untouched", () => {
    const a = { time: 1_000 * H, price: 100 };
    const b = ensurePositionSpan(a, { time: a.time, price: 110 }, H);
    expect(b.time - a.time).toBe(MIN_POSITION_BARS * H);
    expect(b.price).toBe(110);
  });
  it("short span extends, adequate span unchanged, leftward span extends left", () => {
    const a = { time: 1_000 * H, price: 100 };
    expect(ensurePositionSpan(a, { time: a.time + 3 * H, price: 110 }, H).time)
      .toBe(a.time + MIN_POSITION_BARS * H);
    const wide = { time: a.time + 40 * H, price: 110 };
    expect(ensurePositionSpan(a, wide, H)).toBe(wide);
    expect(ensurePositionSpan(a, { time: a.time - 2 * H, price: 90 }, H).time)
      .toBe(a.time - MIN_POSITION_BARS * H);
  });
});

describe("v0.23.1 labels hide under rail, never slide", () => {
  const base = { y: 100, width: 120, height: 12, priority: 4 };
  it("system label starting left of visibleLeft is excluded, not moved", () => {
    const sel = selectAnchoredLabels(
      [{ id: "pos", x: 10, ...base }, { id: "ok", x: 200, ...base }],
      { visibleLeft: 54, visibleRight: 800 },
    );
    expect(sel.excludedIds).toContain("pos");
    expect(sel.placed.map((p) => p.id)).toEqual(["ok"]);
    expect(sel.placed[0]!.moved).toBe(0);
  });
  it("alwaysShow user label keeps never-hide guarantee at the edge", () => {
    const sel = selectAnchoredLabels(
      [{ id: "user", x: 10, ...base, priority: 6, alwaysShow: true }],
      { visibleLeft: 54 },
    );
    expect(sel.placed.map((p) => p.id)).toEqual(["user"]);
  });
  it("label past visibleRight excluded", () => {
    const sel = selectAnchoredLabels(
      [{ id: "r", x: 760, ...base }], { visibleRight: 800 },
    );
    expect(sel.excludedIds).toContain("r");
  });
});
