import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const app = read("../src/App.tsx");
const css = read("../src/styles.css");
const sw = read("../public/sw.js");

describe("v0.36.14 watchlist row + RTL panel repairs", () => {
  it("version bumped everywhere current", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(PWA_VERSION).toBe("v0.36.17");
    expect(sw).toContain('const VERSION = "v0.36.17"');
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.17");
    expect(read("../../../README.md")).toContain("v0.36.17 beta");
  });
  it("move control is icon-only overflow on phone, labelled for AT", () => {
    expect(app).toContain('className="watch-move-wrap"');
    expect(app).toContain('className="watch-move-icon" aria-hidden="true"');
    expect(app).toContain('aria-label={t("moveToList")}');
    expect(app).toContain('title={t("moveToList")}');
    // phone: select text hidden, 38px icon target, spark yields
    expect(css).toContain(".watch-row .watch-move-wrap{position:relative");
    expect(css).toContain(".watch-row .sparkline{display:none}");
  });
  it("symbol has priority min-width, price/change nowrap readable", () => {
    expect(css).toContain("grid-template-columns:minmax(84px,1fr) auto");
    expect(css).toContain(".watch-row .watch-last,.watch-row .watch-chg{white-space:nowrap");
    // desktop dock keeps a symbol floor too
    expect(css).toContain("grid-template-columns:minmax(72px,1fr) auto");
  });
  it("portrait panels fixed inside both viewport edges EN+RTL", () => {
    expect(css).toContain(".control-bar .panel{position:fixed;left:8px;right:8px");
    expect(css).toContain('[dir="rtl"] .control-bar .panel{left:8px;right:8px}');
    expect(css).toContain("width:auto;max-width:none;box-sizing:border-box");
  });
});
