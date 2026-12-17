import { describe, expect, it } from "vitest";
import { layoutChartLabels, type LabelRequest } from "../src/index.js";

const OPTS = { minGap: 16, top: 54, bottom: 654, maxLabels: 12 };
const req = (id: string, y: number, priority?: number): LabelRequest =>
  priority === undefined ? { id, y } : { id, y, priority };

describe("layoutChartLabels", () => {
  it("spreads identical prices to minGap spacing, keeping input order", () => {
    const { placed, hiddenIds } = layoutChartLabels(
      [req("a", 300), req("b", 300), req("c", 300)],
      OPTS,
    );
    expect(hiddenIds).toEqual([]);
    expect(placed.map((p) => p.id)).toEqual(["a", "b", "c"]);
    expect(placed.map((p) => p.y)).toEqual([300, 316, 332]);
    expect(placed[0]!.moved).toBe(0);
    expect(placed[2]!.moved).toBe(32);
  });

  it("spreads near prices within one label height", () => {
    const { placed } = layoutChartLabels([req("a", 300), req("b", 305), req("c", 311)], OPTS);
    const ys = placed.map((p) => p.y);
    for (let k = 1; k < ys.length; k++) expect(ys[k]! - ys[k - 1]!).toBeGreaterThanOrEqual(16);
  });

  it("leaves far-apart labels exactly where they were", () => {
    const { placed } = layoutChartLabels([req("a", 100), req("b", 300), req("c", 600)], OPTS);
    expect(placed.map((p) => p.y)).toEqual([100, 300, 600]);
    expect(placed.every((p) => p.moved === 0)).toBe(true);
  });

  it("pulls a crowded block at the bottom back inside the plot", () => {
    const { placed } = layoutChartLabels(
      [req("a", 640), req("b", 645), req("c", 650), req("d", 654)],
      OPTS,
    );
    expect(placed.at(-1)!.y).toBe(654);
    const ys = placed.map((p) => p.y);
    for (let k = 1; k < ys.length; k++) expect(ys[k]! - ys[k - 1]!).toBeGreaterThanOrEqual(16);
    expect(ys[0]!).toBeGreaterThanOrEqual(OPTS.top);
  });

  it("clamps labels above the top bound instead of drawing under header pills", () => {
    const { placed } = layoutChartLabels([req("a", 10), req("b", 20)], OPTS);
    expect(placed[0]!.y).toBe(54);
    expect(placed[1]!.y).toBe(70);
    expect(placed[0]!.moved).toBe(44);
  });

  it("caps drawn labels, hiding lowest priority first and reporting them", () => {
    const requests = [
      req("low1", 100, 1),
      req("high", 200, 3),
      req("low2", 300, 1),
      req("mid", 400, 2),
    ];
    const { placed, hiddenIds } = layoutChartLabels(requests, { ...OPTS, maxLabels: 2 });
    expect(placed.map((p) => p.id)).toEqual(["high", "mid"]);
    expect(hiddenIds).toEqual(["low1", "low2"]);
  });

  it("hides labels that cannot physically fit the plot height", () => {
    // 100px tall plot, 16px gap -> at most 7 labels fit.
    const requests = Array.from({ length: 10 }, (_, i) => req(`l${i}`, 100 + i, i));
    const { placed, hiddenIds } = layoutChartLabels(requests, {
      minGap: 16, top: 54, bottom: 154, maxLabels: 12,
    });
    expect(placed).toHaveLength(7);
    expect(hiddenIds).toEqual(["l0", "l1", "l2"]); // lowest priority dropped
    const ys = placed.map((p) => p.y);
    for (let k = 1; k < ys.length; k++) expect(ys[k]! - ys[k - 1]!).toBeGreaterThanOrEqual(16);
  });

  it("is order-stable: equal priority and y keep input order, output sorted by y", () => {
    const { placed } = layoutChartLabels(
      [req("z", 500), req("a", 100), req("m", 500), req("b", 100)],
      OPTS,
    );
    expect(placed.map((p) => p.id)).toEqual(["a", "b", "z", "m"]);
  });

  it("handles empty input and non-finite y without throwing", () => {
    expect(layoutChartLabels([], OPTS)).toEqual({ placed: [], hiddenIds: [] });
    const { placed, hiddenIds } = layoutChartLabels([req("bad", Number.NaN), req("ok", 200)], OPTS);
    expect(placed.map((p) => p.id)).toEqual(["ok"]);
    expect(hiddenIds).toEqual(["bad"]);
  });
});
