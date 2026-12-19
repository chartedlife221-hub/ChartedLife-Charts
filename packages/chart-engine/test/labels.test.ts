import { describe, expect, it } from "vitest";
import {
  clusterNearLabels, labelCapacity, layoutChartLabels,
  type ClusterableLabel, type LabelRequest,
} from "../src/index.js";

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
    expect(layoutChartLabels([], OPTS)).toEqual({ placed: [], hiddenIds: [], excludedIds: [] });
    const { placed, hiddenIds } = layoutChartLabels([req("bad", Number.NaN), req("ok", 200)], OPTS);
    expect(placed.map((p) => p.id)).toEqual(["ok"]);
    expect(hiddenIds).toEqual(["bad"]);
  });

  it("adaptive cap: without maxLabels, plot height decides how many fit", () => {
    // Phone-like plot: top 54, bottom 600, 16px gap -> capacity 35.
    expect(labelCapacity(54, 600, 16)).toBe(35);
    const requests = Array.from({ length: 23 }, (_, i) => req(`l${i}`, 60 + i * 8, 1));
    const { placed, hiddenIds } = layoutChartLabels(requests, { minGap: 16, top: 54, bottom: 600 });
    expect(placed).toHaveLength(23);
    expect(hiddenIds).toEqual([]);
  });

  it("hidden count recounts when zoom changes the plot height", () => {
    const requests = Array.from({ length: 20 }, (_, i) => req(`l${i}`, 60 + i * 20, 1));
    const zoomedOut = layoutChartLabels(requests, { minGap: 16, top: 54, bottom: 254 });
    const zoomedIn = layoutChartLabels(requests, { minGap: 16, top: 54, bottom: 654 });
    expect(zoomedOut.hiddenIds.length).toBe(20 - labelCapacity(54, 254, 16));
    expect(zoomedIn.hiddenIds).toEqual([]);
    expect(zoomedIn.placed).toHaveLength(20);
  });

  it("within a priority class, labels nearest the focus price win", () => {
    const requests = [req("far", 600, 2), req("near", 310, 2), req("mid", 450, 2), req("user", 590, 3)];
    const { placed, hiddenIds } = layoutChartLabels(requests, {
      minGap: 16, top: 54, bottom: 654, maxLabels: 2, focusY: 300,
    });
    expect(placed.map((p) => p.id).sort()).toEqual(["near", "user"]);
    expect(hiddenIds.sort()).toEqual(["far", "mid"]);
  });

  it("off-plot labels are excluded, never counted as hidden", () => {
    const requests = [req("above", -120, 2), req("on", 300, 2), req("below", 900, 2)];
    const { placed, hiddenIds, excludedIds } = layoutChartLabels(requests, {
      ...OPTS, visibleTop: 0, visibleBottom: 660,
    });
    expect(placed.map((p) => p.id)).toEqual(["on"]);
    expect(hiddenIds).toEqual([]);
    expect(excludedIds).toEqual(["above", "below"]);
  });

  it("dense input never overlaps: 40 labels in 600px keep min spacing", () => {
    const requests = Array.from({ length: 40 }, (_, i) => req(`l${i}`, 300 + (i % 5), i % 3));
    const { placed, hiddenIds } = layoutChartLabels(requests, { minGap: 16, top: 54, bottom: 654 });
    expect(placed).toHaveLength(labelCapacity(54, 654, 16)); // 38
    expect(hiddenIds).toHaveLength(2);
    const ys = placed.map((p) => p.y);
    for (let k = 1; k < ys.length; k++) expect(ys[k]! - ys[k - 1]!).toBeGreaterThanOrEqual(16);
    expect(ys[0]!).toBeGreaterThanOrEqual(54);
    expect(ys.at(-1)!).toBeLessThanOrEqual(654);
  });
});

