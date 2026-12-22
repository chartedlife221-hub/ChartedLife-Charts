import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pub = (p: string) => new URL(`../public/${p}`, import.meta.url);
const favicon = readFileSync(pub("favicon.svg"), "utf8"); // tier 2 silhouette
const logo = readFileSync(pub("logo.svg"), "utf8"); // tier 1 luxury
const sw = readFileSync(pub("sw.js"), "utf8");
const manifest = JSON.parse(readFileSync(pub("manifest.webmanifest"), "utf8"));
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

function pngSize(p: string): [number, number] {
  const b = readFileSync(pub(p));
  expect([...b.subarray(0, 4)], p).toEqual([0x89, 0x50, 0x4e, 0x47]);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe("v0.30.11 two-tier logo system", () => {
  it("changelog records the two-tier system", () => {
    expect(changelog).toContain("## v0.30.8");
    expect(changelog).toContain("Tier 1 luxury");
    expect(changelog).toContain("Tier 2 silhouette");
  });

  it("tier 1 logo.svg: metallic gold gradient, bevel, glossy red ECG, faceted diamond", () => {
    for (const id of ["gold", "redPulse", "redCandle", "greenCandle", "node", "navy", "sheen"]) {
      expect(logo, id).toContain(`id="${id}"`);
    }
    for (const stop of ["#f9ecc0", "#c9a24b", "#7d5a22"]) expect(logo).toContain(stop);
    expect(logo).toContain('stroke="#ffeebd"'); // bevel rim highlight
    expect(logo).toContain("#0d1d33"); // tile navy
    expect(logo).toContain('aria-label="ChartedLife Charts logo (tier 1 luxury master)"');
  });

  it("tier 2 favicon.svg: flat silhouette, no gradient/gloss, thicker C", () => {
    expect(favicon).not.toContain("Gradient");
    expect(favicon).toContain('fill="#e0b558"');
    expect(favicon).toContain('stroke="#ef4444"');
    expect(favicon).toContain('stroke-width="86"'); // bold simplified pulse
    expect(favicon).toContain('aria-label="ChartedLife Charts favicon (tier 2 silhouette)"');
  });

  it("header uses tier 1 logo.svg; favicon links tier 2 svg + 16/32 png", () => {
    expect(app).toContain('<img className="brand-logo" src="./icon-512.png"');
    expect(index).toContain('<link rel="icon" type="image/svg+xml" href="./favicon.svg" />');
    expect(index).toContain('sizes="32x32" href="./favicon-32.png"');
    expect(index).toContain('sizes="16x16" href="./favicon-16.png"');
  });

  it("manifest/theme equal tile navy exactly; declared icon sizes are actual", () => {
    expect(manifest.theme_color).toBe("#0d1d33");
    expect(manifest.background_color).toBe("#0d1d33");
    expect(index).toContain('<meta name="theme-color" content="#0d1d33" />');
    for (const icon of manifest.icons) {
      const file = icon.src.replace("./", "");
      expect(existsSync(pub(file)), file).toBe(true);
      if (icon.type === "image/png") {
        const [w, h] = pngSize(file);
        expect(icon.sizes, file).toBe(`${w}x${h}`);
      }
    }
    expect(manifest.icons.some((i: { src: string }) => i.src === "./icon-512.png")).toBe(true);
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
  });

  it("PNG ladder at public root has exact dimensions", () => {
    const expected: Record<string, number> = {
      "icon-512.png": 512, "icon-384.png": 384, "icon-192.png": 192,
      "apple-touch-icon.png": 180, "maskable-512.png": 512,
      "favicon-32.png": 32, "favicon-16.png": 16,
    };
    for (const [file, size] of Object.entries(expected)) {
      expect(pngSize(file), file).toEqual([size, size]);
    }
  });

  it("og/twitter image is the tier 1 512 icon; SW precaches logo + favicons", () => {
    expect(index).toContain(
      '<meta property="og:image" content="https://chartedlife-charts.pages.dev/icon-512.png" />',
    );
    expect(index).toContain('<meta property="og:image:width" content="512" />');
    for (const f of ["favicon.svg", "favicon-16.png", "favicon-32.png",
                     "icon-192.png", "icon-512.png", "maskable-512.png", "apple-touch-icon.png"]) {
      expect(sw, f).toContain(`"./${f}"`);
      expect(existsSync(pub(f)), f).toBe(true);
    }
  });
});
