import { existsSync, readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";

const pub = (p: string) => new URL(`../public/${p}`, import.meta.url);
const sw = readFileSync(pub("sw.js"), "utf8");
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const legal = readFileSync(new URL("../src/legal/LegalPanel.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.30.6 PWA/trust audit repairs", () => {
  it("version v0.30.10 EN/AR + changelog + cache bump", () => {
    expect(makeT("en")("appVersion")).toContain("v0.30.10");
    expect(makeT("ar")("appVersion")).toContain("v0.30.10");
    expect(changelog).toContain("## v0.30.6");
    expect(PWA_VERSION).toBe("v0.30.10");
    expect(sw).toContain('const VERSION = "v0.30.10"');
  });

  it("every SW precache path exists in public/ (root icons, no icons/)", () => {
    const shell = sw.split("const SHELL = [")[1]!.split("];")[0]!;
    const paths = [...shell.matchAll(/"(\.\/[^"]*)"/g)].map((m) => m[1]!);
    expect(paths.length).toBeGreaterThanOrEqual(8);
    for (const p of paths) {
      if (p === "./") continue;
      // index.html lives at apps/web root (Vite entry), rest in public/.
      const target = p === "./index.html"
        ? new URL("../index.html", import.meta.url)
        : pub(p.replace("./", ""));
      expect(existsSync(target), p).toBe(true);
    }
    expect(sw).not.toContain("./icons/");
    for (const f of ["icon-192.png", "icon-512.png", "maskable-512.png", "apple-touch-icon.png"]) {
      expect(sw).toContain(`"./${f}"`);
    }
  });

  it("trust table stacked labelled cards under 560px, desktop unchanged", () => {
    expect(legal).toContain('data-label={t("trustColTv")}');
    expect(legal).toContain('data-label={t("trustColCharts")}');
    const mobile = css.split("@media (max-width:560px)")[1]!;
    expect(mobile).toContain(".trust-table thead{display:none}");
    expect(mobile).toContain("content:attr(data-label)");
    expect(mobile).toContain("overflow-x:visible");
    // Desktop table rules still present outside the media query.
    expect(css).toContain(".trust-table{border-collapse:collapse;width:100%");
  });

  it("install visible button footer+profile, guidance dialog fallback EN/AR", () => {
    expect(app).toContain('className="footer-link install-entry" onClick={runInstall}');
    expect(app).toContain('className="option install-entry" onClick={runInstall}');
    expect(app).toContain('installState !== "installed"');
    expect(app).toContain("setInstallHelpOpen(true)");
    expect(app).toContain('t("installHelpAndroid")');
    expect(app).toContain('t("installHelpIos")');
    expect(makeT("en")("installHelpAndroid")).toContain("Install app");
    expect(makeT("en")("installHelpIos")).toContain("Add to Home Screen");
    expect(makeT("ar")("installHelpAndroid")).toContain("تثبيت التطبيق");
    expect(makeT("ar")("installHelpIos")).toContain("الشاشة الرئيسية");
    expect(css).toContain("footer .install-entry{");
    expect(css).toContain(".install-help{");
  });
});
