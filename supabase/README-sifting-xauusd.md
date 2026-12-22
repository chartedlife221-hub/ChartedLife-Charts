# XAUUSD spot (Sifting) — v0.36.6 PERSONAL-USE ONLY, flag OFF

Rights: Founder Free plan = individual/internal use, NO
customer-facing/public display. Spot therefore loads ONLY for the
signed-in owner on the allowlist; guests and other accounts always
see setup-required. GOLD (XAUUSDT perp) is unchanged for everyone.
Public spot display would need Pro/written permission first.

Founder enable steps (personal use):
1. Supabase Edge secrets (never chat/repo/client):
   - `SIFTING_API_KEY` = your Free key
   - `SIFTING_PERSONAL_USE_CONFIRMED=true`
   - `XAUUSD_OWNER_ALLOWLIST=<your Supabase user id and/or email>`
     (comma-separated; no identity is hardcoded in code)
   `SUPABASE_URL` / `SUPABASE_ANON_KEY` are auto-provided to Edge
   Functions and used to verify the caller's JWT.
2. Deploy: `supabase functions deploy sifting-xauusd`
   (verify_jwt ON — never `--no-verify-jwt`; the function also
   resolves identity via Supabase Auth, then checks the allowlist
   before any cached/upstream data).
   Contract: `GET /candles?tf=M15&limit=1000` ->
   `{symbol,tf,candles:[{t,o,h,l,c,v}]}` (tf M1/M5/M15/M30/H1/H4/
   D1/W1/MN1; limit capped 12000 base bars, client loads 1000
   display bars, aggregates 3m/2h/6h/12h); `GET /quote` -> `{symbol,bid,ask,mid,ts}`.
3. Client env (Pages): `VITE_XAUUSD_PERSONAL_ENABLED=true`,
   `VITE_XAUUSD_OWNER_ALLOWLIST=<same owner id/email>`,
   `VITE_SIFTING_PROXY_URL=https://<project>.supabase.co/functions/v1/sifting-xauusd`
   Note: client env values are visible in the browser bundle — use
   the Supabase user id (not a private email) if that matters; the
   server allowlist secret is the real gate either way.
4. Redeploy client; sign in as owner and verify: XAUUSD spot loads
   labelled "Personal use only — not public display" EN/AR, guest
   and non-owner accounts see setup-required, GOLD perp unchanged,
   drawings/alerts separate per symbol.
5. Upcoming project: reuse the same proxy/gate pattern; do not
   widen the allowlist or flip to public display on the Free plan.

Rollback: unset `VITE_XAUUSD_PERSONAL_ENABLED` or
`SIFTING_PERSONAL_USE_CONFIRMED`; GOLD perp unaffected.
