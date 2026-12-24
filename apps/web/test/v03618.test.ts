import {describe,it,expect} from "vitest";import {readFileSync} from "node:fs";
import {formatAlertTarget,quickAlertPrefill} from "../src/alerts/quickAlert";
const css=readFileSync(new URL("../src/styles.css",import.meta.url),"utf8");
describe("v0.36.18",()=>{it("version",()=>{expect(css).toContain("v0.36.18")});
it("percent reserve",()=>{expect(css).toContain(".watch-row .watch-chg{min-width:62px");expect(css).toContain(".app.dock-open .watch-row .watch-vol{display:none}")});
it("formatted prefill",()=>{expect(formatAlertTarget(48366.127499999995,0.01)).toBe("48366.13");expect(quickAlertPrefill("BTCUSDT","BTC",48113.123456,0.01)?.target).not.toMatch(/\d{6,}/)});});
