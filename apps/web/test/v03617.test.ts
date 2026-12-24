import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
import {
  clearXauusdHistoryCache, fetchXauusdHistoryWithRetry, footerCopyKey,
  xauusdPulsePriceKey,
} from "../src/feed/sifting.js";

const read = (r: string) => readFileSync(new URL(r, import.meta.url), "utf8");
const app = read("../src/App.tsx");
const cfg = {
  personalFlag: true,
  proxyUrl: "https://proxy.example/sifting-xauusd",
  allowlist: "owner@example.com",
};
const owner = { id: "owner-id", email: "owner@example.com" };
const okPayload = {
  symbol: "XAUUSD", tf: "M15",
  candles: [{ t: 1000, o: 1, h: 2, l: 0.5, c: 1.5, v: 3 }],
};
const noSleep = async () => {};

// v0.36.17: spot first-open transient error flash + stale footer
// label (live owner audit 2026-12-24). Rendered pixels are NOT
// proven here — live owner audit after Founder-approved
// push/deploy decides.
describe("v0.36.17 spot calm loading + dynamic footer", () => {
  it("version everywhere EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(PWA_VERSION).toBe("v0.36.17");
    expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.17"');
    expect(read("../../../README.md")).toContain("v0.36.17 beta");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.17");
    // History preserved, not rewritten.
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.16");
  });

  it("transient history failure retries, then succeeds (no error state)", async () => {
    clearXauusdHistoryCache();
    let calls = 0;
    const fetcher = vi.fn(async () => {
      calls++;
      if (calls < 3)
        return { ok: false, status: 502, json: async () => ({ error: "upstream_502" }) };
      return { ok: true, status: 200, json: async () => okPayload };
    }) as unknown as typeof fetch;
    const bars = await fetchXauusdHistoryWithRetry("15m",
      { user: owner, accessToken: "jwt", fetcher, config: cfg },
      { sleep: noSleep });
    expect(calls).toBe(3);
    expect(bars).toHaveLength(1);
    expect(bars[0]!.close).toBe(1.5);
  });

  it("sustained failure exhausts retries and still surfaces honestly", async () => {
    clearXauusdHistoryCache();
    const fetcher = vi.fn(async () => ({
      ok: false, status: 502, json: async () => ({ error: "upstream_502" }),
    })) as unknown as typeof fetch;
    await expect(fetchXauusdHistoryWithRetry("15m",
      { user: owner, accessToken: "jwt", fetcher, config: cfg },
      { sleep: noSleep })).rejects.toThrow(/upstream_502/);
    expect(fetcher).toHaveBeenCalledTimes(3);
  });

  it("gate denial is never retried and never reaches the network", async () => {
    const fetcher = vi.fn(async () => ({
      ok: true, status: 200, json: async () => okPayload,
    })) as unknown as typeof fetch;
    await expect(fetchXauusdHistoryWithRetry("15m",
      { user: null, accessToken: "jwt", fetcher, config: cfg },
      { sleep: noSleep })).rejects.toThrow("setup required");
    await expect(fetchXauusdHistoryWithRetry("15m",
      { user: { id: "x", email: "stranger@example.com" },
        accessToken: "jwt", fetcher, config: cfg },
      { sleep: noSleep })).rejects.toThrow("setup required");
    expect(fetcher).not.toHaveBeenCalled();
  });

  it("Pulse price cell: loading while loading, error only on error", () => {
    expect(xauusdPulsePriceKey("loading", true)).toBe("loading");
    expect(xauusdPulsePriceKey("reconnecting", true)).toBe("loading");
    expect(xauusdPulsePriceKey("live", true)).toBe("loading");
    expect(xauusdPulsePriceKey("error", true)).toBe("xauusdError");
    expect(xauusdPulsePriceKey("loading", false)).toBe("pulseSetup");
    expect(xauusdPulsePriceKey("error", false)).toBe("pulseSetup");
    // App wires the helper; the old unconditional error text is gone.
    expect(app).toContain("xauusdPulsePriceKey(statusView, xauusdPersonalAccess)");
    expect(app).not.toContain('xauusdPersonalAccess ? "xauusdError" : "pulseSetup"');
    expect(app).toContain("fetchXauusdHistoryWithRetry(interval");
  });

  it("feed effect identity stable across auth events", () => {
    expect(app).toContain("cloudIdentity");
    expect(app).toContain(
      "[symbol, info.pair, interval, xauusdPersonalAccess, Boolean(cloudAccessToken), cloudIdentity]");
  });

  it("footer label follows symbol EN/AR whole", () => {
    expect(footerCopyKey("XAUUSD")).toBe("footerCopySpot");
    expect(footerCopyKey("XAUUSDT")).toBe("footerCopy");
    expect(footerCopyKey("BTCUSDT")).toBe("footerCopyGeneric");
    expect(footerCopyKey("DXY")).toBe("footerCopyGeneric");
    const en = makeT("en"), ar = makeT("ar");
    expect(en("footerCopySpot")).toContain("XAUUSD spot");
    expect(en("footerCopySpot")).toContain("Personal use only");
    expect(en("footerCopySpot")).not.toContain("GOLD perp");
    expect(en("footerCopy")).toContain("GOLD perp");
    expect(en("footerCopyGeneric")).toBe("Charting only");
    expect(ar("footerCopySpot")).toContain("استخدام شخصي فقط");
    expect(ar("footerCopySpot")).not.toContain("GOLD perp");
    expect(ar("footerCopyGeneric")).toBe("رسم بياني فقط");
    expect(app).toContain("{t(footerCopyKey(symbol))}");
    expect(app).toContain('"footerTitleSpot"');
    expect(en("footerTitleSpot")).toContain("personal feed only");
    expect(ar("footerTitleSpot")).toContain("شخصية");
  });
});
