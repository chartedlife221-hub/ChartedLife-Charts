/**
 * v0.31.0 server alerts (beta setup) — client side.
 *
 * Feature-flagged OFF until VITE_VAPID_PUBLIC_KEY is configured at
 * build time. While the flag is off the UI says "coming in beta
 * setup" and tab-open alerts are the only alerts — this module never
 * claims live server delivery. The private VAPID key lives ONLY in
 * Supabase Edge Function secrets; it must never reach this bundle.
 */
import type { PriceAlert } from "@chartedlife/chart-engine";
import { supabase } from "../auth/supabase.js";

export const SERVER_ALERT_CAPS = {
  maxActivePerUser: 10,
  maxPushPerUserPerDay: 20,
  alertMaxAgeDays: 30,
} as const;

/** Public VAPID key (safe to ship) or "" when the flag is off. */
export const VAPID_PUBLIC_KEY: string =
  (import.meta.env.VITE_VAPID_PUBLIC_KEY as string | undefined)?.trim() ?? "";

export const serverAlertsEnabled = VAPID_PUBLIC_KEY.length > 0;

export type ServerAlertUiState =
  | "coming-soon"        // flag off — honest beta-setup label
  | "sign-in-required"   // flag on, guest
  | "unsupported"        // no PushManager / Notification
  | "ios-install-first"  // iPhone browser tab, not Home Screen app
  | "denied"             // permission denied — tab-open fallback
  | "ready-to-enable"    // can opt in
  | "enabled";           // subscribed

export function serverAlertUiState(args: {
  enabled: boolean;
  signedIn: boolean;
  supported: boolean;
  ios: boolean;
  standalone: boolean;
  permission: NotificationPermission | "unsupported";
  subscribed: boolean;
}): ServerAlertUiState {
  if (!args.enabled) return "coming-soon";
  if (!args.signedIn) return "sign-in-required";
  if (args.ios && !args.standalone) return "ios-install-first";
  if (!args.supported || args.permission === "unsupported") return "unsupported";
  if (args.permission === "denied") return "denied";
  if (args.subscribed && args.permission === "granted") return "enabled";
  return "ready-to-enable";
}

/** VAPID public key (base64url) -> Uint8Array for pushManager.subscribe. */
export function urlBase64ToUint8Array(base64Url: string): Uint8Array {
  const padding = "=".repeat((4 - (base64Url.length % 4)) % 4);
  const base64 = (base64Url + padding).replace(/-/g, "+").replace(/_/g, "/");
  const raw = atob(base64);
  const out = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
  return out;
}

export interface ServerAlertRow {
  client_alert_id: string;
  symbol: string;
  condition: "above" | "below";
  threshold: number;
  expires_at: string;
}

/**
 * Which local alerts mirror to the server: active, non-repeat
 * above/below only (touch/cross/pct/trendline/rsi stay tab-open —
 * the server evaluator checks price crossing about every minute).
 * Capped at 10 active per user, soonest expiry bounded to 30 days.
 */
export function serverAlertRows(alerts: readonly PriceAlert[], now = Date.now()): ServerAlertRow[] {
  const maxExpiry = now + SERVER_ALERT_CAPS.alertMaxAgeDays * 86_400_000;
  return alerts
    .filter((a) => a.state === "active" && !a.repeat
      && (a.condition === "above" || a.condition === "below")
      && /^[A-Z0-9]{2,20}USDT?$/.test(a.symbol)
      && Number.isFinite(a.price) && a.price > 0
      && (a.expiresAt === undefined || a.expiresAt > now))
    .sort((a, b) => a.createdAt - b.createdAt)
    .slice(0, SERVER_ALERT_CAPS.maxActivePerUser)
    .map((a) => ({
      client_alert_id: a.id,
      symbol: a.symbol,
      condition: a.condition as "above" | "below",
      threshold: a.price,
      expires_at: new Date(Math.min(a.expiresAt ?? maxExpiry, maxExpiry)).toISOString(),
    }));
}

export function pushSupported(): boolean {
  return "serviceWorker" in navigator && "PushManager" in window && "Notification" in window;
}

async function currentSubscription(): Promise<PushSubscription | null> {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.ready;
  return reg.pushManager.getSubscription();
}

export async function isPushSubscribed(): Promise<boolean> {
  try { return (await currentSubscription()) !== null; } catch { return false; }
}

/** Opt in: permission -> subscribe -> store subscription (RLS own row). */
export async function enableServerAlerts(userId: string, locale: string): Promise<string | null> {
  if (!serverAlertsEnabled) return "disabled";
  if (!pushSupported()) return "unsupported";
  const permission = await Notification.requestPermission();
  if (permission !== "granted") return "denied";
  try {
    const reg = await navigator.serviceWorker.ready;
    const sub = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(VAPID_PUBLIC_KEY) as BufferSource,
    });
    const json = sub.toJSON();
    const { error } = await supabase.from("push_subscriptions").upsert({
      user_id: userId,
      endpoint: sub.endpoint,
      p256dh: json.keys?.p256dh ?? "",
      auth: json.keys?.auth ?? "",
      locale,
    }, { onConflict: "endpoint" });
    return error ? error.message : null;
  } catch (e) {
    return e instanceof Error ? e.message : "subscribe failed";
  }
}

/** Opt out: unsubscribe locally and delete the stored subscription. */
export async function disableServerAlerts(userId: string): Promise<void> {
  try {
    const sub = await currentSubscription();
    if (sub) {
      await supabase.from("push_subscriptions").delete()
        .eq("user_id", userId).eq("endpoint", sub.endpoint);
      await sub.unsubscribe();
    }
  } catch { /* best effort; server prunes dead endpoints on 404/410 */ }
}

/**
 * Mirror eligible local alerts to server_alerts (RLS own rows):
 * upsert current set, cancel rows no longer eligible. No-op while
 * the flag is off. Returns error message or null.
 */
export async function syncServerAlerts(
  userId: string, alerts: readonly PriceAlert[],
): Promise<string | null> {
  if (!serverAlertsEnabled) return null;
  const rows = serverAlertRows(alerts).map((r) => ({ ...r, user_id: userId, status: "active" }));
  const { error: upsertError } = rows.length
    ? await supabase.from("server_alerts").upsert(rows, { onConflict: "user_id,client_alert_id" })
    : { error: null };
  if (upsertError) return upsertError.message;
  const keep = rows.map((r) => r.client_alert_id);
  let query = supabase.from("server_alerts")
    .update({ status: "cancelled" })
    .eq("user_id", userId).eq("status", "active");
  if (keep.length) query = query.not("client_alert_id", "in", `(${keep.join(",")})`);
  const { error } = await query;
  return error ? error.message : null;
}
