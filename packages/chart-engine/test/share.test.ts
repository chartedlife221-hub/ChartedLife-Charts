import { describe, expect, it } from "vitest";
import {
  decodeShareHash, encodeShareHash, shareFooterLines, shareImageButtonLabel,
  shareImageFileName, shareImageMode,
} from "../src/share.js";

describe("share link encode/decode", () => {
  it("round-trips symbol, timeframe and CLATS", () => {
    const view = { symbol: "BTCUSDT", interval: "15m" as const, clats: true };
    expect(encodeShareHash(view)).toBe("#s=BTCUSDT&tf=15m&clats=1");
    expect(decodeShareHash(encodeShareHash(view))).toEqual(view);
    const off = { symbol: "XAUUSDT", interval: "1h" as const, clats: false };
    expect(decodeShareHash(encodeShareHash(off))).toEqual(off);
  });

  it("leaves legal and auth hashes alone", () => {
    expect(decodeShareHash("#privacy")).toBeNull();
    expect(decodeShareHash("#terms")).toBeNull();
    expect(decodeShareHash("#access_token=abc&refresh_token=def")).toBeNull();
    expect(decodeShareHash("")).toBeNull();
    expect(decodeShareHash("#")).toBeNull();
    expect(decodeShareHash("#random")).toBeNull();
  });

  it("invalid fields fall back to defaults, or null without them", () => {
    expect(decodeShareHash("#s=<script>&tf=99x&clats=maybe")).toBeNull();
    expect(
      decodeShareHash("#s=<script>&tf=99x&clats=maybe", {
        symbol: "BTCUSDT", interval: "15m", clats: true,
      }),
    ).toEqual({ symbol: "BTCUSDT", interval: "15m", clats: true });
    // Partial hash with defaults fills the rest.
    expect(
      decodeShareHash("#s=ethusdt", { symbol: "BTCUSDT", interval: "15m", clats: false }),
    ).toEqual({ symbol: "ETHUSDT", interval: "15m", clats: false });
  });
});

describe("share footer", () => {
  const base = {
    symbolLabel: "BTC / USDT", symbol: "BTCUSDT", interval: "15m" as const,
    price: 45401.62, capturedAt: Date.UTC(2026, 11, 17, 14, 30),
    siteUrl: "chartedlife221-hub.github.io/ChartedLife-Charts",
  };

  it("live footer: symbol, timeframe, price, capture time, brand, URL", () => {
    const lines = shareFooterLines(base);
    expect(lines[0]).toContain("BTC / USDT · 15m");
    expect(lines[0]).toContain("45,401.62");
    expect(lines[1]).toMatch(/^Captured /);
    expect(lines).toContain("ChartedLife Charts — free drawings, alerts & replay");
    expect(lines.at(-1)).toBe(base.siteUrl);
    expect(lines.join(" ")).not.toMatch(/buy|sell|signal/i);
  });

  it("replay capture is stamped REPLAY with bar date", () => {
    const lines = shareFooterLines({
      ...base, replay: { barTime: Date.UTC(2026, 11, 16, 13, 15) },
    });
    expect(lines[1]).toContain("REPLAY");
    expect(lines[1]).toContain("bar");
    expect(lines[1]).toContain("captured");
  });

  it("GOLD keeps the perpetual not-spot label", () => {
    const lines = shareFooterLines({
      ...base, symbol: "XAUUSDT", symbolLabel: "GOLD (XAUUSDT perp)", price: 2650.5,
    });
    expect(lines).toContain("Binance XAUUSDT perpetual — not spot XAUUSD");
  });

  it("missing price omits it instead of faking one", () => {
    const lines = shareFooterLines({ ...base, price: null });
    expect(lines[0]).toBe("BTC / USDT · 15m");
  });

  it("file name is safe and marks replay", () => {
    expect(shareImageFileName({ symbol: "BTCUSDT", interval: "15m", clats: false }, false))
      .toBe("chartedlife-BTCUSDT-15m.png");
    expect(shareImageFileName({ symbol: "XAUUSDT", interval: "1h", clats: true }, true))
      .toBe("chartedlife-XAUUSDT-1h-replay.png");
  });
});

describe("share image capability", () => {
  it("promises the sheet only when file sharing is confirmed", () => {
    expect(shareImageMode({ hasShare: true, canShareFiles: true })).toBe("share");
    expect(shareImageButtonLabel("share")).toBe("Share image (PNG)");
  });

  it("downloads (and says so) when share or file support is missing", () => {
    // In-app browsers may expose share but reject files, or neither.
    expect(shareImageMode({ hasShare: true, canShareFiles: false })).toBe("download");
    expect(shareImageMode({ hasShare: true, canShareFiles: null })).toBe("download");
    expect(shareImageMode({ hasShare: false, canShareFiles: true })).toBe("download");
    expect(shareImageMode({ hasShare: false, canShareFiles: null })).toBe("download");
    expect(shareImageButtonLabel("download")).toBe("Download image (PNG)");
  });
});
