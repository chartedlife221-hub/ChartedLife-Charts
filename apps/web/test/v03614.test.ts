import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
const read = (r: string) => readFileSync(new URL(r, import.meta.url), "utf8");

// v0.36.14: phone whole-label repairs from the 2026-12-24 live
// guest audit of v0.36.13 (EN+AR portrait): Pulse percent/mood/
// nearest-level ellipsized, Heatmap/Tint clipped at the Add
// footer edge, Arabic GOLD subtitle truncated. All new CSS is
// phone-width only; desktop rules are untouched. Rendered pixels
// are NOT proven here — live audit after deploy decides.
describe("v0.36.14 phone whole labels", () => {
  it("version everywhere EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(PWA_VERSION).toBe("v0.36.17");
    expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.17"');
    expect(read("../../../README.md")).toContain("v0.36.17 beta");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.17");
  });
  it("Pulse percent/mood are explicitly classed in App", () => {
    const app = read("../src/App.tsx");
    expect(app).toContain('"pulse-change chg-up"');
    expect(app).toContain('"pulse-mood-text chg-up"');
    expect(app).toContain('"pulse-mood pulse-mood-text"');
  });
  it("phone Pulse wraps; percent/mood whole; nearest own row", () => {
    const css = read("../src/styles.css");
    const tail = css.slice(css.lastIndexOf("v0.36.14 phone whole-label"));
    expect(tail).toContain("@media(max-width:640px)");
    expect(tail).toContain(".pulse-strip.collapsed,.pulse-strip.expanded{flex-wrap:wrap");
    expect(tail).toContain("flex:0 0 auto;min-width:fit-content");
    expect(tail).toContain(".pulse-strip .pulse-distance{flex:1 1 100%");
    expect(tail).toContain(".pulse-strip .pulse-distance-label{white-space:normal");
    // No ellipsis anywhere in the new phone rules.
    expect(tail).not.toContain("text-overflow:ellipsis");
    // Desktop collapsed one-row rule still exists above the tail.
    expect(css).toContain(".pulse-strip.collapsed{min-height:44px;flex-wrap:nowrap;overflow:hidden");
  });
  it("watchlist scroll region reserves end space above footer", () => {
    const css = read("../src/styles.css");
    const tail = css.slice(css.lastIndexOf("v0.36.14 phone whole-label"));
    expect(tail).toContain(".watch-scroll{scroll-padding-bottom:32px");
    expect(tail).toContain(".watch-scroll::after{content:\"\";display:block");
    expect(tail).toContain(".watch-scroll .best-row .option{min-height:44px}");
    // Footer remains static in-flow (v0.36.13 zones), never sticky.
    expect(css).toContain(".watchlist-panel .watchlist-footer{position:static;flex:none");
    expect(tail).not.toContain("position:sticky");
    expect(tail).not.toContain("position:fixed");
  });
  it("GOLD proxy note wraps full-width in watch rows", () => {
    const css = read("../src/styles.css");
    const tail = css.slice(css.lastIndexOf("v0.36.14 phone whole-label"));
    expect(tail).toContain(".watch-row .search-main>.proxy-note{grid-column:1/-1");
    expect(tail).toContain("white-space:normal;overflow:visible;text-overflow:clip");
    // The honest not-spot copy itself is unchanged EN+AR.
    expect(makeT("en")("noteGoldPerp")).toContain("not spot XAUUSD");
    expect(makeT("ar")("noteGoldPerp")).toContain("ليس XAUUSD الفوري");
  });
});
