import { describe, expect, it } from "vitest";
import { readFileSync } from "node:fs";
import { makeT } from "../src/i18n.js";
import {
  serverAlertRows, serverAlertUiState, urlBase64ToUint8Array,
} from "../src/alerts/serverAlerts.js";
import {
  buildPushPayload, evaluateServerAlerts,
} from "../../../supabase/functions/evaluate-alerts/evaluator.ts";
import type { PriceAlert } from "@chartedlife/chart-engine";

const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const sw = read("../public/sw.js");
const panel = read("../src/alerts/AlertsPanel.tsx");
const fn = read("../../../supabase/functions/evaluate-alerts/index.ts");
const sql = read("../../../supabase/migrations/202612220001_server_alerts.sql");

const alert = (over: Partial<PriceAlert>): PriceAlert => ({
  id: "a1", symbol: "XAUUSDT", condition: "above", price: 3600,
  state: "active", createdAt: 1, ...over,
});

describe("v0.32.1 server alerts beta setup", () => {
  it("version guards EN/AR", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.15");
    expect(makeT("ar")("appVersion")).toContain("v0.36.15");
  });

  it("flag off is honest coming-soon, never live claim", () => {
    expect(serverAlertUiState({
      enabled: false, signedIn: true, supported: true, ios: false,
      standalone: false, permission: "granted", subscribed: true,
    })).toBe("coming-soon");
    expect(makeT("en")("serverAlertsComingSoon")).toContain("not live yet");
    expect(makeT("ar")("serverAlertsComingSoon")).toContain("غير مفعّل بعد");
  });

  it("ui states: sign-in, ios install, denied fallback, enabled", () => {
    const base = {
      enabled: true, signedIn: true, supported: true, ios: false,
      standalone: false, permission: "default" as const, subscribed: false,
    };
    expect(serverAlertUiState({ ...base, signedIn: false })).toBe("sign-in-required");
    expect(serverAlertUiState({ ...base, ios: true })).toBe("ios-install-first");
    expect(serverAlertUiState({ ...base, permission: "denied" })).toBe("denied");
    expect(serverAlertUiState({ ...base, permission: "granted", subscribed: true })).toBe("enabled");
    expect(serverAlertUiState(base)).toBe("ready-to-enable");
  });

  it("only active above/below non-repeat mirror, cap 10, expiry <=30d", () => {
    const now = Date.now();
    const rows = serverAlertRows([
      alert({ id: "keep" }),
      alert({ id: "rsi", condition: "rsi" }),
      alert({ id: "rep", repeat: true }),
      alert({ id: "paused", state: "paused" }),
      alert({ id: "touch", condition: "touch" }),
      ...Array.from({ length: 12 }, (_, i) => alert({ id: `x${i}`, createdAt: 10 + i })),
    ], now);
    expect(rows).toHaveLength(10);
    expect(rows[0].client_alert_id).toBe("keep");
    expect(Date.parse(rows[0].expires_at) - now).toBeLessThanOrEqual(30 * 86_400_000 + 1000);
  });

  it("vapid key decoding round-trips length", () => {
    expect(urlBase64ToUint8Array("AQID")).toEqual(new Uint8Array([1, 2, 3]));
  });

  it("evaluator arms first, triggers crossing once, expires", () => {
    const mk = (last: number | null) => ({
      id: "1", user_id: "u", symbol: "BTCUSDT", condition: "above" as const,
      threshold: 100, status: "active", last_price: last,
      expires_at: new Date(Date.now() + 86_400_000).toISOString(),
    });
    expect(evaluateServerAlerts([mk(null)], { BTCUSDT: 101 }).triggered).toHaveLength(0);
    const hit = evaluateServerAlerts([mk(99)], { BTCUSDT: 101 });
    expect(hit.triggered).toHaveLength(1);
    expect(hit.triggered[0].dedupeKey).toContain("1:100:above");
    const old = { ...mk(99), expires_at: new Date(Date.now() - 1000).toISOString() };
    expect(evaluateServerAlerts([old], { BTCUSDT: 101 }).expiredIds).toEqual(["1"]);
    expect(buildPushPayload(hit.triggered[0], "en").body).toContain("not guaranteed");
    expect(buildPushPayload(hit.triggered[0], "ar").body).toContain("غير مضمون");
  });

  it("SW push + notificationclick handlers, dedupe tag", () => {
    expect(sw).toContain('addEventListener("push"');
    expect(sw).toContain('addEventListener("notificationclick"');
    expect(sw).toContain("tag: payload.tag");
  });

  it("panel renders every server state, tab-open fallback copy kept", () => {
    for (const s of ["coming-soon", "sign-in-required", "ios-install-first",
      "unsupported", "denied", "ready-to-enable", "enabled"]) {
      expect(panel).toContain(`"${s}"`);
    }
    expect(makeT("en")("alertsIntro")).toContain("open in this browser");
  });

  it("edge fn: secrets from env only, cron auth, once-only flip, caps", () => {
    expect(fn).toContain('env("VAPID_PRIVATE_KEY")');
    expect(fn).toContain("x-cron-secret");
    expect(fn).toContain('.eq("status", "active")');
    expect(fn).toContain("maxPushPerUserPerDay");
    expect(fn).not.toMatch(/VAPID_PRIVATE_KEY\s*=\s*["'][A-Za-z0-9_-]{20,}/);
  });

  it("schema: RLS own rows, cap trigger, unique client id", () => {
    expect(sql).toContain("enable row level security");
    expect(sql).toContain("auth.uid() = user_id");
    expect(sql).toContain("unique (user_id, client_alert_id)");
    expect(sql).toContain("max 10 active per user");
  });
});
