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

  it("footer reports v0.17.1 in both languages", () => {
    expect(makeT("en")("footerCopy")).toContain("v0.17.1");
    expect(makeT("ar")("footerCopy")).toContain("v0.17.1");
  });
});
