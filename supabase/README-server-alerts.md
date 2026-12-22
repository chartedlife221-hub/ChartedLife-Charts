# Server alerts — Founder deploy steps (v0.31.0, beta setup)

Nothing here is live until every step is done and a real push is
received on Android + iPhone Home Screen. Until then the app shows
"Coming in beta setup" and tab-open alerts are the only alerts.

## 1. Database
Supabase dashboard → SQL editor → run
`migrations/202612220001_server_alerts.sql`.
Confirm pg_cron + pg_net extensions are available on the free
project (Database → Extensions); enable both if offered.

## 2. VAPID keys (private key never in chat/repo)
Locally: `npx web-push generate-vapid-keys`
- Public key → client build env `VITE_VAPID_PUBLIC_KEY` (Cloudflare
  Pages environment variable) AND Edge secret `VAPID_PUBLIC_KEY`.
- Private key → Edge secret `VAPID_PRIVATE_KEY` only.
- `VAPID_SUBJECT` = `mailto:<your email>`.
- Invent a long random `CRON_SECRET` → Edge secret only.

## 3. Edge Function
Deploy `functions/evaluate-alerts` (Supabase CLI:
`supabase functions deploy evaluate-alerts --no-verify-jwt` —
the function checks `x-cron-secret` itself).
Set secrets: `supabase secrets set VAPID_PUBLIC_KEY=... VAPID_PRIVATE_KEY=... VAPID_SUBJECT=... CRON_SECRET=...`

## 4. Cron (every minute)
Store the function URL + cron secret in Vault, then schedule.
Replace placeholders in SQL editor:

```sql
select vault.create_secret('https://<project-ref>.supabase.co/functions/v1/evaluate-alerts', 'evaluate_alerts_url');
select vault.create_secret('<CRON_SECRET value>', 'evaluate_alerts_cron_secret');

select cron.schedule('evaluate-alerts', '* * * * *', $$
  select net.http_post(
    url := (select decrypted_secret from vault.decrypted_secrets where name = 'evaluate_alerts_url'),
    headers := jsonb_build_object(
      'Content-Type', 'application/json',
      'x-cron-secret', (select decrypted_secret from vault.decrypted_secrets where name = 'evaluate_alerts_cron_secret')
    ),
    body := '{}'::jsonb
  );
$$);
```

## 5. Client flag on
Set `VITE_VAPID_PUBLIC_KEY` in Cloudflare Pages env, redeploy.
Only then does the opt-in button appear (signed-in users).

## 6. Prove before claiming
Real Android Chrome + iPhone Home Screen app: enable, create an
above/below alert near price, close tab, wait for crossing, confirm
push arrives and tap opens the symbol. Check caps (10 active,
20 push/day, 30-day expiry) and denied-permission fallback.
Update Trust/alerts copy only after this passes.
