# Personalization & Local Development

## Never commit secrets

- `.env.local` is git-ignored (contains your real tokens, emails, domains, etc.)
- Run `npm run setup:secrets` to create `.env.local` with `AUTH_SECRET` and `ADMIN_PASSWORD`
- Paste Google / Square / other tokens in `/admin` → Connectors (writes `.env.local` in local dev)
- On Vercel, set the same keys in Project Settings → Environment Variables (never in git)
- Copy `.env.example` only as a template of key names, not values

## Branding & contact info (no code changes needed for most deploys)

Set these in `.env.local` or your hosting platform:

NEXT_PUBLIC_BAKERY_NAME
NEXT_PUBLIC_TAGLINE
NEXT_PUBLIC_CONTACT_EMAIL
NEXT_PUBLIC_CONTACT_PHONE
NEXT_PUBLIC_PICKUP_ADDRESS
NEXT_PUBLIC_COTTAGE_LAW_NOTICE
NEXT_PUBLIC_MAIN_SITE_URL
NEXT_PUBLIC_MAIN_SITE_LABEL

See `.env.example` for the full list and explanations.

## Local overrides

- The admin editor still saves to localStorage (key: `bakery-configurator-menu` by default, from `site.storagePrefix`).
- Storefront menu and admin share that same key.
- Order history uses `${storagePrefix}-orders-${email}`.
- Cart and customer info use `bakery-configurator-*` keys.
- These are per-browser and not shared.

Overlay branding with `SITE_CONFIG_DIR` or `SITE_CONFIG_REPO` (see README). Never commit secrets.

## When pushing updates

1. Work in your private working copy (keep your `.env.local`).
2. Copy only the source changes you want public into this clean directory.
3. Commit + push from the clean directory (fresh, clean history).
4. Vercel will pick up the new commit.

This keeps your real phone, email, exact location wording, production tokens, etc. out of the public repo.
