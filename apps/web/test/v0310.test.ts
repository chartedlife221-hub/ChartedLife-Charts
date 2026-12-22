import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { makeT } from "../src/i18n";

const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");

describe("v0.30.11 phone header logo", () => {
  it("version guards EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.30.11");
    expect(makeT("ar")("appVersion")).toContain("v0.30.11");
  });
  it("lockup selector outranks the <=480px span hide", () => {
    const hide = css.indexOf("header .symbol-btn span:not(.brand-mark){display:none}");
    const fix = css.indexOf("header .symbol-btn span.brand-lockup{display:inline-flex");
    expect(hide).toBeGreaterThan(-1);
    expect(fix).toBeGreaterThan(hide);
  });
  it("phone rule keeps 18px mark, hides only brand text", () => {
    expect(css).toContain("@media(max-width:900px){\n  header .symbol-btn span.brand-lockup{display:inline-flex}");
    expect(css).toContain("header .symbol-btn span.brand-lockup .brand-mark{display:none}");
    expect(css).toContain("header .symbol-btn span.brand-lockup .brand-logo{width:18px;height:18px}");
  });
  it("mark never mirrors in RTL", () => {
    expect(css).toContain('[dir="rtl"] header .symbol-btn span.brand-lockup .brand-logo{transform:none}');
    expect(app).toContain('<span className="brand-lockup" dir="ltr"><img className="brand-logo" src="./icon-512.png"');
  });
});
