/**
 * evaluate-alerts Edge Function (v0.31.0, beta setup).
 * Invoked every minute by pg_cron -> pg_net (see supabase/README-server-alerts.md).
 *
 * Secrets (Supabase Edge Function secrets ONLY, never repo/chat):
 *   VAPID_PUBLIC_KEY, VAPID_PRIVATE_KEY, VAPID_SUBJECT (mailto:),
 *   CRON_SECRET (shared header check), SUPABASE_URL,
 *   SUPABASE_SERVICE_ROLE_KEY (auto-provided by Supabase).
 */
// @ts-ignore Deno npm specifier, resolved by Supabase Edge runtime.
import webpush from "npm:web-push@3.6.7";
// @ts-ignore Deno npm specifier, resolved by Supabase Edge runtime.
import { createClient } from "npm:@supabase/supabase-js@2";
import { buildPushPayload, CAPS, evaluateServerAlerts } from "./evaluator.ts";

// @ts-ignore Deno global.
const env = (k: string) => Deno.env.get(k) ?? "";

async function fetchPrices(symbols: string[]): Promise<Record<string, number>> {
  if (!symbols.length) return {};
  const url = "https://api.binance.com/api/v3/ticker/price?symbols="
    + encodeURIComponent(JSON.stringify(symbols));
  const res = await fetch(url);
  if (!res.ok) throw new Error(`Binance ticker ${res.status}`);
  const rows = await res.json() as { symbol: string; price: string }[];
  const out: Record<string, number> = {};
  for (const r of rows) {
    const p = Number(r.price);
    if (Number.isFinite(p)) out[r.symbol] = p;
  }
  return out;
}

// @ts-ignore Deno global.
Deno.serve(async (req: Request) => {
  const cronSecret = env("CRON_SECRET");
  if (!cronSecret || req.headers.get("x-cron-secret") !== cronSecret) {
    return new Response("unauthorized", { status: 401 });
  }
  const vapidPublic = env("VAPID_PUBLIC_KEY");
  const vapidPrivate = env("VAPID_PRIVATE_KEY");
  if (!vapidPublic || !vapidPrivate) {
    return new Response("VAPID not configured", { status: 503 });
  }
  webpush.setVapidDetails(
    env("VAPID_SUBJECT") || "mailto:alerts@chartedlife.example",
    vapidPublic, vapidPrivate,
  );
  const supabase = createClient(env("SUPABASE_URL"), env("SUPABASE_SERVICE_ROLE_KEY"));

  const { data: alerts, error } = await supabase
    .from("server_alerts").select("*").eq("status", "active").limit(1000);
  if (error) return new Response(error.message, { status: 500 });
  if (!alerts?.length) return Response.json({ checked: 0, triggered: 0 });

  const symbols = [...new Set(alerts.map((a: { symbol: string }) => a.symbol))];
  const prices = await fetchPrices(symbols);
  const { triggered, expiredIds, priceUpdates } =
    evaluateServerAlerts(alerts, prices);

  for (const u of priceUpdates) {
    await supabase.from("server_alerts").update({ last_price: u.last_price }).eq("id", u.id);
  }
  if (expiredIds.length) {
    await supabase.from("server_alerts").update({ status: "expired" }).in("id", expiredIds);
  }

  let sent = 0;
  for (const event of triggered) {
    // Once-only: only the run that flips active->triggered may push.
    const { data: flipped } = await supabase.from("server_alerts")
      .update({
        status: "triggered", triggered_at: new Date().toISOString(),
        trigger_price: event.price,
      })
      .eq("id", event.alertId).eq("status", "active").select("id");
    if (!flipped?.length) continue;

    const since = new Date(Date.now() - 86_400_000).toISOString();
    const { count } = await supabase.from("push_log")
      .select("id", { count: "exact", head: true })
      .eq("user_id", event.userId).gte("sent_at", since);
    if ((count ?? 0) >= CAPS.maxPushPerUserPerDay) continue;

    const { data: subs } = await supabase.from("push_subscriptions")
      .select("*").eq("user_id", event.userId);
    for (const sub of subs ?? []) {
      try {
        await webpush.sendNotification(
          { endpoint: sub.endpoint, keys: { p256dh: sub.p256dh, auth: sub.auth } },
          JSON.stringify(buildPushPayload(event, sub.locale)),
        );
        sent++;
      } catch (e) {
        const status = (e as { statusCode?: number }).statusCode;
        if (status === 404 || status === 410) {
          await supabase.from("push_subscriptions").delete().eq("id", sub.id);
        }
      }
    }
    await supabase.from("push_log").insert({ user_id: event.userId, alert_id: event.alertId });
  }
  return Response.json({ checked: alerts.length, triggered: triggered.length, sent });
});
