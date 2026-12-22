import { readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";

const pub = (p: string) => new URL(`../public/${p}`, import.meta.url);
const favicon = readFileSync(pub("favicon.svg"), "utf8");
const sw = readFileSync(pub("sw.js"), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.30.7 approved v7 logo, superseded by v0.30.11 two-tier", () => {
  it("version v0.30.11 EN/AR + docs + SW cache bump", () => {
    expect(makeT("en")("appVersion")).toContain("v0.30.11");
    expect(makeT("ar")("appVersion")).toContain("v0.30.11");
    expect(readme).toContain("v0.30.11 beta");
    expect(changelog).toContain("## v0.30.7");
    expect(PWA_VERSION).toBe("v0.30.11");
    expect(sw).toContain('const VERSION = "v0.30.11"');
    // Precache keeps the real root icon paths so new icons refresh.
    for (const f of ["favicon.svg", "icon-192.png", "icon-512.png", "maskable-512.png", "apple-touch-icon.png"]) {
      expect(sw).toContain(`"./${f}"`);
    }
    expect(sw).not.toContain("./icons/");
  });

  it("favicon is the tier-2 silhouette: flat gold C, red pulse, no gradient", () => {
    expect(favicon).not.toContain("Gradient");
    expect(favicon).toContain('fill="#e0b558"'); // flat gold C
    expect(favicon).toContain("#ef4444"); // red pulse/candle
    expect(favicon).toContain("#22c55e"); // green candle block
    expect(favicon).toContain('fill="#0d1d33"'); // navy ground
    expect(index).toContain('<link rel="icon" type="image/svg+xml" href="./favicon.svg" />');
  });

  it("header logo mark beside CHARTEDLIFE, never mirrored in RTL", () => {
    expect(app).toContain(
      '<span className="brand-lockup" dir="ltr"><img className="brand-logo" src="./icon-512.png"',
    );
    expect(app).toContain('<span className="brand-mark" aria-hidden="true">ChartedLife</span>');
    expect(css).toContain("header .symbol-btn .brand-lockup{display:inline-flex");
    expect(css).toContain(".brand-logo{width:18px;height:18px;border-radius:5px");
    expect(css).toContain("@media(min-width:900px){.brand-logo{width:22px;height:22px");
    expect(css).toContain('[dir="rtl"] .brand-logo{transform:none}');
    // Existing brand-text hide breakpoints are untouched (text yields,
    // mark stays): <=640px, <=900px and 900-1279px rules all present.
    expect(css.match(/header \.brand-mark\{display:none\}/g)?.length).toBeGreaterThanOrEqual(3);
    expect(css).toContain("span:not(.brand-mark){display:none}");
  });

  it("og/twitter share image is the 512px icon on Cloudflare Pages", () => {
    const img = "https://chartedlife-charts.pages.dev/icon-512.png";
    expect(index).toContain(`<meta property="og:image" content="${img}" />`);
    expect(index).toContain(`<meta name="twitter:image" content="${img}" />`);
    expect(index).toContain('<meta name="twitter:card" content="summary_large_image" />');
  });

  it("replaced PNG icons are real PNGs at root public paths", () => {
    for (const f of ["icon-192.png", "icon-512.png", "maskable-512.png", "apple-touch-icon.png"]) {
      const bytes = readFileSync(pub(f));
      expect([...bytes.subarray(0, 4)], f).toEqual([0x89, 0x50, 0x4e, 0x47]);
      expect(statSync(pub(f)).size, f).toBeGreaterThan(1000);
    }
  });
});
