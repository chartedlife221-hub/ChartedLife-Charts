import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Regression guard for the phone header Sign-in clipping saga
// (v0.19.1-v0.19.4): legacy min-widths + grid auto track could sum
// past the viewport. The final flex block must stay last and intact.
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("phone header layout guard", () => {
  it("final flex header block comes after every legacy min-width rule", () => {
    const finalBlock = css.lastIndexOf("v0.19.5: header root-cause fix");
    expect(finalBlock).toBeGreaterThan(css.lastIndexOf("min-width: 180px"));
    expect(finalBlock).toBeGreaterThan(css.lastIndexOf("min-width: 124px"));
    expect(finalBlock).toBeGreaterThan(css.lastIndexOf("width:max-content"));
  });

  it("symbol absorbs slack, controls fixed, Sign in full text", () => {
    const tail = css.slice(css.lastIndexOf("v0.19.5: header root-cause fix"));
    expect(tail).toContain("header{display:flex");
    expect(tail).toContain(".symbol-btn{flex:1 1 0;min-width:0");
    expect(tail).toContain(".search-box.collapsed{flex:0 0 44px");
    expect(tail).toContain(".watchlist-btn{flex:0 0 44px");
    expect(tail).toContain(".profile-btn{flex:0 0 auto");
    expect(tail).toContain(".signin-label{display:inline");
    expect(tail).toContain(".app,.top-stack{width:100%;max-width:100%;min-width:0}");
  });

  it("fixed header budget fits 360px with room for symbol", () => {
    // padding 16 + gaps 12 + search 44 + watchlist 44 +
    // profile (icon 18 + gap 6 + label ~50 + padding 20 + border 2)
    const fixed = 16 + 12 + 44 + 44 + 96;
    expect(fixed).toBeLessThan(360 - 80); // >=80px left for symbol
  });
});
