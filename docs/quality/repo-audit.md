# Repository Quality Notes

## Resolved in this change

### High: Join form presented a successful submission without persistence

The former `joinForm` intercepted submit, displayed “Request received,” and
discarded the form values. It has been replaced by a working local registration
endpoint, hashed password storage, a signed HttpOnly session cookie, and a real
login/logout path.

### Medium: Agreement acceptance was browser-only

Acceptance previously lived in `localStorage` and was not tied to an account.
Registration now records the agreement version and timestamp with the user.

### Medium: Unverified testimonial language

The “Verified member review” had no source in the repository. It has been
replaced by an explicitly branded member standard.

### Low: Static file path check was too permissive

The server used a string prefix test. It now resolves the requested path and
checks its relative location against the public directory.

## Open production work

### High: Hosted auth needs durable storage

The current Vercel rewrite deploys only the static site, while local auth writes
to the git-ignored `data/` directory. Production account creation must use a
durable database or managed auth provider, a stable secret, email verification,
password reset, and production rate limiting before it is enabled live.

### Medium: No protected member destination exists

Resolved locally: authenticated members can open a private catalog surface fed
by `/api/catalog`, and the endpoint returns `401` without a valid session. No
production inventory has been supplied, so the UI shows an explicit empty state.

### High: Production commerce policies and underwriting remain open

Before checkout is enabled, the client must supply approved terms of sale,
shipping, refund/return, privacy, support, and catalog documentation. The exact
SKU set must receive written approval from the merchant processor and acquiring
bank. WooPayments explicitly prohibits peptides and other research chemicals;
the project must not silently fall back to a mainstream processor.

### High: Production auth and catalog storage remain open

The local file-backed adapter proves the access boundary but is not suitable for
Vercel production. Production requires a separate client-owned Supabase project,
RLS on all exposed tables, server-side role checks, durable agreement records,
and no medical or self-administration intent data.

Current release guard: the static production build checks `/api/system/status`.
If the authenticated backend is unavailable, registration and login stay
disabled with an explicit notice while the public informational site remains usable.
