import { afterEach, describe, expect, it, vi } from "vitest";
import {
  clearCloudDeletedFor, cloudDeletedFor, collectDrawings, markCloudDeletedFor,
} from "../src/auth/sync.js";
import { makeT } from "../src/i18n.js";

function stubStorage(entries: Record<string, string>) {
  const map = new Map(Object.entries(entries));
  vi.stubGlobal("localStorage", {
    get length() { return map.size; },
    key: (i: number) => [...map.keys()][i] ?? null,
    getItem: (k: string) => map.get(k) ?? null,
    setItem: (k: string, v: string) => { map.set(k, v); },
    removeItem: (k: string) => { map.delete(k); },
  });
  return map;
}

afterEach(() => vi.unstubAllGlobals());

describe("collectDrawings", () => {
  it("skips one corrupt entry without losing other symbols", () => {
    stubStorage({
      "chartedlife.drawings.BTCUSDT": JSON.stringify([{ id: "a" }]),
      "chartedlife.drawings.XAUUSDT": "{corrupt",
      "chartedlife.drawings.ETHUSDT": JSON.stringify([{ id: "b" }]),
      "chartedlife.watchlist": JSON.stringify(["BTCUSDT"]),
    });
    expect(collectDrawings()).toEqual({
      "chartedlife.drawings.BTCUSDT": [{ id: "a" }],
      "chartedlife.drawings.ETHUSDT": [{ id: "b" }],
    });
  });
});

describe("delete tombstone", () => {
  it("records, reads and clears only for the matching account", () => {
    stubStorage({});
    expect(cloudDeletedFor()).toBeNull();
    markCloudDeletedFor("user-1");
    expect(cloudDeletedFor()).toBe("user-1");
    clearCloudDeletedFor("user-2");
    expect(cloudDeletedFor()).toBe("user-1");
    clearCloudDeletedFor("user-1");
    expect(cloudDeletedFor()).toBeNull();
  });
});

describe("beta copy honesty", () => {
  it("never promises free-forever alerts or guest use (EN/AR)", () => {
    for (const lang of ["en", "ar"] as const) {
      const t = makeT(lang);
      const copy = [t("signInBody"), t("alertSetCross"), t("alertsIntro"), t("noAlerts")].join(" ");
      expect(copy).not.toMatch(/no expiry|does not expire|stays free|دون انتهاء|لا ينتهي|يبقى مجانياً/);
      expect(copy).toMatch(lang === "en" ? /free during beta/i : /خلال التجربة/);
    }
  });

  it("version lives in profile, footer keeps charting-only/GOLD-perp (v0.18.0)", () => {
    for (const lang of ["en", "ar"] as const) {
      const t = makeT(lang);
      expect(t("appVersion")).toContain("v0.18.2");
      expect(t("footerCopy")).not.toMatch(/v0\./);
      expect(t("footerCopy")).toContain("GOLD perp");
    }
  });

  it("drawings copy is accurate: no-30-cap up to 500, never unlimited", () => {
    expect(makeT("en")("drawingsCapNote")).toContain("500");
    expect(makeT("en")("drawingsCapNote")).not.toMatch(/unlimited/i);
    expect(makeT("ar")("drawingsCapNote")).toContain("500");
  });

  it("sync + stream-down copy exists EN/AR", () => {
    for (const lang of ["en", "ar"] as const) {
      const t = makeT(lang);
      for (const k of ["syncSyncing", "syncSynced", "syncErrorRetry", "alertsStreamDown",
        "hintDraw", "hintClats", "hintSignIn", "jumpToDate", "crossesEither"] as const) {
        expect(t(k).length).toBeGreaterThan(0);
        expect(t(k)).not.toBe(k);
      }
    }
  });
});
