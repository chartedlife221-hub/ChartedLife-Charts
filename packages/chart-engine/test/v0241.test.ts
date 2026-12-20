import { describe, expect, it } from "vitest";
import { groupWatchRows, watchSection } from "../src/workspace.js";

describe("v0.24.1 watchlist section classification", () => {
  it("gold and dollar stay in Gold & dollar", () => {
    for (const s of ["XAUUSDT", "PAXGUSDT", "XAUTUSDT", "DXY"])
      expect(watchSection(s), s).toBe("gold");
  });
  it("crypto majors under Crypto (USDT and USDC quotes)", () => {
    for (const s of ["BTCUSDT", "ETHUSDT", "SOLUSDC", "XRPUSDT", "DOGEUSDT", "TONUSDT"])
      expect(watchSection(s), s).toBe("crypto");
  });
  it("fiat, stablecoin and unknown pairs are honestly Other", () => {
    for (const s of ["EURUSDT", "GBPUSDT", "AUDUSDC", "USDCUSDT", "DAIUSDT", "FOOUSDT", "AAPL"])
      expect(watchSection(s), s).toBe("other");
  });
  it("Other section appears when such a row exists", () => {
    const groups = groupWatchRows([
      { symbol: "BTCUSDT" }, { symbol: "EURUSDT" }, { symbol: "XAUUSDT" },
    ]);
    expect(groups.map((g) => g.section)).toEqual(["gold", "crypto", "other"]);
    expect(groups[2]!.rows.map((r) => r.symbol)).toEqual(["EURUSDT"]);
  });
});
