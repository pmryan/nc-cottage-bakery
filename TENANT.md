# Tenant setup

`nc-cottage-bakery` is the platform. A bakery is a tenant: brand, menu, contact, legal copy, and colors live in an overlay, not in this repository.

Sprinkled Forest Bakery is one tenant. Its brand is not hard-coded here. The live site stays on its own Vercel project and its own overlay. Do not turn off that project's shop hold until the owner approves it.

## What the overlay contains

Point `SITE_CONFIG_DIR` at a local folder, or `SITE_CONFIG_REPO` at a git repo. `scripts/apply-site-config.mjs` runs before `next dev` and `next build`.

```
overlay-repo/
  site.json          copied over this repo's site.json
  menu-config.ts     copied to lib/menu-config.ts when present
  overlay/           copied onto the repo root (pages, images, copy)
```

`site.json` is the bakery profile every screen reads:

| Field | Used for |
| --- | --- |
| `bakeryName`, `tagline`, `brandEmoji` | Header, hero, login, admin, hold page, email |
| `location`, `contactPhone`, `contactEmail`, `pickupAddress` | Contact line, footer, checkout |
| `cottageLawNotice` | The notice under the hero |
| `mainSiteUrl`, `mainSiteLabel` | Optional link back to a marketing site. Hidden when empty |
| `deliveryFee`, `taxRate`, `taxLabel` | The single estimated total in the cart and at checkout |
| `storagePrefix` | Cart, orders, and analytics tenant id in this browser and on this server |
| `theme` | Six hex colors: `bg`, `bgAlt`, `text`, `muted`, `primary`, `primaryDark`, `border` |
| `canonicalOrigin`, `aliasHosts` | 308 redirects from alias hosts |

`site.json` may also include `publicEnv` for public `NEXT_PUBLIC_*` values. The apply script will not write secrets (`SQUARE_*`, anything ending in `_SECRET`, `_PASSWORD`, or `_TOKEN`) into production env files.

A real `NEXT_PUBLIC_*` value overrides the matching `site.json` field. Placeholder text such as `Your Bakery Name` or `hello@yourdomain.com` does not.

Menu items, questions, and prices belong in `menu-config.ts` (or the admin editor, which saves to this browser only). Question labels are shown as written. Use customer words such as "Flavor", not internal names.

## New bakery

1. Fork or clone `nc-cottage-bakery`.
2. Create a private config repo with `site.json` and `menu-config.ts`.
3. Create a Vercel project for that bakery. Do not reuse the Sprinkled Forest project.
4. Set the variables below in that project's environment settings, not in git.
5. Build with Webpack: `npm run build` already runs `next build --webpack`.
6. Leave `SITE_BUILD_IN_PROGRESS` unset or `on` until the owner has reviewed the shop. Unset means the hold is on for Vercel production and off everywhere else. Set it to `off` only when that bakery should take orders.
7. Use Square **sandbox** until payments are intentionally switched. This app refuses a production Square environment on Vercel preview deployments.

## Environment variables

Set these in Vercel → Project → Settings → Environment Variables, or in gitignored `.env.local` for local work. Never commit values.

