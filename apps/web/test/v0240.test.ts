import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.24.0 desktop batch wiring", () => {
  it("layouts persisted, synced additively, exported, cap honest", () => {
    expect(app).toContain('loadStored("chartedlife.layouts")');
    expect(app).toContain("validateLayouts(st.layouts)");
    expect(app).toContain("layouts: cur.layouts");
    expect(app).toContain("layouts, activeLayoutId,");
    expect(app).toContain("MAX_LAYOUTS");
    expect(makeT("en")("layoutsNote")).toContain("20");
    expect(makeT("en")("layoutsNote")).toContain("never deleted");
    expect(makeT("ar")("layouts")).not.toBe(makeT("en")("layouts"));
  });
  it("split second pane independent feed + per-symbol drawings", () => {
    expect(app).toContain("splitActive");
    expect(app).toContain("fetchKlines(info2.pair, interval2)");
    expect(app).toContain("loadDrawings(symbol2)");
    expect(app).toContain('key={`split-${symbol2}-${interval2}-${importNonce}`}');
    expect(css).toContain(".chart-split.split-on");
    expect(css).toContain("@media (max-width:899px)");
  });
  it("shortcuts via engine mapping + help overlay EN/AR", () => {
    expect(app).toContain("shortcutAction({");
    expect(app).toContain("targetEditable");
    expect(app).toContain('t("shortcuts")');
    expect(makeT("en")("shortcutsNote")).toContain("never fire while you type");
    expect(makeT("ar")("scSearch")).not.toBe(makeT("en")("scSearch"));
  });
  it("snapshot copy/download/share + layout footer", () => {
    expect(app).toContain('shareChartImage("copy")');
    expect(app).toContain('shareChartImage("download")');
    expect(app).toContain("ClipboardItem");
    expect(app).toContain("layoutName: activeLayout.name");
    expect(makeT("ar")("copyImage")).not.toBe(makeT("en")("copyImage"));
  });
  it("watchlist sections/sort/sparkline/dock, cap stated", () => {
    expect(app).toContain("groupWatchRows(sortWatchRows(");
    expect(app).toContain("sparklinePoints(sparks[sym])");
    expect(app).toContain('fetchKlines(pair, "1h", { limit: 24 })');
    expect(app).toContain("watchlist-drawer docked");
    expect(makeT("en")("watchCapNote")).toContain("50");
    expect(makeT("en")("watchCapNote")).toContain("hourly closes");
  });
  it("version v0.24.0 EN/AR + docs, no unlimited claim", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.14");
    expect(makeT("ar")("appVersion")).toContain("v0.36.14");
    expect(readme).toContain("v0.36.14 beta");
    expect(changelog).toContain("## v0.24.0");
    expect(makeT("en")("layoutsNote").toLowerCase()).not.toContain("unlimited");
  });
});
