# Private Catalog Boundary

## Current Local Slice

1. Public HTML contains no product names, concentrations, prices, availability,
   product images, or lot documents.
2. Account creation records the current agreement version and acceptance time.
3. The server issues a signed HttpOnly session cookie.
4. `GET /api/catalog` verifies that session before reading private inventory.
5. The browser creates catalog cards from the authenticated response using text
   nodes rather than HTML injection.

## Data

- Re-creatable: public website assets and code.
- Private: member identity, password hashes, agreement acceptance, catalog,
  pricing, availability, and documentation status.
- Intentionally excluded: health conditions, treatment goals, dosing,
  self-administration intent, injection history, or other medical-use data.

## Threat Model

- Unauthorized catalog reads: denied server-side with `401`.
- Catalog leakage in page source: avoided by server-only delivery after login.
- Client-side access-control bypass: no catalog data exists in the public DOM.
- Catalog text injection: fields are bounded server-side and rendered with
  `textContent`/text nodes.
- Credential theft: password hashes use PBKDF2 and sessions use HttpOnly,
  SameSite cookies; production must use HTTPS and a stable secret.
- Shared-account blast radius: production accounts and infrastructure should be
  client-owned and isolated from unrelated projects.

## Production Target

- Separate client-owned Supabase Auth and Postgres project.
- RLS on profiles, agreements, catalog, lot documents, orders, and access roles.
- Approved-member check in addition to authentication if underwriting requires it.
- Service-role key server-side only.
- Explicitly underwritten processor and gateway; no automatic Stripe,
  WooPayments, PayPal, or Square fallback.
- Cloudflare-controlled DNS and a documented hosting cutover path.

## Rollback

Disable the catalog route and remove the member-catalog renderer. The public site
and account agreement flow remain independent. Local private inventory lives in
the git-ignored `data/` directory and can be backed up or removed separately.
