import { readFileSync } from "node:fs";
import { describe, expect, it, vi } from "vitest";
import { connectWatchlist, fetchTickerSnapshots } from "../src/feed/binance.js";
import { makeT } from "../src/i18n.js";
import {
  feedStatusView, priceIsStale, tickerLiveForMarket,
} from "../src/ui/personaFixes.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");

class FakeWs {
  static instances: FakeWs[] = [];
  onopen: (() => void) | null = null;
  onmessage: ((ev: { data: string }) => void) | null = null;
  onclose: (() => void) | null = null;
  onerror: (() => void) | null = null;
  constructor(public url: string) { FakeWs.instances.push(this); }
  close() { /* async onclose, like a real socket */ queueMicrotask(() => this.onclose?.()); }
}

describe("v0.36.14 STALE scope + GOLD watchlist seed", () => {
  it("version", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.18");
    expect(makeT("ar")("appVersion")).toContain("v0.36.18");
  });

  it("ticker liveness is per-market; non-Binance feed ignores it", () => {
    const futuresDown = { spot: true, futures: false };
    // BTC (spot) stays live while GOLD futures ticker is down...
    expect(tickerLiveForMarket("spot", futuresDown)).toBe(true);
    expect(feedStatusView("live", tickerLiveForMarket("spot", futuresDown))).toBe("live");
    // ...GOLD perp (futures) honestly stales...
    expect(feedStatusView("live", tickerLiveForMarket("futures", futuresDown)))
      .toBe("reconnecting");
    // ...and owner XAUUSD spot (no Binance pair) never stales from it.
    expect(tickerLiveForMarket(null, futuresDown)).toBe(true);
    expect(priceIsStale("live", tickerLiveForMarket(null, { spot: false, futures: false })))
      .toBe(false);
    expect(app).toContain(
      "const tickerLive = tickerLiveForMarket(info.pair ? marketOf(info.pair) : null, tickerMarkets)");
  });

  it("disposed ticker socket can never latch STALE after replacement opens", async () => {
    FakeWs.instances = [];
    vi.stubGlobal("WebSocket", FakeWs);
    try {
      const seen: Array<[boolean, string]> = [];
      const close1 = connectWatchlist(["BTCUSDT", "XAUUSDT"], () => {},
        (open, market) => seen.push([open, market]));
      expect(FakeWs.instances).toHaveLength(2); // spot + futures groups
      FakeWs.instances.forEach((ws) => ws.onopen?.());
      expect(seen).toEqual([[true, "spot"], [true, "futures"]]);
      // Watchlist set changes: old connection disposed, new one opens,
      // then the old sockets' async onclose fires — must report nothing.
      close1();
      const seen2: Array<[boolean, string]> = [];
      const close2 = connectWatchlist(["BTCUSDT", "XAUUSDT"], () => {},
        (open, market) => seen2.push([open, market]));
      FakeWs.instances.slice(2).forEach((ws) => ws.onopen?.());
      await Promise.resolve(); await Promise.resolve();
      expect(seen).toEqual([[true, "spot"], [true, "futures"]]); // no late false
      expect(seen2).toEqual([[true, "spot"], [true, "futures"]]);
      // A genuine drop on the live connection still reports per market.
      FakeWs.instances[3]!.onclose?.();
      expect(seen2).toContainEqual([false, "futures"]);
      close2();
    } finally { vi.unstubAllGlobals(); }
  });

  it("REST seed populates GOLD futures ticker (watchlist -- fix)", async () => {
    const fetchFn = vi.fn(async (url: string) => ({
      ok: true,
      json: async () => url.includes("fapi")
        ? { symbol: "XAUUSDT", lastPrice: "3616.38", priceChangePercent: "-0.32", quoteVolume: "123" }
        : [{ symbol: "BTCUSDT", lastPrice: "48934.70", priceChangePercent: "8.68" }],
    })) as unknown as typeof fetch;
    const snap = await fetchTickerSnapshots(["XAUUSDT", "BTCUSDT"], fetchFn);
    expect(snap.XAUUSDT?.price).toBe(3616.38);
    expect(snap.BTCUSDT?.price).toBe(48934.70);
    // App seeds missing watchlist pairs and re-seeds while missing.
    expect(app).toContain("fetchTickerSnapshots(missing)");
    expect(app).toContain("seedMissing, 60_000");
  });

  it("spot liveness from own poll; open-symbol alerts use chart feed", () => {
    expect(app).toContain("pollFailures >= 2");
    expect(app).toContain('if (a.symbol === symbol && status === "live" && liveLast)');
  });
});
