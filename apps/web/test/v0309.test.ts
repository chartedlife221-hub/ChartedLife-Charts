import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const pub = (p: string) => new URL(`../public/${p}`, import.meta.url);
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const sw = readFileSync(pub("sw.js"), "utf8");
const manifest = JSON.parse(readFileSync(pub("manifest.webmanifest"), "utf8"));
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

function pngSize(p: string): [number, number] {
  const b = readFileSync(pub(p));
  expect([...b.subarray(0, 4)], p).toEqual([0x89, 0x50, 0x4e, 0x47]);
  return [b.readUInt32BE(16), b.readUInt32BE(20)];
}

describe("v0.30.11 HD rendered tier 1 + silhouette tier 2", () => {
  it("changelog records HD tier 1 final", () => {
    expect(changelog).toContain("## v0.30.11");
    expect(changelog).toContain("HD rendered");
  });

  it("header and og use HD icon-512; favicon stays tier 2 silhouette", () => {
    expect(app).toContain('<img className="brand-logo" src="./icon-512.png"');
    expect(index).toContain('og:image" content="https://chartedlife-charts.pages.dev/icon-512.png"');
    expect(index).toContain('<link rel="icon" type="image/svg+xml" href="./favicon.svg" />');
  });

  it("manifest is PNG tier 1 ladder with maskable, no logo.svg", () => {
    const srcs = manifest.icons.map((i: { src: string }) => i.src);
    expect(srcs).toEqual(["./icon-192.png", "./icon-384.png", "./icon-512.png", "./maskable-512.png"]);
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
  });

  it("HD cuts have exact dimensions and SW cache is v0.30.11", () => {
    expect(pngSize("icon-512.png")).toEqual([512, 512]);
    expect(pngSize("icon-384.png")).toEqual([384, 384]);
    expect(pngSize("icon-192.png")).toEqual([192, 192]);
    expect(pngSize("apple-touch-icon.png")).toEqual([180, 180]);
    expect(pngSize("maskable-512.png")).toEqual([512, 512]);
    expect(sw).toContain('const VERSION = "v0.30.11"');
    expect(sw).not.toContain("logo.svg");
  });
});
