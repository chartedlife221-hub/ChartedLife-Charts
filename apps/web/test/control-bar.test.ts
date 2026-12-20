import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

// Regression guard v0.19.6 (Founder-directed): no CLATS pill and no
// Draw style pill in the control bar; CLATS opens from profile menu;
// share panel layered/capped so pills cannot overlap it on phone.
const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");

describe("control bar / CLATS placement guard", () => {
  it("control bar has timeframe + indicators only, no CLATS/Draw style pill", () => {
    const bar = app.slice(app.indexOf('className="control-bar"'));
    const pills = bar.slice(0, bar.indexOf('className="panel panel-timeframe"'));
    expect(pills).toContain('togglePanel("timeframe")');
    expect(pills).toContain('togglePanel("indicators")');
    expect(pills).not.toContain("CLATS");
    expect(pills).not.toContain('t("drawStyle")');
    expect(app).not.toContain('togglePanel("style")');
    expect(app).not.toContain("panel-style");
    expect(app).not.toContain("pill-clats");
  });

  it("CLATS row in profile menu opens existing CLATS panel", () => {
    const profile = app.slice(app.indexOf('className="profile-panel"'));
    const row = profile.slice(0, profile.indexOf('setOpenPanel("plan")'));
    expect(row).toContain("profile-clats");
    expect(row).toContain('t("clatsPremium")');
    expect(row).toContain('t("betaFree")');
    expect(row).toContain("active-dot");
    expect(row).toContain('setProfileOpen(false); if (wideViewport) openDock("clats"); else setOpenPanel("clats")');
    // Panel itself (on/off + Ask) and share-link clats=1 path kept.
    expect(app).toContain('{openPanel === "clats" && (');
    expect(app).toContain('t("askClats")');
    expect(app).toContain("clats: showClats");
  });

  it("share panel layered above control bar and phone width-capped", () => {
    const tail = css.slice(css.lastIndexOf("v0.19.6: CLATS lives in profile"));
    expect(tail).toContain(".share-panel{z-index:85}");
    expect(tail).toContain("max-width:calc(100dvw - 140px)");
    expect(tail).toContain(".profile-panel .profile-clats{");
  });
});
