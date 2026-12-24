import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { selectAnchoredLabels } from "@chartedlife/chart-engine";
import { makeT } from "../src/i18n.js";
import { PWA_VERSION } from "../src/pwa.js";
const read=(p:string)=>readFileSync(new URL(p,import.meta.url),"utf8");
describe("v0.36.14 CLATS labels anchored, no pinning",()=>{
 it("version everywhere",()=>{expect(makeT("en")("appVersion")).toContain("v0.36.18");expect(makeT("ar")("appVersion")).toContain("v0.36.18");expect(PWA_VERSION).toBe("v0.36.18");expect(read("../public/sw.js")).toContain('const VERSION = "v0.36.18"');expect(read("../../../README.md")).toContain("v0.36.18 beta");expect(read("../../../CHANGELOG.md")).toContain("## v0.36.18");});
 it("pan simulation: label x/y move exactly with origin, both axes",()=>{
  const opts={visibleTop:0,visibleBottom:600,visibleLeft:54,visibleRight:1440};
  const base={id:"r",x:406,y:196,width:110,height:12,priority:3}; // origin 400 +6, line y 200 -4
  const before=selectAnchoredLabels([base],opts);
  expect(before.placed[0]).toMatchObject({x:406,y:196,moved:0});
  // Pan chart left 150px and down 40px: origin candle moves same.
  const panned=selectAnchoredLabels([{...base,x:406-150,y:196+40}],opts);
  expect(panned.placed[0]).toMatchObject({x:256,y:236,moved:0});
  // Zoom: origin scales away from centre; label follows exactly.
  const zoomed=selectAnchoredLabels([{...base,x:406*1.8,y:196*1.5}],opts);
  expect(zoomed.placed[0]!.x).toBeCloseTo(406*1.8);
  expect(zoomed.placed[0]!.y).toBeCloseTo(196*1.5);
 });
 it("off-screen origin hides, never pins to left edge",()=>{
  const opts={visibleTop:0,visibleBottom:600,visibleLeft:54,visibleRight:390};
  for(const x of [-4000,-120,10,53]){
   const sel=selectAnchoredLabels([{id:"r",x,y:196,width:110,height:12,priority:3}],opts);
   expect(sel.placed).toHaveLength(0); expect(sel.excludedIds).toContain("r");
  }
  const right=selectAnchoredLabels([{id:"r",x:380,y:196,width:110,height:12,priority:3}],opts);
  expect(right.placed).toHaveLength(0);
  const above=selectAnchoredLabels([{id:"r",x:200,y:-20,width:110,height:12,priority:3}],opts);
  expect(above.placed).toHaveLength(0);
 });
 it("canvas queues raw origin anchors, clamp deleted",()=>{
  const c=read("../src/chart/ChartCanvas.tsx");
  expect(c).not.toContain("clatsLabelX");
  expect(c).toContain("text: label, x: A.x + 6, y: A.y - 4");
  expect(c).toContain("Math.min(A.x, B.x) + 4 : A.x + 4");
  expect(c).toContain("text: clatsLabel, x: rawLx");
  const labels=read("../../../packages/chart-engine/src/labels.ts");
  expect(labels).not.toContain("clatsLabelX");
 });
});
