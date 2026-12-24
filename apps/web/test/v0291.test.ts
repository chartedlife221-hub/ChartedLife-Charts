import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const canvas = readFileSync(
  new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(
  new URL("../../../CHANGELOG.md", import.meta.url), "utf8");
const v0291 = css.slice(css.indexOf("v0.29.1 crosshair"));

describe("v0.29.2 crosshair + import entry wiring", () => {
  it("version v0.29.2 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(readme).toContain("v0.36.17 beta");
    expect(changelog).toContain("## v0.29.2");
  });

  it("sync defaults on, toggle visible in top bar + grid menu", () => {
    expect(app).toContain(
      "resolveSyncCrosshair(loadStored(\"chartedlife.syncCrosshair\"))");
    expect(app).toContain("resolveSyncCrosshair(st.grid.syncCrosshair)");
    expect(app).toContain("resolveSyncCrosshair(layout.syncCrosshair)");
    expect(app).toContain("toggleSyncCrosshair");
    expect(app).toContain('aria-label={t("syncCrosshair")}');
    expect(app).not.toContain('loadStored("chartedlife.syncCrosshair") === true');
    // Gold dashed synced line + clear-on-leave in canvas.
    expect(canvas).toContain("syncCrosshairTime != null");
    expect(canvas).toContain("onPointerLeave={() => setHover(null)}");
  });

  it("grid menu 1/2/4, no blind cycle; back-to-1 keeps active pane", () => {
    expect(app).toContain("gridMenuOpen");
    expect(app).toContain('role="menuitemradio"');
    expect(app).toContain("choosePaneCountUser(count)");
    expect(app).not.toContain("paneCount === 1 ? 2");
    expect(app).toContain("gridPanesAll[activePane - 1]");
    expect(v0291).toContain(".grid-menu{");
    expect(v0291).toContain(".pane-active::after");
  });

  it("import entry in watch panel, Cancel, context label, already flags", () => {
    expect(app).toContain("watchlist-import");
    expect(app).toContain("import-cancel");
    expect(app).toContain("splitAlreadyWatched(");
    expect(app).toContain('t("importApplyWatchlist"');
    expect(app).toContain('t("importAlreadyWatched"');
    expect(makeT("en")("importApplyWatchlist", { n: 2 }))
      .toBe("Add 2 to watchlist");
    expect(makeT("ar")("importAlreadyWatched", { list: "BTCUSDT" }))
      .toContain("BTCUSDT");
    expect(makeT("en")("cancel")).toBe("Cancel");
    expect(makeT("ar")("cancel")).toBe("إلغاء");
  });

  it("no stale candles under new header; Esc topmost first", () => {
    expect(app).toContain("feed.key === feedKey ? feed.candles : []");
    expect(app).toContain("candles2For ===");
    expect(app).toContain("pane-loading");
    expect(app).toContain("escapeTopLayer({");
    expect(app).toContain('case "help": setHelpOpen(false); return;');
  });
});
