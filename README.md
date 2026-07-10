# PepThrive MaeVin Landing Page

Local project for the PepThrive MaeVin private research community landing page.

The local server includes account creation, login, and a protected catalog API.
New accounts must accept the current research-use agreement; passwords are
stored as PBKDF2 hashes in the git-ignored `data/` directory and sessions use an
HttpOnly cookie. `/api/catalog` returns `401` without a valid member session.

## Local Private Catalog

Place private local-development inventory in `data/catalog.json`. That directory
is git-ignored so product names and prices do not enter the public repository.

```json
{
  "items": [
    {
      "id": "internal-id",
      "name": "Product name",
      "category": "Research category",
      "concentration": "Concentration",
      "price": "Member price",
      "availability": "Availability status",
      "documentationStatus": "Lot document status"
    }
  ]
}
```

If no catalog file exists, authenticated members receive an honest
“inventory not published” state. No sample products are shown in production UI.

## Run Locally

```powershell
cd D:\Projects\PepThrive-MaeVin
npm start
```

Then open:

```text
http://localhost:4173
```

## Live Site

```text
https://i-want-to-create-the-landing.vercel.app
```

The current Vercel configuration serves the static site only. Before shipping
account creation there, connect auth and catalog access to a separate,
client-owned Supabase project with RLS, set a stable `AUTH_SECRET`, and use an
explicitly underwritten merchant processor. Do not treat the local file-backed
account or catalog store as a production deployment.

The browser checks `/api/system/status` before enabling registration or login.
Static deployments without the production backend show an explicit connection
notice and keep both account-submit buttons disabled rather than presenting a
broken or pretend member flow.
