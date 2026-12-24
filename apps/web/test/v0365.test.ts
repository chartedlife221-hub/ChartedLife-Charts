import {describe,expect,it} from "vitest";
import {readFileSync} from "node:fs";
import {makeT} from "../src/i18n.js";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
describe("v0.36.14 XAUUSD CLATS+Replay owner feed",()=>{
 it("version",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.16");
  expect(makeT("ar")("appVersion")).toContain("v0.36.16");});
 it("connected feed gate owner only",()=>{const app=read("../src/App.tsx");
  expect(app).toContain('const hasConnectedFeed = Boolean(info.pair) || (symbol === "XAUUSD" && xauusdPersonalAccess)');
  expect(app).toContain("showClats && hasConnectedFeed ? analyzeChart");
  expect(app).toContain("if (!hasConnectedFeed || candlesRef.current.length < 20)");
  expect(app).not.toContain("showClats && info.pair");
  expect(app).toContain('a.symbol === "XAUUSD" && symbol === "XAUUSD" && xauusdPersonalAccess');
  expect(app).toContain("currentPrice={!replay && hasConnectedFeed");});
});
