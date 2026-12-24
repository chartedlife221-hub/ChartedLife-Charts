import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const app = read("../src/App.tsx");
const canvas = read("../src/chart/ChartCanvas.tsx");
const css = read("../src/styles.css");
const sw = read("../public/sw.js");

describe("v0.32.1 audit repairs", () => {
  it("version bumped everywhere current", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.18");
    expect(makeT("ar")("appVersion")).toContain("v0.36.18");
    expect(PWA_VERSION).toBe("v0.36.18");
    expect(sw).toContain('const VERSION = "v0.36.18"');
    expect(read("../../../CHANGELOG.md")).toContain("## v0.32.1");
  });
  it("multi-select sticky: long-press touch+mouse, tap toggles, bar from 1", () => {
    expect(canvas).toContain("multiSelectLongPress(cur.ids, cur.id, id)");
    expect(canvas).toContain('e.pointerType === "touch" || e.pointerType === "mouse"');
    expect(canvas).toContain("pendingToggle");
    expect(canvas).toContain("multiSelectTap(selectionRef.current.ids");
    expect(app).toContain("multiSelectActive={multiSelect}");
    expect(app).toContain("multiSelect && selectedIds.length >= 1");
  });
  it("watch row grid, no duplicate subline, compact controls", () => {
    expect(css).toContain(".watch-row{display:grid");
    expect(css).toContain(".watch-row .search-main>small:not(.proxy-note){display:none}");
    expect(css).toContain(".watch-row .watch-cols{display:flex;flex-direction:column");
    expect(app).toContain('t("moveToListShort")');
  });
  it("alert-from-row sheet, no instant cross", () => {
    expect(app).toContain("quick-alert-sheet");
    // v0.36.18: prefill logic extracted to alerts/quickAlert.ts.
    expect(app).toContain("quickAlertPrefill(sym, s2.label, tick?.price, s2.tickSize ? Number(s2.tickSize) : undefined)");
    expect(app).toContain('quickAlertTargetFor(quickAlert.current, "below", quickAlert.tickSize)');
    expect(read("../src/alerts/quickAlert.ts"))
      .toContain("quickAlertTarget(current, 0.5)");
    expect(app).not.toContain('condition: "cross",\n                            price: tick.price');
    expect(makeT("ar")("alertQuickCreate")).not.toBe(makeT("en")("alertQuickCreate"));
  });
  it("formula full-width textarea", () => {
    expect(app).toContain('<textarea className="formula-input"');
    expect(css).toContain(".ind-row textarea.formula-input{width:100%");
    expect(css).toContain("label.formula-field{flex:1 1 100%");
  });
  it("watchlists single source of truth", () => {
    expect(app).toContain("const watchlist = useMemo(() => activeWatchlistSymbols(watchlists)");
    expect(app).not.toContain("const [watchlist, setWatchlist]");
    expect(app).toContain("toggleSymbolInActive(prev, sym)");
    expect(app).toContain("watchlistsIdentity !== watchlistKey");
  });
  it("Arabic indicator names", () => {
    expect(makeT("ar")("indName_bollinger")).toContain("بولينجر");
    expect(makeT("ar")("indName_formula")).toBe("الصيغة");
    expect(app).toContain("indicatorName(entry.kind, entry.name)");
  });
});
