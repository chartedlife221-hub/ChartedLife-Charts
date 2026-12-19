import { describe, expect, it } from "vitest";
import { labelHitBox, pointInBox } from "../src/geometry.js";
describe("label hit box", () => {
  it("right-aligned label box ends at anchor, padded", () => {
    const b = labelHitBox({ x: 300, y: 100, align: "right" }, 80, 14);
    expect(pointInBox(260, 95, b)).toBe(true);
    expect(pointInBox(320, 95, b)).toBe(false);
    expect(pointInBox(260, 130, b)).toBe(false);
  });
  it("center/left alignment and min width", () => {
    expect(pointInBox(100, 50, labelHitBox({ x: 100, y: 56, align: "center" }, 10, 14))).toBe(true);
    expect(pointInBox(95, 50, labelHitBox({ x: 100, y: 56, align: "left" }, 60, 14))).toBe(true);
  });
});
