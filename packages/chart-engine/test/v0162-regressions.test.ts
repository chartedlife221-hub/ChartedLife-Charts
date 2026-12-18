import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";

const web = (p: string) =>
  readFileSync(new URL(`../../../apps/web/src/${p}`, import.meta.url), "utf8");

describe("v0.16.2 targeted live-audit regressions", () => {
  it("pill row and footer keep outer borders inside the phone viewport", () => {
    const css = web("styles.css");
    expect(css).toContain(".control-bar{right:12px;left:62px;max-width:calc(100dvw - 74px)");
    expect(css).toContain("footer{padding-inline:10px;box-sizing:border-box}");
  });

  it("Ask pill keeps the hamza string and vertical room to render it", () => {
    expect(web("i18n.ts")).toContain('askClats: "اسأل CLATS"');
    expect(web("i18n.ts")).toContain('askPlaceholder: "اسأل:');
    expect(web("styles.css")).toContain('[dir="rtl"] .pill{line-height:1.7;padding-top:2px;padding-bottom:2px;overflow:visible}');
    // v0.16.3: dedicated Arabic fonts first so أ renders with hamza
    expect(web("styles.css")).toContain('font-family:"Noto Naskh Arabic","Noto Sans Arabic",system-ui');
    // v0.16.4: lighter/larger Arabic pill so hamza is not merged
    expect(web("styles.css")).toContain('[dir="rtl"] .pill{font-weight:500;font-size:15px}');
  });

  it("replay Pulse renders the FX/honesty row, not price only", () => {
    const app = web("App.tsx");
    // pulseFx rendered in both replay and normal Pulse sections
    expect(app.match(/\{pulseFx\}/g)?.length).toBe(2);
    expect(app).toContain('className="pulse-strip pulse-replay"');
    expect(web("styles.css")).toContain(".pulse-replay .pulse-fx{flex:1 1 100%}");
  });

  it("legal English body is LTR inside Arabic pages", () => {
    expect(web("styles.css")).toContain(
      ".legal-body p{direction:ltr;text-align:left;unicode-bidi:isolate}",
    );
  });
});
