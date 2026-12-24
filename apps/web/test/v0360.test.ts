import { describe, expect, it, vi } from "vitest";
import { readFileSync } from "node:fs";
import {
  canAccessXauusdPersonal, fetchXauusdHistory, fetchXauusdQuote,
  isAllowlistedOwner, parseOwnerAllowlist, pollXauusdQuote, xauusdUiState,
} from "../src/feed/sifting.js";
import { makeT } from "../src/i18n.js";
const read = (p: string) => readFileSync(new URL(p, import.meta.url), "utf8");
const cfg = { personalFlag: true, proxyUrl: "https://proxy.example/sifting-xauusd", allowlist: "owner-id-1, Owner@Example.com" };
const owner = { id: "owner-id-1", email: "someone@example.com" };
const ownerByEmail = { id: "other-id", email: "owner@example.com" };
const stranger = { id: "stranger-id", email: "stranger@example.com" };
const okFetcher = (payload: unknown) =>
  vi.fn(async () => ({ ok: true, status: 200, json: async () => payload })) as unknown as typeof fetch;

describe("v0.36.14 XAUUSD spot personal-use only", () => {
  it("version everywhere", () => {
    expect(makeT("en")("appVersion")).toContain("v0.36.17");
    expect(makeT("ar")("appVersion")).toContain("v0.36.17");
    expect(read("../../../CHANGELOG.md")).toContain("## v0.36.17");
    expect(read("../../../README.md")).toContain("v0.36.17 beta");
  });
  it("allowlist parse + identity match (id or email, case-insensitive)", () => {
    expect(parseOwnerAllowlist(" a, B ;c ")).toEqual(new Set(["a", "b", "c"]));
    expect(isAllowlistedOwner(owner, cfg.allowlist)).toBe(true);
    expect(isAllowlistedOwner(ownerByEmail, cfg.allowlist)).toBe(true);
    expect(isAllowlistedOwner(stranger, cfg.allowlist)).toBe(false);
    expect(isAllowlistedOwner(null, cfg.allowlist)).toBe(false);
    expect(isAllowlistedOwner(owner, "")).toBe(false);
  });
  it("gate denial: guest, non-owner, flag off, no proxy, empty allowlist", () => {
    expect(canAccessXauusdPersonal(null, cfg)).toBe(false);
    expect(canAccessXauusdPersonal(stranger, cfg)).toBe(false);
    expect(canAccessXauusdPersonal(owner, { ...cfg, personalFlag: false })).toBe(false);
    expect(canAccessXauusdPersonal(owner, { ...cfg, proxyUrl: "" })).toBe(false);
    expect(canAccessXauusdPersonal(owner, { ...cfg, allowlist: "" })).toBe(false);
    expect(xauusdUiState(stranger, cfg)).toBe("setup-required");
    expect(xauusdUiState(null)).toBe("setup-required"); // defaults: flag off
  });
  it("gate allow: signed-in owner + flag + proxy", () => {
    expect(canAccessXauusdPersonal(owner, cfg)).toBe(true);
    expect(canAccessXauusdPersonal(ownerByEmail, cfg)).toBe(true);
    expect(xauusdUiState(owner, cfg)).toBe("personal-ready");
  });
  it("mocked fetch denial: no network call for guest/non-owner/no-token", async () => {
    const fetcher = okFetcher({ data: [] });
    await expect(fetchXauusdHistory("15m", { user: null, accessToken: "t", fetcher, config: cfg }))
      .rejects.toThrow("setup required");
    await expect(fetchXauusdQuote({ user: stranger, accessToken: "t", fetcher, config: cfg }))
      .rejects.toThrow("setup required");
    await expect(fetchXauusdQuote({ user: owner, accessToken: null, fetcher, config: cfg }))
      .rejects.toThrow("setup required");
    expect(fetcher).not.toHaveBeenCalled();
    const stop = pollXauusdQuote(() => {}, { user: stranger, accessToken: "t", fetcher, config: cfg });
    stop();
    expect(fetcher).not.toHaveBeenCalled();
  });
  it("mocked fetch allow: owner token sent to proxy only, data parsed", async () => {
    const fetcher = okFetcher({ symbol: "XAUUSD", tf: "M15", candles: [{ t: 1000, o: 1, h: 2, l: 0.5, c: 1.5, v: 3 }] });
    const bars = await fetchXauusdHistory("15m", { user: owner, accessToken: "jwt-123", fetcher, config: cfg });
    expect(bars).toHaveLength(1);
    expect(bars[0]!.close).toBe(1.5);
    const [url, init] = (fetcher as unknown as ReturnType<typeof vi.fn>).mock.calls[0];
    expect(String(url)).toContain("proxy.example/sifting-xauusd/candles?tf=M15&limit=1000");
    expect(String(url)).not.toContain("api.sifting.io");
    expect(init.headers.Authorization).toBe("Bearer jwt-123");
    const qFetcher = okFetcher({ symbol: "XAUUSD", bid: 3600, ask: 3602, mid: 3601, ts: 1700000000000 });
    await expect(fetchXauusdQuote({ user: ownerByEmail, accessToken: "jwt-9", fetcher: qFetcher, config: cfg }))
      .resolves.toMatchObject({ price: 3601 });
  });
  it("proxy verifies JWT + allowlist secret before data, key server-side", () => {
    const edge = read("../../../supabase/functions/sifting-xauusd/index.ts");
    expect(edge).toContain("SIFTING_PERSONAL_USE_CONFIRMED");
    expect(edge).not.toContain("SIFTING_DISPLAY_RIGHTS_CONFIRMED");
    expect(edge).toContain("/auth/v1/user");
    expect(edge).toContain("XAUUSD_OWNER_ALLOWLIST");
    expect(edge).toContain("SIFTING_API_KEY");
    expect(edge).toContain("setup_required");
    expect(edge).toContain("forbidden");
    expect(edge).toContain("x-cache");
    expect(edge).toContain("rate_limited");
    // Auth gates precede cache/upstream in source order.
    expect(edge.indexOf("verifySupabaseJwt(req)")).toBeLessThan(edge.indexOf("cache.get"));
    expect(edge.indexOf("isAllowlistedOwner(user)")).toBeLessThan(edge.indexOf("api.sifting.io"));
    const client = read("../src/feed/sifting.ts");
    expect(client).not.toContain("SIFTING_API_KEY");
    expect(client).not.toContain("api.sifting.io");
    expect(client).toContain("VITE_XAUUSD_PERSONAL_ENABLED");
    expect(client).toContain("VITE_XAUUSD_OWNER_ALLOWLIST");
  });
  it("UI personal-use labels EN/AR, GOLD perp unchanged", () => {
    expect(makeT("en")("xauusdPersonal")).toContain("Personal use only — not public display");
    expect(makeT("en")("xauusdPersonalLive")).toContain("Personal use only");
    expect(makeT("ar")("xauusdPersonal")).toContain("استخدام شخصي فقط");
    expect(makeT("en")("xauusdSetup")).toContain("setup required");
    expect(makeT("en")("trustXauusd")).toContain("personal use only");
    expect(makeT("en")("noteGoldPerp")).toContain("not spot XAUUSD");
    const app = read("../src/App.tsx");
    expect(app).toContain("canAccessXauusdPersonal(cloudUser)");
    expect(app).toContain('t(xauusdPersonalAccess ? "xauusdPersonal" : "xauusdSetup")');
    expect(app).toContain("accessToken: cloudAccessTokenRef.current, user: cloudIdentity");
  });
});
