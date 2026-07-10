# PepThrive MaeVin Product

## Purpose

PepThrive MaeVin is a controlled-access research-materials storefront. The
public page explains research-use boundaries, quality standards, account access,
and common questions. The catalog is requested only after authentication.

## Primary Users

- New qualified researchers reviewing whether the community fits their work.
- Returning members who need a direct login path.

## Core Flow

1. A visitor selects any Join or Request Access action.
2. An in-place modal presents the current research-use agreement.
3. Every acknowledgement must be checked before account details appear.
4. The visitor creates an account and is signed in.
5. The authenticated client requests the private catalog from the server.
6. Returning members use Member Login without repeating the signup agreement.

## Confirmed Business Facts

- Confirmed by user: Infinity Peptides is a PepThrive partner.
- Confirmed by user: PepThrive uses the same vetted supplier network.
- Confirmed by user: PepThrive may support the same catalog and research-ordering
  capabilities while keeping all product information behind login.
- Confirmed by user: the site must fit the hosting and payment-underwriting lane
  for lawful research-use-only peptide sales.

## Public Content Rules

- No product names, concentrations, prices, inventory, product images, or
  ordering controls in public HTML.
- No therapeutic, diagnostic, dosing, reconstitution, transformation, or
  personal-use language.
- RUO and no-human-or-veterinary-use boundaries remain visible throughout.
- Quality claims stay tied to available lot documentation.
- Shipping, refund, privacy, and terms claims must not be published until the
  business policy is supplied and approved.

## Brand Personality

Private, exacting, composed, and science-literate. The experience should feel
like a modern research seal: deliberate rather than flashy, premium rather than
ornamental, and direct about restrictions.

## Product Truth

- Local account creation and login are real and file-backed.
- Agreement version and acceptance timestamp are stored with the account.
- `/api/catalog` rejects unauthenticated requests and reads private inventory
  from a git-ignored data file in local development.
- No production inventory has been supplied; authenticated members see a
  truthful empty state locally.
- The hosted Vercel site does not yet have durable account storage.
- Production should use a separate, client-owned Supabase project with RLS and
  an approved merchant processor for checkout.
