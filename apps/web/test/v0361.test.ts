import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { PWA_CACHE_NAME, PWA_VERSION } from "../src/pwa.js";
import { makeT } from "../src/i18n.js";
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("v0.36.13 PWA stale-bundle fix", () => {
  it("version everywhere", () => {
    expect(PWA_VERSION).toBe("v0.36.13");
    expect(PWA_CACHE_NAME).toBe("chartedlife-shell-v0.36.13");
    expect(makeT("en")("appVersion")).toContain("v0.36.13");
    expect(makeT("ar")("appVersion")).toContain("v0.36.13");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.13");
    expect(read("../../../README.md")).toContain("v0.36.13 beta");
  });
  it("sw auto-activates, purges old caches, no-store navigations", () => {
    const sw = read("../public/sw.js");
    expect(sw).toContain('const VERSION = "v0.36.13"');
    const install = sw.split('addEventListener("install"')[1]!.split("});")[0]!;
    expect(install).toContain("skipWaiting");
    expect(sw).toContain("clients.claim()");
    expect(sw).toContain('cache: "no-store"');
    expect(sw).toContain("isNetworkOnly");
  });
  it("registration bypasses HTTP cache and reloads once on takeover", () => {
    const pwa = read("../src/pwa.ts");
    expect(pwa).toContain('updateViaCache: "none"');
    expect(pwa).toContain("reg.update()");
    expect(pwa).toContain("visibilitychange");
    expect(pwa).toContain("controllerchange");
    expect(pwa).toContain("hadController");
  });
});
