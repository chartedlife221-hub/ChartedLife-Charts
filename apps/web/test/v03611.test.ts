import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
const read=(r:string)=>readFileSync(new URL(r,import.meta.url),"utf8");
describe("v0.36.13 phone quick-start + watchlist footer",()=>{
 it("version everywhere",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.13");expect(makeT("ar")("appVersion")).toContain("v0.36.13");expect(PWA_VERSION).toBe("v0.36.13");expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.13"');expect(read("../../../README.md")).toContain("v0.36.13 beta");expect(read("../../../CHANGELOG.md")).toContain("## v0.36.13");});
 it("quick-start inside measured top-stack, before its close",()=>{
   const app=read("../src/App.tsx");
   const stack=app.indexOf('className="top-stack"');
   const hint=app.indexOf('className="first-run-hint"');
   const profile=app.indexOf("{profileOpen && (");
   expect(stack).toBeGreaterThan(-1); expect(hint).toBeGreaterThan(stack);
   // top-stack closes after the hint and before the profile panel
   const close=app.indexOf("\n      </div>\n      {profileOpen && (");
   expect(close).toBeGreaterThan(hint); expect(profile).toBeGreaterThan(close);
 });
 it("phone reserves two rows, labels never nowrap-truncated",()=>{
   const css=read("../src/styles.css");
   const tail=css.slice(css.lastIndexOf("v0.36.13 phone layout reserve"));
   expect(tail).toContain("flex-wrap:wrap");
   expect(tail).toContain(".first-run-hint .hint-chip:nth-child(3){flex:1 1 60%}");
   expect(tail).toContain("white-space:normal");
   expect(tail).not.toContain("overflow-x:auto");
 });
 it("watchlist Add/Import in static footer zone, panel full-height",()=>{
   const app=read("../src/App.tsx");
   const foot=app.indexOf('className="watchlist-footer"');
   const add=app.indexOf('className="option watchlist-add"');
   expect(foot).toBeGreaterThan(-1); expect(add).toBeGreaterThan(foot);
   const css=read("../src/styles.css");
   const tail=css.slice(css.lastIndexOf("v0.36.13 phone layout reserve"));
   expect(tail).toContain(".watchlist-footer{position:static;display:flex");
   expect(tail).toContain(".watchlist-panel .watchlist-footer{position:static;flex:none");
   expect(tail).not.toContain("position:sticky");
   expect(tail).toContain("env(safe-area-inset-bottom)");
   expect(tail).toContain(".watchlist-panel{height:100dvh");
   expect(tail).toContain(".watch-scroll{flex:1 1 auto;min-height:0;overflow-y:auto");
 });
});
