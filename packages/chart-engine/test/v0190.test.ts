import { describe, expect, it } from "vitest";
import {
  clampTextSize, drawingStyle, filterSpacedLabels, isTapGesture, labelAnchor, textFontString,
  validateDrawings, validateDrawingStyle, type Drawing,
} from "../src/index.js";

describe("v0.19 isTapGesture (CLATS popup only on true tap)", () => {
  it("small movement is a tap; drag/pan is not", () => {
    expect(isTapGesture(0, 0)).toBe(true);
    expect(isTapGesture(3, 4)).toBe(true); // 5px
    expect(isTapGesture(6, 0)).toBe(false);
    expect(isTapGesture(40, 10)).toBe(false);
    expect(isTapGesture(-30, 0)).toBe(false);
  });
  it("long press is not a tap; invalid input is not a tap", () => {
    expect(isTapGesture(1, 1, 120)).toBe(true);
    expect(isTapGesture(1, 1, 900)).toBe(false);
    expect(isTapGesture(Number.NaN, 0)).toBe(false);
    expect(isTapGesture(0, 0, -5)).toBe(false);
  });
});

describe("v0.19 text style model", () => {
  it("clamps size 11..36 and builds font strings per family/bold", () => {
    expect(clampTextSize(4)).toBe(11);
    expect(clampTextSize(99)).toBe(36);
    expect(clampTextSize(20.6)).toBe(21);
    expect(textFontString(20, "sans", false)).toContain("20px");
    expect(textFontString(20, "serif", true)).toMatch(/^700 20px Georgia/);
    expect(textFontString(undefined, "mono", false)).toContain("14px");
    expect(textFontString(undefined, "mono", false)).toContain("monospace");
    expect(textFontString(13, undefined, undefined)).toContain("system-ui");
  });
  it("validator keeps valid text fields, clamps size, drops junk, legacy untouched", () => {
    const base = {
      id: "a", kind: "hline", a: { time: 1, price: 10 }, b: { time: 1, price: 10 },
      color: "#f0b90b", text: "4H support",
    };
    const [d] = validateDrawings([{ ...base, textSize: 99, textFont: "serif", textBold: true, labelPos: "left" }]);
    expect(d).toMatchObject({ text: "4H support", textSize: 36, textFont: "serif", textBold: true, labelPos: "left" });
    const [junk] = validateDrawings([{ ...base, textSize: "big", textFont: "comic", textBold: "yes", labelPos: "middle" }]);
    expect(junk!.textSize).toBeUndefined();
    expect(junk!.textFont).toBeUndefined();
    expect(junk!.textBold).toBeUndefined();
    expect(junk!.labelPos).toBeUndefined();
    const [legacy] = validateDrawings([base]);
    expect(legacy!.textSize).toBeUndefined();
    expect(legacy!.labelPos).toBeUndefined();
  });
  it("style validator mirrors text fields with fallback", () => {
    const st = validateDrawingStyle({ textSize: 8, textFont: "mono", labelPos: "right" });
    expect(st.textSize).toBe(11);
    expect(st.textFont).toBe("mono");
    expect(st.labelPos).toBe("right");
    const fb = validateDrawingStyle({}, { color: "#ffffff", width: 1, lineStyle: "solid", textSize: 22, textBold: true });
    expect(fb.textSize).toBe(22);
    expect(fb.textBold).toBe(true);
  });
  it("drawingStyle resolves text fields for rendering", () => {
    const d: Drawing = {
      id: "x", kind: "text", a: { time: 0, price: 1 }, b: { time: 0, price: 1 },
      color: "#ffffff", text: "hi", textSize: 30, textFont: "serif", textBold: true, labelPos: "right",
    };
    expect(drawingStyle(d)).toMatchObject({ textSize: 30, textFont: "serif", textBold: true, labelPos: "right" });
  });
});

