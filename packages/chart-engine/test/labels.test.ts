import { describe, expect, it } from "vitest";
import {
  anchoredLabelBox, priceToY, selectAnchoredLabels,
  type AnchoredLabelRequest,
} from "../src/index.js";

const req = (
  id: string, x: number, y: number,
  extra: Partial<AnchoredLabelRequest> = {},
): AnchoredLabelRequest => ({ id, x, y, width: 80, height: 11.5, ...extra });

describe("selectAnchoredLabels (v0.20.3 literal anchoring)", () => {
  it("shown labels are painted exactly at their anchor, moved always 0", () => {
    const { placed, hiddenIds } = selectAnchoredLabels([
      req("a", 300, 100), req("b", 300, 300), req("c", 120, 520),
    ]);
    expect(hiddenIds).toEqual([]);
    expect(placed.map((p) => [p.id, p.x, p.y])).toEqual([
      ["a", 300, 100], ["b", 300, 300], ["c", 120, 520],
    ]);
    expect(placed.every((p) => p.moved === 0 && p.x === p.trueX && p.y === p.trueY)).toBe(true);
  });

  it("anchor y is priceToY(price) plus a constant offset, nothing else", () => {
    const scale = { min: 44000, max: 48000, top: 0, height: 600 };
    const prices = [47581.9, 47148.95, 46877.95, 46677.81, 46410.12];
    const OFFSET = -4; // CLATS hline label baseline above its line
    const requests = prices.map((price, i) =>
      req(`clats${i}`, 300, priceToY(scale, price) + OFFSET, { priority: 2 }));
    const { placed } = selectAnchoredLabels(requests);
    for (const p of placed) {
      const price = prices[Number(p.id.slice(5))]!;
      expect(p.y - priceToY(scale, price)).toBe(OFFSET);
    }
  });

  it("overlap hides lower priority, never shifts the survivor or the hidden", () => {
    const { placed, hiddenIds } = selectAnchoredLabels([
      req("clats", 300, 300, { priority: 2 }),
      req("user", 300, 304, { priority: 4 }),
      req("fib", 300, 308, { priority: 2 }),
    ]);
    expect(placed.map((p) => p.id)).toEqual(["user"]);
    expect(placed[0]!.y).toBe(304); // exact anchor, not nudged to a gap
    expect(hiddenIds).toEqual(["clats", "fib"]);
  });

  it("same-y labels at different x both show (box overlap, not y-only)", () => {
    const { placed, hiddenIds } = selectAnchoredLabels([
      req("rect1", 80, 300, { priority: 1 }),
      req("rect2", 320, 300, { priority: 1 }),
    ]);
    expect(placed.map((p) => p.id)).toEqual(["rect1", "rect2"]);
    expect(hiddenIds).toEqual([]);
  });

  it("equal priority overlap keeps input order deterministically", () => {
    const requests = [req("x1", 300, 300), req("x2", 300, 300), req("x3", 300, 300)];
    const a = selectAnchoredLabels(requests);
    const b = selectAnchoredLabels(requests);
    expect(a.placed.map((p) => p.id)).toEqual(["x1"]);
    expect(a.hiddenIds).toEqual(["x2", "x3"]);
    expect(a).toEqual(b);
  });

  it("pan translation invariance: same shown set, anchors shift by exactly the pan delta", () => {
    const base = [
      req("r7", 300, 120, { priority: 2 }),
      req("s6", 300, 210, { priority: 2 }),
      req("s5", 300, 218, { priority: 2 }), // overlaps s6 -> hidden
      req("user", 392, 260, { priority: 4, align: "right" }),
      req("ob", 90, 400, { priority: 1 }),
      req("fvg", 90, 406, { priority: 1 }), // overlaps ob -> hidden
    ];
    const before = selectAnchoredLabels(base);
    // Pan down/back: every price coordinate translates by (+37, -58),
    // exactly as candles/lines do.
    const panned = selectAnchoredLabels(base.map((r) => ({ ...r, x: r.x + 37, y: r.y - 58 })));
    expect(panned.placed.map((p) => p.id)).toEqual(before.placed.map((p) => p.id));
    expect(panned.hiddenIds).toEqual(before.hiddenIds);
    for (let i = 0; i < before.placed.length; i++) {
      expect(panned.placed[i]!.x - before.placed[i]!.x).toBe(37);
      expect(panned.placed[i]!.y - before.placed[i]!.y).toBe(-58);
      expect(panned.placed[i]!.moved).toBe(0);
    }
  });

  it("zoom: labels follow priceToY exactly; newly-overlapping ones hide, none shift", () => {
    const prices = [47148.95, 47000, 46877.95];
    const mk = (height: number) => prices.map((price, i) =>
      req(`l${i}`, 300, priceToY({ min: 46000, max: 48000, top: 0, height }, price) - 4, { priority: 2 }));
    const zoomedIn = selectAnchoredLabels(mk(1200));
    expect(zoomedIn.placed).toHaveLength(3);
    const zoomedOut = selectAnchoredLabels(mk(200));
    for (const p of zoomedOut.placed) {
      const price = prices[Number(p.id.slice(1))]!;
      expect(p.y).toBe(priceToY({ min: 46000, max: 48000, top: 0, height: 200 }, price) - 4);
    }
    expect(zoomedOut.placed.length + zoomedOut.hiddenIds.length).toBe(3);
  });

  it("obstacle hides, never displaces; off-plot excluded not hidden", () => {
    const { placed, hiddenIds, excludedIds } = selectAnchoredLabels(
      [req("under-chip", 80, 590), req("clear", 300, 300), req("off", 300, 900), req("bad", Number.NaN, 100)],
      {
        visibleTop: 0, visibleBottom: 600,
        obstacles: [{ left: 54, top: 576, right: 240, bottom: 600 }],
      },
    );
    expect(placed.map((p) => p.id)).toEqual(["clear"]);
    expect(hiddenIds).toEqual(["under-chip", "bad"]);
    expect(excludedIds).toEqual(["off"]);
  });

  it("anchoredLabelBox honours alignment at the exact anchor", () => {
    expect(anchoredLabelBox(req("r", 392, 186, { align: "right" })))
      .toEqual({ left: 308, top: 172.5, right: 396, bottom: 190 });
    expect(anchoredLabelBox(req("c", 200, 116, { align: "center" })).left).toBe(156);
    expect(anchoredLabelBox(req("l", 66, 186)).left).toBe(62);
  });

  it("alwaysShow user label is never hidden by price tag, chip obstacle, or other labels (v0.20.4)", () => {
    // Live v0.20.3 audit: hline label invisible Left/Centre/Right
    // after Save until dragged; only the price tag showed. Simulate
    // each position with the own price tag, a CLATS label and the
    // hidden-count chip obstacle all overlapping the user label.
    const chip = { left: 54, top: 576, right: 260, bottom: 600 };
    for (const pos of [
      { x: 66, align: "left" as const },
      { x: 223, align: "center" as const },
      { x: 392, align: "right" as const },
    ]) {
      const { placed, hiddenIds } = selectAnchoredLabels([
        req("price", pos.x, 586, { priority: 3, align: pos.align }),
        req("clats", pos.x, 588, { priority: 2, align: pos.align }),
        req("text", pos.x, 590, { priority: 6, align: pos.align }),
        req("user", pos.x, 586, { priority: 6, align: pos.align, alwaysShow: true }),
      ], { visibleTop: 0, visibleBottom: 600, obstacles: [chip] });
      expect(placed.map((p) => p.id)).toContain("user");
      expect(hiddenIds).not.toContain("user");
      const user = placed.find((p) => p.id === "user")!;
      expect([user.x, user.y, user.moved]).toEqual([pos.x, 586, 0]);
    }
  });

  it("alwaysShow hides lower labels overlapping it; two alwaysShow both show", () => {
    const { placed, hiddenIds } = selectAnchoredLabels([
      req("price", 300, 300, { priority: 3 }),
      req("user1", 300, 300, { priority: 6, alwaysShow: true }),
      req("user2", 310, 302, { priority: 6, alwaysShow: true }),
      req("clats", 300, 304, { priority: 2 }),
    ]);
    expect(placed.map((p) => p.id)).toEqual(["user1", "user2"]);
    expect(hiddenIds).toEqual(["price", "clats"]);
  });

  it("dense CLATS set: every shown label at anchor, rest counted hidden", () => {
    const requests = Array.from({ length: 30 }, (_, i) =>
      req(`m${i}`, 300, 100 + i * 6, { priority: i % 3 }));
    const { placed, hiddenIds } = selectAnchoredLabels(requests);
    expect(placed.length + hiddenIds.length).toBe(30);
    for (const p of placed) {
      const src = requests.find((r) => r.id === p.id)!;
      expect([p.x, p.y]).toEqual([src.x, src.y]);
    }
    // No two shown boxes overlap.
    for (let i = 0; i < placed.length; i++)
      for (let j = i + 1; j < placed.length; j++) {
        const a = placed[i]!.box, b = placed[j]!.box;
        expect(a.left >= b.right || b.left >= a.right || a.top >= b.bottom || b.top >= a.bottom).toBe(true);
      }
  });
});
