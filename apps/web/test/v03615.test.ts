import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
const read = (r: string) => readFileSync(new URL(r, import.meta.url), "utf8");

// v0.36.15: Arabic Pulse nearest-level repair. Live audit of
// v0.36.14 (2026-12-24, phone portrait guest): English
// nearest-level reserved its full-width row, Arabic squeezed
// into a narrow far-left pill, lines overlapping, clipped off
// screen. Root cause: legacy [dir="rtl"] .pulse-strip.collapsed
// {flex-wrap:nowrap} outranks the v0.36.14 phone wrap rule on
// specificity (media queries add none), so the Arabic collapsed
// strip never wrapped. Rendered Arabic pixels are NOT proven
// here — live audit after Founder-approved push/deploy decides.
describe("v0.36.15 Arabic Pulse nearest-level full row", () => {
  it("version everywhere EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.18");
    expect(makeT("ar")("appVersion")).toContain("v0.36.18");
    expect(PWA_VERSION).toBe("v0.36.18");
    expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.18"');
    expect(read("../../../README.md")).toContain("v0.36.18 beta");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.15");
  });
  it("RTL phone strip wraps at winning specificity", () => {
    const css = read("../src/styles.css");
    const tail = css.slice(css.lastIndexOf("v0.36.15 Arabic Pulse"));
    expect(tail).toContain("@media(max-width:640px)");
    // Same-or-higher specificity than the legacy RTL nowrap rule,
    // and later in the file, so wrap wins at phone width only.
    expect(css).toContain('[dir="rtl"] .pulse-strip.collapsed{flex-wrap:nowrap}');
    expect(tail).toContain('[dir="rtl"] .pulse-strip.collapsed,');
    expect(tail).toContain('[dir="rtl"] .pulse-strip.expanded{flex-wrap:wrap;');
    expect(css.lastIndexOf("v0.36.15 Arabic Pulse"))
      .toBeGreaterThan(css.indexOf('[dir="rtl"] .pulse-strip.collapsed{flex-wrap:nowrap}'));
  });
  it("RTL nearest-level reserves full row, whole label + distance", () => {
    const css = read("../src/styles.css");
    const tail = css.slice(css.lastIndexOf("v0.36.15 Arabic Pulse"));
    expect(tail).toContain('[dir="rtl"] .pulse-strip .pulse-distance{flex:1 1 100%;');
    expect(tail).toContain("max-width:100%;min-width:0;box-sizing:border-box;");
    expect(tail).toContain('[dir="rtl"] .pulse-strip .pulse-distance-label{');
    expect(tail).toContain("white-space:normal;overflow:visible;text-overflow:clip;");
    expect(tail).toContain('[dir="rtl"] .pulse-strip .pulse-distance bdi{flex:none;');
    // No truncation anywhere in the new RTL phone rules.
    expect(tail).not.toContain("text-overflow:ellipsis");
    expect(tail).not.toContain("flex-wrap:nowrap");
  });
  it("English v0.36.14 full-row rule and desktop rules untouched", () => {
    const css = read("../src/styles.css");
    expect(css).toContain(".pulse-strip .pulse-distance{flex:1 1 100%;max-width:100%;");
    // Desktop collapsed one-row rule still exists; the RTL repair
    // is phone-media-scoped, so desktop rendering is unchanged.
    expect(css).toContain(".pulse-strip.collapsed{min-height:44px;flex-wrap:nowrap;overflow:hidden");
    const tail = css.slice(css.lastIndexOf("v0.36.15 Arabic Pulse"));
    expect(tail).not.toContain("min-width:641px");
  });
});