describe("clusterNearLabels", () => {
  const cl = (id: string, y: number, key?: string, count?: number, value?: number): ClusterableLabel =>
    ({ id, y, ...(key ? { clusterKey: key } : {}), ...(count ? { clusterCount: count } : {}),
       ...(value === undefined ? {} : { value }) });

  it("merges same-key labels within pixel tolerance, summing counts and range", () => {
    const out = clusterNearLabels(
      [cl("r1", 200, "R", 3, 45878), cl("r2", 218, "R", 2, 45950), cl("s1", 400, "S", 4, 45211)],
      28, 300,
    );
    expect(out).toHaveLength(2);
    const r = out.find((l) => l.clusterKey === "R")!;
    expect(r.clusterCount).toBe(5);
    expect(r.mergedLabels).toBe(2);
    expect(r.clusterValueMin).toBe(45878);
    expect(r.clusterValueMax).toBe(45950);
    expect(r.id).toBe("r2"); // representative nearest focus price
  });

  it("does not merge different keys or labels beyond tolerance", () => {
    const out = clusterNearLabels(
      [cl("r1", 200, "R", 1, 100), cl("s1", 210, "S", 1, 99), cl("r2", 260, "R", 1, 102), cl("x", 205)],
      28,
    );
    expect(out).toHaveLength(4);
    expect(out.every((l) => l.mergedLabels === 1)).toBe(true);
  });

  it("BTC-like dense set at phone plot height hides at most 3", () => {
    // 23 candidates like the live +11 case: 8 S/R levels (some near),
    // 9 repeated OB/FVG/EQL marks, 2 user h-lines, 4 off-plot levels.
    const labels: ClusterableLabel[] = [
      cl("r1", 120, "R", 3, 45878), cl("r2", 138, "R", 1, 45940),
      cl("r3", 90, "R", 2, 46167), cl("s1", 330, "S", 4, 45211),
      cl("s2", 352, "S", 2, 45080), cl("s3", 430, "S", 2, 44629),
      cl("s4", 470, "S", 1, 44400), cl("r4", 60, "R", 1, 46300),
      ...Array.from({ length: 9 }, (_, i) => cl(`m${i}`, 100 + i * 45)),
      { id: "u1", y: 110, priority: 3 }, { id: "u2", y: 410, priority: 3 },
      cl("off1", -80, "R", 1, 47000), cl("off2", -40, "S", 1, 46800),
      cl("off3", 700, "S", 1, 43000), cl("off4", 760, "S", 1, 42500),
    ];
    const clustered = clusterNearLabels(labels, 28, 300);
    const { placed, hiddenIds, excludedIds } = layoutChartLabels(clustered, {
      minGap: 16, top: 54, bottom: 600, focusY: 300, visibleTop: 0, visibleBottom: 620,
    });
    expect(excludedIds).toHaveLength(4);
    expect(hiddenIds.length).toBeLessThanOrEqual(3);
    expect(placed.length).toBe(clustered.length - 4 - hiddenIds.length);
    const ys = placed.map((p) => p.y);
    for (let k = 1; k < ys.length; k++) expect(ys[k]! - ys[k - 1]!).toBeGreaterThanOrEqual(16);
  });
});

describe("label stability (v0.20.2)", () => {
  it("pan translation preserves relative order and offsets exactly", () => {
    const reqs = [req("a", 200), req("b", 208), req("c", 300), req("d", 306), req("e", 420)];
    const base = layoutChartLabels(reqs, { minGap: 19, top: 96, bottom: 700 });
    const panned = layoutChartLabels(
      reqs.map((r) => ({ ...r, y: r.y + 57 })),
      { minGap: 19, top: 96, bottom: 700 },
    );
    expect(panned.placed.map((l) => l.id)).toEqual(base.placed.map((l) => l.id));
    for (let i = 0; i < base.placed.length; i++)
      expect(panned.placed[i]!.y - base.placed[i]!.y).toBe(57);
    expect(panned.hiddenIds).toEqual(base.hiddenIds);
  });
  it("identical stacked labels keep input order deterministically", () => {
    const reqs = [req("x1", 300), req("x2", 300), req("x3", 300)];
    const a = layoutChartLabels(reqs, { minGap: 19, top: 96, bottom: 700 });
    const b = layoutChartLabels(reqs, { minGap: 19, top: 96, bottom: 700 });
    expect(a.placed.map((l) => l.id)).toEqual(["x1", "x2", "x3"]);
    expect(a.placed.map((l) => l.y)).toEqual(b.placed.map((l) => l.y));
  });
});
