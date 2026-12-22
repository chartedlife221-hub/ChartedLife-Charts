# XAUUSD spot (Sifting) — v0.35.0 setup, flag OFF

Rights: Sifting Free = individual/internal, NO customer-facing display.
Enable only with Pro plan or written permission.

Founder enable steps:
1. Confirm Pro/written display permission (keep evidence).
2. Supabase Edge secrets: `SIFTING_API_KEY` (never chat/repo/client),
   `SIFTING_DISPLAY_RIGHTS_CONFIRMED=true`.
3. Deploy: `supabase functions deploy sifting-xauusd --no-verify-jwt`
4. Client env: `VITE_XAUUSD_SPOT_ENABLED=true`,
   `VITE_SIFTING_PROXY_URL=https://<project>.supabase.co/functions/v1/sifting-xauusd`
5. Redeploy client; verify XAUUSD spot vs GOLD perp labels, history,
   polling quote, drawings/alerts separate per symbol, Arabic.
6. Update Trust copy only after live proof.

Rollback: unset client flag / rights secret; GOLD perp unaffected.
