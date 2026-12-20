import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// v0.20.0 comprehensive audit fix pack + ideas 1-4 guards.
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const i18n = readFileSync(new URL("../src/i18n.ts", import.meta.url), "utf8");
const canvas = readFileSync(new URL("../src/chart/ChartCanvas.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const tail = css.slice(css.lastIndexOf("v0.20.0 comprehensive"));

describe("v0.20.0 audit fixes", () => {
  it("brand visible on phone, only price line hidden", () => {
    expect(tail).toContain("span:not(.brand-mark){display:none}");
    expect(tail).toContain(".brand-mark{display:block");
  });
  it("44px targets + footer + rail distribution", () => {
    expect(tail).toContain(".fav-star{min-width:44px;min-height:44px");
    expect(tail).toContain("footer .footer-link{min-height:44px");
    expect(tail).toContain(".tool-rail{justify-content:space-evenly");
  });
  it("text anchored exact (v0.20.3 supersedes clamp), EMA clip, tag inset", () => {
    expect(canvas).not.toContain("clampLabelX(A.x, w, g.plotW)");
    expect(canvas).toContain("ctx.rect(0, 0, g.plotW, g.priceH); ctx.clip()");
    expect(canvas).toContain("axisTagRect(g.plotW, g.axisW)");
    expect(canvas).toContain('t("volume")');
  });
  it("ideas wired: alert here, sessions, distance, search recents/aliases", () => {
    expect(app).toContain("createLevelAlert");
    expect(app).toContain("onAlertHere");
    expect(app).toContain("sessionStatus(minuteNow)");
    expect(app).toContain("nearestLevel(last.close, levelRefs)");
    expect(app).toContain("resolveSearchAlias(query)");
    expect(app).toContain("recentSymbols");
    expect(canvas).toContain("sessionBandsForRange");
  });
  it("Sentinel: trendline alert follows line (v0.23); CLATS mark snapshot disclosed", () => {
    expect(app).toContain("trendlineValueAt(selected.a, selected.b, Date.now())");
    expect(app).toContain("trendlinePriceAtTime(selectedMark.a, selectedMark.b, last.time)");
    expect(app).toContain("nearestZoneEdge(selected.a.price, selected.b.price, last.close)");
    expect(app).toContain('t("alertMeHerePrice"');
    expect(app).toContain('t("alertTrendlineNote"');
    expect(app).toContain('t("alertEdgeNote"');
    expect(i18n).toContain("Static snapshot");
    expect(i18n).toContain("لقطة ثابتة");
  });
  it("Sentinel: session weekday/holiday disclosure EN/AR, profile + Pulse title", () => {
    expect(i18n).toContain("Weekdays only — public holidays not included");
    expect(i18n).toContain("أيام الأسبوع فقط — لا تشمل العطلات الرسمية");
    expect(app).toContain('className="option-sub">{t("sessionsNote")}');
    expect(app).toContain('title={`${t("sessionsToggle")} — ${t("sessionsNote")}`}');
  });
  it("Sentinel non-blocking: at wording, chip truncation, alert dedupe", () => {
    expect(app).toContain('nearest.direction === "at"');
    expect(app).toContain('t("atLevel")');
    expect(css).toContain(".pulse-distance-label{overflow:hidden;text-overflow:ellipsis");
    expect(app).toContain('t("alertDuplicate"');
  });
});
