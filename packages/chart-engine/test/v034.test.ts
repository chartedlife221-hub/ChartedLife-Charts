import { describe, expect, it } from "vitest";
import {
  OFFICIAL_MACRO_LINKS, deleteSavedFormula, etWallToMs, journalStats,
  journalToCsv, journalToJson, sanitizeJournalTags, upcomingMacroEvents,
  upsertSavedFormula, validateJournal, validateSavedFormulas,
  type JournalEntry, type SavedFormula,
} from "../src/index.js";

describe("v0.34 macro calendar lite (indicative patterns only)", () => {
  const from = Date.UTC(2026, 11, 22, 9, 0); // Tue 2026-12-22 09:00 UTC
  it("all events indicative, sorted, after from, capped", () => {
    const ev = upcomingMacroEvents(from, 12);
    expect(ev.length).toBe(12);
    expect(ev.every((e) => e.indicative === true)).toBe(true);
    expect(ev.every((e) => (e.windowEndMs ?? e.atMs) > from)).toBe(true);
    const ats = ev.map((e) => e.atMs);
    expect([...ats].sort((a, b) => a - b)).toEqual(ats);
  });
  it("jobless claims lands Thursday 08:30 ET", () => {
    const claims = upcomingMacroEvents(from, 40)
      .filter((e) => e.ruleId === "us-jobless-claims");
    expect(claims.length).toBeGreaterThan(2);
    for (const c of claims) {
      const et = new Intl.DateTimeFormat("en-US", {
        timeZone: "America/New_York", weekday: "short",
        hour: "2-digit", minute: "2-digit", hour12: false,
      }).format(new Date(c.atMs));
      expect(et).toContain("Thu");
      expect(et).toContain("08:30");
    }
    // Next after Tue Dec 22 2026 is Thu Dec 24 2026 08:30 EST = 13:30 UTC.
    expect(claims[0]!.atMs).toBe(Date.UTC(2026, 11, 24, 13, 30));
  });
  it("employment situation is a first Friday; CPI/PPI are windows", () => {
    const ev = upcomingMacroEvents(from, 40);
    const nfp = ev.find((e) => e.ruleId === "us-employment-situation")!;
    // First Friday of Jan 2027 = Jan 1, 08:30 EST = 13:30 UTC.
    expect(nfp.atMs).toBe(Date.UTC(2027, 0, 1, 13, 30));
    const cpi = ev.find((e) => e.ruleId === "us-cpi-window")!;
    expect(cpi.windowEndMs).toBeGreaterThan(cpi.atMs);
    expect(cpi.atMs).toBe(etWallToMs(2027, 1, 10, 8, 30));
    expect(cpi.windowEndMs).toBe(etWallToMs(2027, 1, 15, 8, 30));
  });
  it("DST: summer 08:30 ET is 12:30 UTC, winter 13:30 UTC", () => {
    expect(etWallToMs(2027, 7, 1, 8, 30)).toBe(Date.UTC(2027, 6, 1, 12, 30));
    expect(etWallToMs(2027, 1, 15, 8, 30)).toBe(Date.UTC(2027, 0, 15, 13, 30));
  });
  it("official links are https agency link-outs, calendar + news", () => {
    expect(OFFICIAL_MACRO_LINKS.length).toBe(6);
    for (const l of OFFICIAL_MACRO_LINKS) {
      expect(l.url.startsWith("https://")).toBe(true);
      expect(l.url).toMatch(/bls\.gov|bea\.gov|federalreserve\.gov/);
    }
    expect(OFFICIAL_MACRO_LINKS.some((l) => l.kind === "calendar")).toBe(true);
    expect(OFFICIAL_MACRO_LINKS.some((l) => l.kind === "news")).toBe(true);
  });
  it("invalid fromMs yields nothing, never invented dates", () => {
    expect(upcomingMacroEvents(Number.NaN)).toEqual([]);
  });
});

const entry = (p: Partial<JournalEntry>): JournalEntry => ({
  id: "x", symbol: "XAUUSDT", side: "long", entry: 100, exit: 110,
  stop: 95, note: "", time: 0, ...p,
});

