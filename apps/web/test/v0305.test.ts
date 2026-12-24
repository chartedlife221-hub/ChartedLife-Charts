import { existsSync, readFileSync, statSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import {
  installEntryState, isIosDevice, isNetworkOnlyUrl, isStandaloneDisplay,
  PWA_CACHE_NAME, PWA_VERSION,
} from "../src/pwa.js";
import { BASELINE_LABEL_X, BASELINE_ZERO_PILL } from "../src/ui/personaFixes.js";

const pub = (p: string) => new URL(`../public/${p}`, import.meta.url);
const manifest = JSON.parse(readFileSync(pub("manifest.webmanifest"), "utf8"));
const sw = readFileSync(pub("sw.js"), "utf8");
const index = readFileSync(new URL("../index.html", import.meta.url), "utf8");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.30.5 PWA install + offline", () => {
  it("version EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.16");
    expect(makeT("ar")("appVersion")).toContain("v0.36.16");
    expect(readme).toContain("v0.36.16 beta");
    expect(changelog).toContain("## v0.30.5");
    expect(changelog).toContain("## v0.30.4");
    expect(PWA_VERSION).toBe("v0.36.16");
  });

  it("manifest installable: standalone, theme, icons, EN/AR description", () => {
    expect(manifest.name).toBe("ChartedLife Charts");
    expect(manifest.display).toBe("standalone");
    expect(manifest.theme_color).toBe("#0d1d33");
    expect(manifest.start_url).toBe("./");
    expect(manifest.description).toContain("Arabic and English");
    expect(manifest.description).toContain("بالعربية");
    const sizes = manifest.icons.map((i: { sizes: string }) => i.sizes);
    expect(sizes).toContain("192x192");
    expect(sizes).toContain("512x512");
    expect(manifest.icons.some((i: { purpose: string }) => i.purpose === "maskable")).toBe(true);
    for (const icon of manifest.icons) {
      const p = pub(icon.src.replace("./", ""));
      expect(existsSync(p), icon.src).toBe(true);
      expect(statSync(p).size).toBeGreaterThan(100);
    }
    expect(existsSync(pub("apple-touch-icon.png"))).toBe(true);
  });

  it("index links manifest/theme/apple icon; CSP allows worker+manifest", () => {
    expect(index).toContain('rel="manifest"');
    expect(index).toContain('name="theme-color"');
    expect(index).toContain("apple-touch-icon");
    expect(index).toContain("worker-src 'self'");
    expect(index).toContain("manifest-src 'self'");
  });

  it("service worker: versioned shell cache, network-only feed, update prompt", () => {
    expect(sw).toContain(PWA_CACHE_NAME.replace("v0.36.16", "${VERSION}").split("-${")[0]);
    expect(sw).toContain('const VERSION = "v0.36.16"');
    expect(sw).toContain("cache.addAll(SHELL)");
    expect(sw).toContain("isNetworkOnly");
    expect(sw).toContain("SKIP_WAITING");
    // v0.36.14: install auto-activates so env-only redeploys never
    // leave an installed app on a stale bundle.
    const installBlock = sw.split('addEventListener("install"')[1]!.split("});")[0]!;
    expect(installBlock).toContain("skipWaiting");
    expect(sw).toContain('request.mode === "navigate"');
    expect(sw).toContain('caches.match("./index.html"');
  });

  it("network-only classification: cross-origin + api/feed never cached", () => {
    const own = "https://chartedlife-charts.pages.dev";
    expect(isNetworkOnlyUrl(new URL("https://data-api.binance.vision/api/v3/klines"), own)).toBe(true);
    expect(isNetworkOnlyUrl(new URL(`${own}/api/x`), own)).toBe(true);
    expect(isNetworkOnlyUrl(new URL(`${own}/assets/index-abc.js`), own)).toBe(false);
    expect(isNetworkOnlyUrl(new URL(`${own}/manifest.webmanifest`), own)).toBe(false);
  });

  it("install entry states + iOS/standalone detection", () => {
    expect(installEntryState({ standalone: true, hasPrompt: true, ios: false })).toBe("installed");
    expect(installEntryState({ standalone: false, hasPrompt: true, ios: false })).toBe("prompt");
    expect(installEntryState({ standalone: false, hasPrompt: false, ios: true })).toBe("ios-instructions");
    expect(installEntryState({ standalone: false, hasPrompt: false, ios: false })).toBe("unavailable");
    expect(isIosDevice("Mozilla/5.0 (iPhone; CPU iPhone OS 17_0)")).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 5)).toBe(true);
    expect(isIosDevice("Mozilla/5.0 (Macintosh; Intel Mac OS X)", 0)).toBe(false);
    expect(isStandaloneDisplay(() => ({ matches: true }))).toBe(true);
    expect(isStandaloneDisplay(() => ({ matches: false }), true)).toBe(true);
    expect(isStandaloneDisplay(() => ({ matches: false }), false)).toBe(false);
  });

  it("App wires prompt/update/offline honestly EN/AR", () => {
    expect(app).toContain("beforeinstallprompt");
    expect(app).toContain("registerServiceWorker");
    expect(app).toContain('t("offlineBanner")');
    expect(app).toContain('t("installApp")');
    expect(makeT("en")("offlineBanner")).toContain("not live");
    expect(makeT("ar")("offlineBanner")).toContain("ليست مباشرة");
    expect(makeT("ar")("installApp")).toContain("تثبيت");
  });

  it("Baseline 0% pill clear of rail; STALE grace origin fixed", () => {
    expect(BASELINE_ZERO_PILL.x).toBeGreaterThanOrEqual(72);
    expect(BASELINE_LABEL_X).toBe(BASELINE_ZERO_PILL.x + BASELINE_ZERO_PILL.w + 8);
    expect(app).toContain('status === "live") // v0.30.5');
  });
});
