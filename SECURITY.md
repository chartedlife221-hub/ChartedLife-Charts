# Security policy

## Principles

- **No secrets in this repository or in browser code.** Provider API keys
  live only in the API gateway's server environment (or GitHub Secrets for
  CI). Anything prefixed `VITE_` ships to every visitor's browser and must
  never contain a key.
- **Least privilege.** The API gateway proxies only an allowlist of symbols
  and intervals; it is not an open proxy. GitHub Actions workflows declare
  minimal `permissions`.
- **Integrity.** Dependencies are pinned by `package-lock.json` (which
  records SHA-512 integrity hashes). CI installs with `npm ci`, which fails
  if the lockfile and manifests disagree.
- **Transport encryption.** All market-data traffic is HTTPS/WSS (TLS).
  The web app ships a Content Security Policy with no inline scripts and
  network access limited to same-origin plus Binance public endpoints.
  Note: the CSP is delivered via a `<meta>` tag (GitHub Pages cannot set
  headers), and browsers ignore `frame-ancestors` in a meta CSP — so
  there is currently no clickjacking protection from that directive.
  Low impact while there are no accounts/actions; revisit when hosting
  can send a real CSP header.
- **CI/CD gates.** CI (typecheck + tests + build) and CodeQL run on
  push/PR; workflow actions are pinned to full commit SHAs. Pages
  deployment is manual and owner-triggered only, guarded to `main`,
  and re-runs typecheck + tests before upload — pushes never deploy.

## Repository settings recommended for the owner

- Branch protection on `main`: require the CI `verify` status check,
  require signed commits, block force pushes.
- Enable secret scanning + push protection, Dependabot alerts, and CodeQL
  (workflow included).
- Sign commits (SSH or GPG signing) so authorship is verifiable.

## Reporting

This is a personal project. If you find a security issue, contact the owner
privately instead of opening a public issue with exploit details.
