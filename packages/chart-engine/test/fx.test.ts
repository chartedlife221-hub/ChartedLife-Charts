import { describe, expect, it } from "vitest";
import {
  basketLevel, frankfurterUrl, fxCacheIsFresh, mergeFxCache,
  parseFrankfurterRates, validateFxCache,
} from "../src/fx.js";

// Fixture shaped like the live Frankfurter v2 response verified
// 2026-12-17: array of {date, base, quote, rate} rows. Weekend gap:
// Fri 12th then Mon 15th — last two distinct fixings must be picked.
function rows(date: string, rates: Record<string, number>) {
  return Object.entries(rates).map(([quote, rate]) => ({ date, base: "USD", quote, rate }));
}
const FRI = { KWD: 0.31, EUR: 0.92, JPY: 160, GBP: 0.77, CAD: 1.43, SEK: 10.4, CHF: 0.86 };
const MON = { KWD: 0.3113, EUR: 0.93433, JPY: 161.98, GBP: 0.78232, CAD: 1.4445, SEK: 10.61, CHF: 0.87064 };
const FIXTURE = [...rows("2026-12-12", FRI), ...rows("2026-12-15", MON)];

describe("parseFrankfurterRates", () => {
  it("parses fixture, picks last two fixings across weekend", () => {
    const ref = parseFrankfurterRates(FIXTURE);
    expect(ref).not.toBeNull();
    expect(ref!.date).toBe("2026-12-15");
    expect(ref!.prevDate).toBe("2026-12-12");
    expect(ref!.usdKwd).toBe(0.3113);
    // All basket rates rose vs USD => USD basket up.
    expect(ref!.basketChangePct).toBeGreaterThan(0);
    const expectedRaw = Math.exp(
      [MON.EUR, MON.JPY, MON.GBP, MON.CAD, MON.SEK, MON.CHF]
        .reduce((a, r) => a + Math.log(r), 0) / 6,
    );
    expect(ref!.basketRaw).toBeCloseTo(expectedRaw, 12);
  });

  it("basket math: uniform +1% rates = +1% basket", () => {
    const up = Object.fromEntries(Object.entries(FRI).map(([k, v]) => [k, v * 1.01]));
    const ref = parseFrankfurterRates([...rows("2026-12-12", FRI), ...rows("2026-12-15", up)]);
    expect(ref!.basketChangePct).toBeCloseTo(1, 10);
  });

  it("malformed payloads hide the group (null)", () => {
    expect(parseFrankfurterRates(null)).toBeNull();
    expect(parseFrankfurterRates([])).toBeNull();
    expect(parseFrankfurterRates({ rates: {} })).toBeNull();
    expect(parseFrankfurterRates(rows("2026-12-15", MON))).toBeNull(); // one fixing only
    const missingKwd = FIXTURE.filter((r) => !(r.date === "2026-12-15" && r.quote === "KWD"));
    // Latest day incomplete -> only one complete day left.
    expect(parseFrankfurterRates(missingKwd)).toBeNull();
    const badRate = FIXTURE.map((r) => (r.quote === "EUR" && r.date === "2026-12-15" ? { ...r, rate: 0 } : r));
    expect(parseFrankfurterRates(badRate)).toBeNull();
    const nanRate = FIXTURE.map((r) => (r.quote === "JPY" ? { ...r, rate: Number.NaN } : r));
    expect(parseFrankfurterRates(nanRate)).toBeNull();
    const dup = [...FIXTURE, { date: "2026-12-15", base: "USD", quote: "KWD", rate: 0.5 }];
    expect(parseFrankfurterRates(dup)).toBeNull();
    const badDate = FIXTURE.map((r) => ({ ...r, date: "15/12/2026" }));
    expect(parseFrankfurterRates(badDate)).toBeNull();
  });
});

describe("fx cache", () => {
  const ref = parseFrankfurterRates(FIXTURE)!;
  it("first merge rebases basket to 100, later merges keep anchor", () => {
    const first = mergeFxCache(null, ref, 1_000);
    expect(basketLevel(first)).toBeCloseTo(100, 10);
    const later = mergeFxCache(first, { ...ref, basketRaw: ref.basketRaw * 1.02 }, 2_000);
    expect(basketLevel(later)).toBeCloseTo(102, 10);
    expect(later.basketBaseDate).toBe(first.basketBaseDate);
  });
  it("fresh within 6h, stale after", () => {
    const c = mergeFxCache(null, ref, 0 + 1);
    expect(fxCacheIsFresh(c, 1 + 5 * 3600_000)).toBe(true);
    expect(fxCacheIsFresh(c, 1 + 7 * 3600_000)).toBe(false);
  });
  it("validateFxCache round-trips and rejects junk", () => {
    const c = mergeFxCache(null, ref, 123);
    expect(validateFxCache(JSON.parse(JSON.stringify(c)))).toEqual(c);
    expect(validateFxCache(null)).toBeNull();
    expect(validateFxCache({ ...c, basketBaseRaw: -1 })).toBeNull();
    expect(validateFxCache({ ...c, reference: { ...ref, usdKwd: "0.31" } })).toBeNull();
  });
  it("url is blended v2, 7-day window, no providers filter", () => {
    const url = frankfurterUrl(new Date("2026-12-18T00:00:00Z"));
    expect(url).toContain("api.frankfurter.dev/v2/rates?base=USD");
    expect(url).toContain("quotes=KWD,EUR,JPY,GBP,CAD,SEK,CHF");
    expect(url).toContain("from=2026-12-11&to=2026-12-18");
    expect(url).not.toContain("providers=");
  });
});
