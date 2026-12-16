# NC Cottage Bakery — Custom Order Configurator

A public **template** for any North Carolina home bakery. Square-integrated menu, cart, and dependent customizations that Square Online and most storefronts cannot do natively.

Fork it, overlay your bakery’s branding, and keep secrets out of git.

**The key differentiator**: Dependent customizations with automatic pricing.

---

## What Makes This Different

- **True dependent questions** — Choosing "2-Tier" can show new questions (different flavors per tier, structural support, etc.) and add the right costs automatically.
- **Live pricing** — Every selection instantly updates the exact price with a full breakdown.
- **Extremely easy to modify** — One well-documented file (`lib/menu-config.ts`) controls the entire menu, pricing rules, and logic.
- **Real Square output** — At checkout it creates proper line-item orders in your Square Dashboard (with rich notes) instead of just sending an email.
- **Cottage-law friendly** — Prominent allergy notes, NC disclaimers, realistic lead times, and no false claims about shipping/processing.

---

## Quick Start

```bash
git clone <this-repo>
cd nc-cottage-bakery
npm install
npm run dev
```

Open http://localhost:3000

Everything works immediately in "demo mode" (it copies order summaries to your clipboard). Sample menu items are placeholders — replace them in `lib/menu-config.ts` or `/admin`.

### Stopping the Next.js dev server

```bash
npm run stop
```

This only SIGTERMs a Next.js process that is **listening** on port 3000 or 3001 for this repo. It will not kill Grok, shells, browsers, or other node apps. Do not replace it with `pkill -f node` / `kill -9` on port-connected PIDs.

### Per-bakery overlay (no secrets in this repo)

`npm run dev` and `npm run build` first run `scripts/apply-site-config.mjs`.

| Env var | Purpose |
|---------|---------|
| `SITE_CONFIG_DIR` | Local folder with `overlay/` and optional `site.json` |
| `SITE_CONFIG_REPO` | Git URL to clone (depth 1) into `.site-config/` |
| `SITE_CONFIG_REF` | Optional branch or tag |
| `SITE_CONFIG_TOKEN` | Optional GitHub token for `https://github.com/...` clones |

The script copies `overlay/**` onto the repo root (overwrite), copies `site.json` to `./site.json` if present, and may write gitignored env files from `site.json` → `publicEnv`. **Never commit secrets.** `.site-config/` is gitignored.

If those env vars are unset, you get a one-line log and the template defaults.

See [TENANT.md](./TENANT.md) for a new bakery: profile fields, overlay layout, and which environment variables to set. Builds use Webpack (`next build --webpack`) because of a Turbopack bug with Google fonts.

Branding defaults live in `lib/site.ts` / `site.json`: bakery name **Your NC Cottage Bakery**, emoji **🧁**, localStorage prefix **bakery-configurator**. Set `canonicalOrigin` + `aliasHosts` in `site.json` to emit 308 redirects from alias hosts.

### Secrets and logins (Google, Square, Gmail SMTP)

Tokens never belong in git. Locally they live in gitignored `.env.local`. On Vercel they live in project environment variables.

```bash
npm run setup:secrets
npm run dev
```

Then open `/admin`, sign in, and use **Connectors & tokens** to paste Google / Apple / Square / Gmail app-password values. `/login` always has email magic-link sign-in; social buttons appear only for fully configured providers. Callback URLs to paste into each provider console are listed on that same admin panel. See `EMAIL_LOGIN_SETUP.md` for production email.

Production: Vercel → Project → Settings → Environment Variables. Do not paste production Square tokens into Preview deployments.

### Connect Real Square Payments (5 minutes)

1. Copy `.env.example` → `.env.local`
2. Go to https://developer.squareup.com/apps
3. Create an app (or open an existing one)
4. In the left sidebar click **Credentials**
5. Under the **Sandbox** section, copy the **Sandbox Access Token** (the one that starts with `sandbox-sq0atb-`).  
   **Note**: Do **not** copy the "Sandbox Application ID" (that's a different value, usually `sandbox-sq0idp-`).
6. Find your **Location ID** in the normal Square Dashboard → Account & Settings → Locations
7. Paste `SQUARE_ACCESS_TOKEN` and `SQUARE_LOCATION_ID` into `.env.local`
8. Make sure `SQUARE_ENVIRONMENT=sandbox`
9. Restart `npm run dev`

Now when someone submits an order, it appears as a real **DRAFT order** in your Square Dashboard with every customization itemized in the notes.

---

## How to Customize Your Menu

**All changes live in one file:**

[`lib/menu-config.ts`](/lib/menu-config.ts)

The template ships **two sample NC cottage items** (a dozen dipped cookies and a custom cake). Copy, rename, and price them for your bakery.

### Core Concepts

| Concept          | Where                                 | Example |
|------------------|---------------------------------------|--------|
| Item             | `items[]` array                       | "Custom Celebration Cake", "Dipped Treats" |
| Question         | `item.questions[]`                    | Size, Flavor, Design Level, Dietary |
| Option           | `question.options[]`                  | "6-inch", "Fondant (+$28)", "Gluten-free (+$14)" |
| Dependency       | `question.visibleIf` or `option.disabledIf` | Show extra fillings **only if** Size = 2-tier |
| Pricing          | `basePrice` + `priceDelta` + `pricePerUnit` | See below |

### Price Rules

- `basePrice` on the item = starting price
- `option.priceDelta` = added when that specific choice is picked
- `question.priceDelta` = flat fee when the question is answered (great for "Add edible image?")
- `number.pricePerUnit` on a question = cost per additional unit after the first (perfect for "extra tiers")

### Dependency Examples

```ts
visibleIf: [ when.includes('size', 'tier') ]
{ value: 'red-velvet', label: 'Red Velvet', disabledIf: [when.equals('size', 'cupcakes-12')] }
visibleIf: [ when.equals('designLevel', 'sculpted') ]
```

The helpers `when.equals`, `when.includes`, `when.greaterThan`, etc. are already imported at the top of the file.

---

## File Structure

```
lib/
  menu-config.ts     ← YOUR MENU. Edit this constantly.
  site.ts            ← Branding / storage keys from site.json + env
  types.ts           ← TypeScript definitions (rarely touch)
  pricing.ts         ← The price calculator (rarely touch)
  conditions.ts      ← The dependency engine (rarely touch)
  cart.ts            ← Cart persistence

scripts/apply-site-config.mjs  ← Overlay before next dev/build
app/api/square/create-order/route.ts   ← The Square integration
components/          ← UI
```

---

## Deploying

1. Push this repo to GitHub
2. Go to [Vercel](https://vercel.com) → New Project → Import the repo
3. Add `SQUARE_*`, `AUTH_SECRET`, `ADMIN_PASSWORD` (and overlay env if you use `SITE_CONFIG_REPO`) in the Vercel dashboard
4. Deploy

See [DEPLOY.md](./DEPLOY.md).

---

## NC Cottage Law Notes

This template includes:

- Clear home-kitchen disclosure
- Prominent allergy / dietary accommodation fields
- Realistic lead times shown on every item
- No "ships anywhere" language

**You are still responsible** for staying within NC cottage food law limits (what you can/can't sell, labeling, sales caps, etc.). This site is just the storefront.

---

## Never commit secrets

- `.env.local`, `.env.production.local`, `.env.site.local` are git-ignored
- Copy `.env.example` only as a template of key names, not values
- Overlay repos may hold branding; still keep tokens in Vercel / `.env.local`