| Name | Where | Purpose |
| --- | --- | --- |
| `SITE_CONFIG_REPO` | Build | Git URL of the tenant overlay |
| `SITE_CONFIG_REF` | Build | Branch or tag. Optional |
| `SITE_CONFIG_TOKEN` | Build | Read token for a private overlay repo |
| `SITE_CONFIG_DIR` | Local build | Folder instead of a git clone |
| `SITE_BUILD_IN_PROGRESS` | Runtime | `on` holds the shop. `off` shows it. Unset holds Vercel production only |
| `AUTH_SECRET` | Runtime | Signs customer sessions, admin cookies, and passkey checks |
| `ADMIN_USERNAME` | Runtime | Optional. First admin username. Defaults to `admin` |
| `ADMIN_PASSWORD` | Runtime | Password for that first admin account. Not a shared nameless password |
| `OWNER_EMAILS` | Runtime | Optional comma-separated emails that may open `/analytics` after customer sign-in |
| `AUTH_URL` | Runtime | Leave unset on Vercel. Do not set it to `http://localhost:3000` on a public host |
| `EMAIL_SERVER_HOST` | Runtime | `smtp.gmail.com` |
| `EMAIL_SERVER_PORT` | Runtime | `587` |
| `EMAIL_SERVER_USER` | Runtime | Gmail address that sends magic links |
| `EMAIL_SERVER_PASSWORD` | Runtime | Google app password |
| `EMAIL_FROM` | Runtime | From line, for example `Bakery Name <orders@example.com>` |
| `SQUARE_ACCESS_TOKEN` | Runtime | Sandbox access token until go-live. Not the application id |
| `SQUARE_LOCATION_ID` | Runtime | Square location |
| `SQUARE_ENVIRONMENT` | Runtime | `sandbox` until go-live. Production is blocked on preview deployments |
| `BLOB_READ_WRITE_TOKEN` | Runtime | Optional. Photo uploads, and the lasting owner report when this token already exists |
| `POSTGRES_URL` | Runtime | Optional. Lasting owner report when photo storage is not configured. This repo does not create a database |
| `ANALYTICS_STORE` | Runtime | `none` skips the local file. Photo storage and Postgres are checked first |
| `NEXT_PUBLIC_DELIVERY_FEE` | Build | Optional override of `site.json` `deliveryFee` |
| `NEXT_PUBLIC_TAX_RATE` | Build | Optional override. Decimal, maximum 0.25 |
| `SECRETS_FILE` | Local tests | Redirects connector writes away from `.env.local` |

Square sandbox, Gmail, and the domain are not in this repo. The domain is attached in the Vercel project for that tenant. Sprinkled Forest production is `www.sprinkledforestbakery.com` on the private tenant project. This pull request does not change that project's variables and does not deploy it.

## Example tenant

`tenants/sprinkled-forest/` is Sprinkled Forest Bakery. It is not the platform default.

```bash
SITE_CONFIG_DIR=tenants/sprinkled-forest npm run dev
```

That copies `site.json` and `menu-config.ts` onto the working tree for the build. Do not commit that copy over the template files.

## Analytics

`/admin/login` is the one admin sign-in for the menu editor and `/analytics`. It asks for a username and password, and it can use a passkey. Passkeys are registered by someone who is already signed in. Accounts belong to the bakery, not to named people in the template.

On a local computer, `npm run setup:admin` saves the first account from `ADMIN_PASSWORD` without printing it. The username is `admin` unless `ADMIN_USERNAME` is set. The same pair still works for the first sign-in when no account is saved yet, including a review deploy that already has `ADMIN_PASSWORD`. Extra accounts and passkeys are saved with photo storage (`BLOB_READ_WRITE_TOKEN`) or `POSTGRES_URL` when one of those is already set. This repo does not create either store. Without them, a normal computer keeps `.data/admins/`, and a hosted copy keeps accounts only until that copy stops. The admin page does not name these variables.

A signed-in customer email listed in `OWNER_EMAILS` can still open the report. The page does not name that variable.

Counts are saved with the bakery photo storage when `BLOB_READ_WRITE_TOKEN` is already configured. If that is missing and `POSTGRES_URL` is set, counts go to Postgres. This repo does not create either store and does not change Vercel project settings. Without both, a normal computer keeps `.data/analytics.jsonl`, and Vercel keeps counts only until that copy stops. Practice orders are not revenue. A practice order still shows an average, and it explains notice and repeat customers instead of calling them unavailable.

Practice checkouts (`DEV-` order ids) are counted separately and are not revenue. No card is charged in that mode.

Orders saved under Account stay in that browser. They are not a shared database.

## Hold page

While the hold is on, `/`, `/menu`, `/checkout`, and `/order/*` show "Site build in progress". `/login`, `/admin`, `/account`, `/analytics`, and `/api` stay open. Any other path returns a 404.
