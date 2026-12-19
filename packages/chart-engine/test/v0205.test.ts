import { describe, expect, it } from "vitest";
import {
  hlineExtentOf, hlineLabelAnchor, hlineSpanPx, labelAnchor, validateDrawings,
} from "../src/index.js";

describe("v0.20.5 hline extent", () => {
  const A = { x: 200, y: 100 }, B = { x: 320, y: 100 };
  it("spans: both full, left to anchor, right from anchor, segment between", () => {
    expect(hlineSpanPx("both", A, B, 400)).toEqual({ x1: 0, x2: 400 });
    expect(hlineSpanPx("left", A, B, 400)).toEqual({ x1: 0, x2: 200 });
    expect(hlineSpanPx("right", A, B, 400)).toEqual({ x1: 200, x2: 400 });
    expect(hlineSpanPx("segment", A, B, 400)).toEqual({ x1: 200, x2: 320 });
    expect(hlineSpanPx("segment", B, A, 400)).toEqual({ x1: 200, x2: 320 });
  });
  it("legacy absent extent defaults both", () => {
    expect(hlineExtentOf({})).toBe("both");
  });
  it("label L/C/R relative to segment span, attached above line", () => {
    const span = hlineSpanPx("segment", A, B, 400);
    expect(hlineLabelAnchor("left", span, 100, 400)).toEqual({ x: 206, y: 86, align: "left" });
    expect(hlineLabelAnchor("center", span, 100, 400)).toEqual({ x: 260, y: 86, align: "center" });
    expect(hlineLabelAnchor("right", span, 100, 400)).toEqual({ x: 314, y: 86, align: "right" });
    expect(labelAnchor("hline", "right", A, B, 400, span, "segment").x).toBe(314);
  });
  it("full/left/right label anchored to anchor time x (v0.20.6)", () => {
    const span = { x1: 0, x2: 400 };
    expect(hlineLabelAnchor("left", span, 100, 400, 200, "both")).toEqual({ x: 194, y: 86, align: "right" });
    expect(hlineLabelAnchor("center", span, 100, 400, 200, "both")).toEqual({ x: 200, y: 86, align: "center" });
    expect(hlineLabelAnchor("right", span, 100, 400, 200, "both")).toEqual({ x: 206, y: 86, align: "left" });
    expect(hlineLabelAnchor("center", { x1: 0, x2: 200 }, 100, 400, 200, "left").x).toBe(200);
    expect(hlineLabelAnchor("center", { x1: 200, x2: 400 }, 100, 400, 200, "right").x).toBe(200);
  });
  it("validator keeps extent, normalizes segment price/order, drops invalid", () => {
    const base = { id: "h1", kind: "hline", a: { time: 2000, price: 50 }, b: { time: 1000, price: 99 }, color: "#f0b90b" };
    const [seg] = validateDrawings([{ ...base, hlineExtent: "segment" }]);
    expect(seg!.hlineExtent).toBe("segment");
    expect(seg!.a).toEqual({ time: 1000, price: 50 });
    expect(seg!.b).toEqual({ time: 2000, price: 50 });
    const [bad] = validateDrawings([{ ...base, hlineExtent: "diagonal" }]);
    expect(bad!.hlineExtent).toBeUndefined();
    const [legacy] = validateDrawings([base]);
    expect(legacy!.hlineExtent).toBeUndefined();
  });
});
