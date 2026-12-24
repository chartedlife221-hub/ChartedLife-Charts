import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";

const app = readFileSync(new URL("../src/App.tsx", import.meta.url), "utf8");
const css = readFileSync(new URL("../src/styles.css", import.meta.url), "utf8");
const readme = readFileSync(new URL("../../../README.md", import.meta.url), "utf8");
const changelog = readFileSync(new URL("../../../CHANGELOG.md", import.meta.url), "utf8");

describe("v0.24.2 close-button + Arabic header fix", () => {
  it("every header-row close is in-flow, never absolute over text", () => {
    expect(css).toContain(".drawer-head .drawer-close{");
    expect(css).toContain("position:static;inset:auto;flex:0 0 44px;margin-inline-start:auto");
    expect(css).toContain(".drawer-head>strong{flex:1 1 auto;min-width:0");
    expect(css).toContain(".layout-panel .drawer-head,.help-panel .drawer-head{padding-inline-end:0}");
    expect(css).toContain(".panel-head .panel-close{flex:0 0 44px;margin-inline-start:auto}");
    // The in-flow rule must come after the profile absolute rule.
    expect(css.lastIndexOf(".drawer-head .drawer-close"))
      .toBeGreaterThan(css.lastIndexOf(".profile-panel .drawer-close"));
  });
  it("all drawer-head panels use the shared close class", () => {
    // layouts, shortcuts, share, watchlist in App; alerts panel too.
    expect(app.match(/icon-btn drawer-close/g)?.length).toBeGreaterThanOrEqual(5);
    expect(app).toContain('className="profile-panel layout-panel"');
    expect(app).toContain('className="profile-panel help-panel"');
    expect(app).toContain('className="share-panel"');
  });
  it("Esc closes the share menu", () => {
    // v0.29.2: Esc closes topmost layer; share is its own case.
    expect(app).toContain('case "share": setShareOpen(false); return;');
  });
  it("compact header: brand hidden, five-control grid, LTR symbol", () => {
    expect(css).toContain("header{grid-template-columns:minmax(0,1fr) 44px 44px 44px max-content}");
    expect(css).toContain("header .brand-mark{display:none}");
    expect(css).toContain("direction:ltr;unicode-bidi:isolate;max-width:100%");
    expect(app).toContain('<strong dir="ltr">{info.label}');
  });
  it("docked GOLD subtitle ellipsizes before remove button", () => {
    expect(css).toContain(".watchlist-drawer.docked .watch-row .search-main{overflow:clip}");
    expect(css).toContain(
      ".watchlist-drawer.docked .watch-row .search-main small{\n  display:block;max-width:100%;white-space:nowrap;\n  overflow:hidden;text-overflow:ellipsis}",
    );
  });
  it("version v0.24.2 EN/AR + docs", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.16");
    expect(makeT("ar")("appVersion")).toContain("v0.36.16");
    expect(readme).toContain("v0.36.16 beta");
    expect(changelog).toContain("## v0.24.2");
  });
});