describe("v0.34 journal depth", () => {
  it("stats: win/loss/BE, win rate, R expectancy over stop entries only", () => {
    const st = journalStats([
      entry({ exit: 110 }),                    // +2R win
      entry({ exit: 95 }),                     // -1R loss
      entry({ exit: 100 }),                    // 0R breakeven
      entry({ side: "short", entry: 100, exit: 90, stop: 105 }), // +2R win
      entry({ exit: 120, stop: undefined }),   // win, R unknown (excluded)
    ]);
    expect(st.total).toBe(5);
    expect(st.wins).toBe(3); expect(st.losses).toBe(1); expect(st.breakeven).toBe(1);
    expect(st.winRate).toBeCloseTo(0.75);
    expect(st.rCount).toBe(4);
    expect(st.totalR).toBeCloseTo(3);
    expect(st.expectancyR).toBeCloseTo(0.75);
    expect(st.avgWinR).toBeCloseTo(2);
    expect(st.avgLossR).toBeCloseTo(-1);
    expect(st.bestR).toBeCloseTo(2); expect(st.worstR).toBeCloseTo(-1);
    expect(st.profitFactorR).toBeCloseTo(4);
  });
  it("empty / no-stop journal: nulls, never fake zeros", () => {
    const st = journalStats([]);
    expect(st.winRate).toBeNull(); expect(st.expectancyR).toBeNull();
    expect(st.totalR).toBeNull(); expect(st.profitFactorR).toBeNull();
    const noStop = journalStats([entry({ stop: undefined })]);
    expect(noStop.wins).toBe(1); expect(noStop.rCount).toBe(0);
    expect(noStop.expectancyR).toBeNull();
  });
  it("tags sanitized/deduped/capped; CLATS episode validated on load", () => {
    expect(sanitizeJournalTags(" breakout, GOLD ,breakout,, ")).toEqual(["breakout", "GOLD"]);
    expect(sanitizeJournalTags(Array.from({ length: 20 }, (_, i) => `t${i}`)).length).toBe(8);
    const loaded = validateJournal([
      { ...entry({}), tags: ["a", "A", " b "], clatsEpisode: " ep-7 " },
      { ...entry({}), tags: "nope", clatsEpisode: 42 },
    ]);
    expect(loaded[0]!.tags).toEqual(["a", "b"]);
    expect(loaded[0]!.clatsEpisode).toBe("ep-7");
    expect(loaded[1]!.tags).toEqual(["nope"]); // string form sanitizes like comma input
    expect(loaded[1]!.clatsEpisode).toBeUndefined();
  });
  it("CSV gains tags/clats_episode; JSON carries stats + r", () => {
    const rows = [entry({ tags: ["breakout", "gold"], clatsEpisode: "ep-7", note: 'a"b' })];
    const csv = journalToCsv(rows);
    expect(csv.split("\n")[0]).toContain("tags,clats_episode");
    expect(csv).toContain('"breakout;gold"');
    expect(csv).toContain('"ep-7"');
    const parsed = JSON.parse(journalToJson(rows)) as {
      paperOnly: boolean; stats: { total: number };
      entries: { r: number; tags: string[]; clatsEpisode: string }[];
    };
    expect(parsed.paperOnly).toBe(true);
    expect(parsed.stats.total).toBe(1);
    expect(parsed.entries[0]!.r).toBeCloseTo(2);
    expect(parsed.entries[0]!.tags).toEqual(["breakout", "gold"]);
    expect(parsed.entries[0]!.clatsEpisode).toBe("ep-7");
  });
});

describe("v0.34 saved formula library", () => {
  it("validate drops invalid expressions (safe parser), dedupes names", () => {
    const list = validateSavedFormulas([
      { id: "1", name: "Cross", expression: "EMA(close,20)-EMA(close,50)", createdAt: 1 },
      { id: "2", name: "cross", expression: "close", createdAt: 2 },
      { id: "3", name: "Evil", expression: "eval(close)", createdAt: 3 },
      { id: "4", name: "Broken", expression: "EMA(close,", createdAt: 4 },
      { id: "5", name: "", expression: "close", createdAt: 5 },
      "junk",
    ]);
    expect(list.map((f) => f.name)).toEqual(["Cross"]);
  });
  it("upsert saves, replaces by name, refuses invalid/full", () => {
    let list: SavedFormula[] = [];
    list = upsertSavedFormula(list, "My RSI", "RSI(close,14)", "a", 1)!;
    expect(list).toHaveLength(1);
    list = upsertSavedFormula(list, "my rsi", "RSI(close,7)", "b", 2)!;
    expect(list).toHaveLength(1);
    expect(list[0]!.expression).toBe("RSI(close,7)");
    expect(list[0]!.id).toBe("a"); // replace keeps identity
    expect(upsertSavedFormula(list, "Bad", "close;drop()", "c", 3)).toBeNull();
    expect(upsertSavedFormula(list, "  ", "close", "c", 3)).toBeNull();
    const full: SavedFormula[] = Array.from({ length: 50 }, (_, i) => ({
      id: `${i}`, name: `F${i}`, expression: "close", createdAt: i,
    }));
    expect(upsertSavedFormula(full, "New", "close", "z", 9)).toBeNull();
    expect(upsertSavedFormula(full, "F0", "open", "z", 9)).toHaveLength(50);
  });
  it("delete removes by id only", () => {
    const list = validateSavedFormulas([
      { id: "1", name: "A", expression: "close", createdAt: 1 },
      { id: "2", name: "B", expression: "open", createdAt: 2 },
    ]);
    expect(deleteSavedFormula(list, "1").map((f) => f.name)).toEqual(["B"]);
    expect(deleteSavedFormula(list, "nope")).toHaveLength(2);
  });
});
