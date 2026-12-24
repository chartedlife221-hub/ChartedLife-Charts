import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");

describe("v0.36.14 guards", () => {
  it("version everywhere", () => {
    expect(read("../src/i18n.ts")).toContain("v0.36.14");
    expect(read("../src/pwa.ts")).toContain('PWA_VERSION = "v0.36.14"');
    expect(read("../public/sw.js")).toContain('VERSION = "v0.36.14"');
    expect(read("../../../README.md")).toContain("v0.36.14 beta");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.14");
  });
  it("screener RSI portrait: fixed layout, column shares, nowrap numerics", () => {
    const css = read("../src/styles.css");
    expect(css).toContain(".screener-table{table-layout:fixed}");
    expect(css).toContain(".screener-cell-rsi");
    expect(css).toMatch(/screener-cell-rsi\{[^}]*white-space:nowrap/);
    expect(css).toContain("td:nth-child(5){width:14%}");
  });
  it("calendar/news lite wired, honest labels EN/AR, no fetch/scrape", () => {
    const app = read("../src/App.tsx");
    const panel = read("../src/calendar/CalendarPanel.tsx");
    const i18n = read("../src/i18n.ts");
    expect(app).toContain("CalendarPanel");
    expect(app).toContain('setCalendarOpen(true)');
    expect(panel).toContain("upcomingMacroEvents");
    expect(panel).toContain("OFFICIAL_MACRO_LINKS");
    expect(panel).not.toContain("fetch(");
    expect(panel).toContain("not live");
    expect(panel).toContain("ليست حية");
    expect(i18n).toContain("trustCalendar");
    expect(read("../src/legal/LegalPanel.tsx")).toContain('t("trustCalendar")');
  });
  it("journal depth + formula library wired incl. sync settings", () => {
    const app = read("../src/App.tsx");
    expect(app).toContain("journalStats(journal)");
    expect(app).toContain("journalToJson(journal)");
    expect(app).toContain("sanitizeJournalTags(journalTagsDraft)");
    expect(app).toContain("clatsEpisode");
    expect(app).toContain("upsertSavedFormula");
    expect(app).toContain("deleteSavedFormula");
    expect(app).toContain("chartedlife.savedFormulas");
    expect(app).toContain("savedFormulas: cur.savedFormulas");
    expect(app).toContain("validateSavedFormulas(st.savedFormulas)");
  });
  it("feed untouched markers: GOLD perp labelling intact", () => {
    const feed = read("../src/feed/binance.ts");
    expect(feed).toContain("XAUUSDT");
  });
});
