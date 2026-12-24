import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
const read=(r:string)=>readFileSync(new URL(r,import.meta.url),"utf8");
describe("v0.36.13 quick-start overlap",()=>{
 it("version everywhere",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.13");expect(makeT("ar")("appVersion")).toContain("v0.36.13");expect(PWA_VERSION).toBe("v0.36.13");expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.13"');expect(read("../../../README.md")).toContain("v0.36.13 beta");expect(read("../../../CHANGELOG.md")).toContain("## v0.36.13");});
 it("in-flow strip, not fixed overlay",()=>{const css=read("../src/styles.css");const tail=css.slice(css.lastIndexOf("v0.36.13 quick-start"));expect(tail).toContain(".first-run-hint{position:static");expect(tail).not.toContain("position:fixed");expect(tail).toContain("max-width:calc(100dvw - 24px)");});
 it("hidden while watchlist/panels/dialogs open",()=>{const app=read("../src/App.tsx");for(const gate of ["!watchlistOpen","!profileOpen","!openPanel","!alertsOpen","!shareOpen","!searchOpen","!askOpen","!dockTab","!legalDoc"])expect(app).toContain(gate);});
});