describe("v0.19 labelAnchor per kind/position", () => {
  const A = { x: 100, y: 200 };
  const B = { x: 300, y: 100 };
  const W = 400;
  it("hline left/center/right above line, clear of rail and axis", () => {
    // Visible plot = rail(54)..axis(400): left clear of rail+handle,
    // centre = true midpoint 227, right 8px clear of axis; baseline
    // 14px above line so handle (r=8) never covers text.
    expect(labelAnchor("hline", "left", A, B, W)).toEqual({ x: 66, y: 186, align: "left" });
    expect(labelAnchor("hline", "center", A, B, W)).toEqual({ x: 227, y: 186, align: "center" });
    expect(labelAnchor("hline", "right", A, B, W)).toEqual({ x: 392, y: 186, align: "right" });
    // Phone plot widths: exact anchors scale with plotW.
    expect(labelAnchor("hline", "center", A, B, 464).x).toBe(259);
    expect(labelAnchor("hline", "right", A, B, 464).x).toBe(456);
    expect(labelAnchor("hline", "left", A, B, 296).x).toBe(66);
    expect(labelAnchor("hline", undefined, A, B, W).align).toBe("right"); // v0.20.2 default with tool
  });
  it("vline top with side by position", () => {
    expect(labelAnchor("vline", "left", A, B, W)).toMatchObject({ y: 16, align: "right" });
    expect(labelAnchor("vline", "right", A, B, W)).toMatchObject({ x: 106, y: 16, align: "left" });
    expect(labelAnchor("vline", "center", A, B, W)).toMatchObject({ x: 100, align: "center" });
  });
  it("trendline/arrow/channel along segment", () => {
    const mid = labelAnchor("trendline", "center", A, B, W);
    expect(mid).toEqual({ x: 200, y: 142, align: "center" });
    expect(labelAnchor("arrow", "left", A, B, W).x).toBeCloseTo(116);
    expect(labelAnchor("channel", "right", A, B, W).x).toBeCloseTo(284);
  });
  it("shapes centre-top inside; fib at start; text at anchor", () => {
    expect(labelAnchor("rectangle", "center", A, B, W)).toEqual({ x: 200, y: 116, align: "center" });
    expect(labelAnchor("ellipse", "left", A, B, W)).toMatchObject({ x: 106, align: "left" });
    expect(labelAnchor("triangle", "right", A, B, W)).toMatchObject({ x: 294, align: "right" });
    expect(labelAnchor("fib", "left", A, B, W)).toEqual({ x: 104, y: 94, align: "left" });
    expect(labelAnchor("text", "right", A, B, W)).toEqual({ x: 100, y: 200, align: "left" });
  });
  it("never clamps: anchor tracks the tool exactly (v0.20.3)", () => {
    const r = labelAnchor("hline", "right", A, B, 200);
    expect(r.x).toBe(192);
    // Trendline label at 8% of segment from x=0: 24, unclamped —
    // it moves with the segment during pan, never sticks at 58.
    expect(labelAnchor("trendline", "left", { x: 0, y: 0 }, B, W).x).toBeCloseTo(24);
    expect(labelAnchor("rectangle", "left", { x: -50, y: 0 }, B, W).x).toBe(-44);
  });
});

describe("v0.19.1 filterSpacedLabels (time axis deconfliction)", () => {
  it("long label reserves full width; overlapping candidates dropped", () => {
    const items = [
      { x: 54, w: 110 },   // date+time
      { x: 120, w: 50 },   // overlaps first (54+110+12=176)
      { x: 176, w: 50 },   // exactly clear
      { x: 200, w: 50 },   // overlaps second kept
      { x: 300, w: 110 },
      { x: 422, w: 50 },
    ];
    expect(filterSpacedLabels(items).map((i) => i.x)).toEqual([54, 176, 300, 422]);
  });
  it("pan-shifted dense candidates never overlap in output", () => {
    const items = Array.from({ length: 40 }, (_, i) => ({ x: 54 + i * 18, w: 64 }));
    const kept = filterSpacedLabels(items);
    for (let i = 1; i < kept.length; i++)
      expect(kept[i]!.x).toBeGreaterThanOrEqual(kept[i - 1]!.x + kept[i - 1]!.w + 12);
  });
  it("drops non-finite/empty, honours custom gap", () => {
    expect(filterSpacedLabels([{ x: NaN, w: 10 }, { x: 0, w: 0 }, { x: 0, w: 10 }]))
      .toEqual([{ x: 0, w: 10 }]);
    expect(filterSpacedLabels([{ x: 0, w: 10 }, { x: 14, w: 10 }], 4)).toHaveLength(2);
    expect(filterSpacedLabels([{ x: 0, w: 10 }, { x: 14, w: 10 }], 5)).toHaveLength(1);
  });
});
