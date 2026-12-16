# Deploy Your NC Cottage Bakery Configurator to Vercel

> Reusable template. Replace the example values with your own using environment variables or a site overlay (see Personalization). Never commit secrets.

This guide walks you through getting a custom configurator live in ~10 minutes.

---

## Step 1: Push your code to GitHub (required for Vercel)

1. If you haven't already, initialize git and push this folder:

```bash
git init
git add .
git commit -m "Initial NC cottage bakery configurator"
git branch -M main

# Create a new repo on GitHub (e.g. "your-bakery-configurator")
# Then connect it:
git remote add origin https://github.com/YOUR_USERNAME/your-bakery-configurator.git
git push -u origin main
```

---

## Step 2: Deploy to Vercel (Free)

1. Go to [https://vercel.com](https://vercel.com) and sign in (use GitHub — easiest).

2. Click **"Add New Project"** → Import your GitHub repository.

3. Vercel will auto-detect it's a Next.js project. You can leave all defaults.

4. **Important:** Click **"Environment Variables"** before deploying and add:

   - `SQUARE_ACCESS_TOKEN` → the **Sandbox Access Token** (the secret token, starts with `sandbox-sq0atb-`). Do **not** paste the Application ID here.
   - `SQUARE_LOCATION_ID` → your Square location ID
   - `AUTH_SECRET` → `openssl rand -base64 32`
   - `ADMIN_PASSWORD` → a strong unique password

   Optional overlay (private branding repo):

   - `SITE_CONFIG_REPO` — git URL
   - `SITE_CONFIG_REF` — branch
   - `SITE_CONFIG_TOKEN` — GitHub token if the overlay repo is private

   (You can add these later too — just redeploy after adding them.)

5. Click **Deploy**.

Your site will be live at a URL like:
`https://your-bakery-configurator-abc123.vercel.app`

---

## Step 3: Connect your real Square credentials

1. In Vercel dashboard → Your project → **Settings → Environment Variables**
2. Add / update:
   - `SQUARE_ACCESS_TOKEN` → the Sandbox Access Token (not the Application ID)
   - `SQUARE_LOCATION_ID`
   - (Optional) `SQUARE_ENVIRONMENT=sandbox` or `production`
3. Redeploy the project (or just push a small change to GitHub).

---

## Step 4: Update the "Back to main site" link

Set in `.env.local` or Vercel (do not hard-code secrets):

```ts
const MAIN_SITE_URL = process.env.NEXT_PUBLIC_MAIN_SITE_URL || "https://your-main-site.example.com";
```

Change it to your actual Square Online URL (or custom domain).

---

## Step 5: Adding Your Custom Domain(s)

### Recommended pattern
- Use your main bakery domain (e.g. `yourbakery.com` or `order.yourbakery.com`) as primary.
- Optionally redirect a shorter/brand domain to it via `site.json` `canonicalOrigin` + `aliasHosts` (308).

### Steps
1. Go to your Vercel project → **Settings → Domains**.
2. Add your domain(s).
3. Follow the DNS instructions Vercel gives you (usually an A record `76.76.21.21` for apex, or CNAME for subdomains).
4. (Optional but nice) Set up redirects for `www` versions and any alternate domains.

Vercel provides free automatic HTTPS.

See the "Personalization" section below for how to make the "Back to main site" link and contact info match your domains without hard-coding them.

---

## Personalization (use environment variables, do not commit secrets)

Create a `.env.local` (already git-ignored) with your real values:

```env
NEXT_PUBLIC_BAKERY_NAME="Your Bakery Name"
NEXT_PUBLIC_TAGLINE="Your tagline here"
NEXT_PUBLIC_CONTACT_EMAIL="hello@yourdomain.com"
NEXT_PUBLIC_CONTACT_PHONE="(555) 123-4567"
NEXT_PUBLIC_PICKUP_ADDRESS="Your pickup address or 'By appointment'"
NEXT_PUBLIC_COTTAGE_LAW_NOTICE="Your legal notice text..."
NEXT_PUBLIC_MAIN_SITE_URL="https://your-main-site.com"
NEXT_PUBLIC_MAIN_SITE_LABEL="Back to our website"
NEXT_PUBLIC_APP_ENV=production
```

Other required secrets (never commit):
- `SQUARE_ACCESS_TOKEN`
- `SQUARE_LOCATION_ID`
- `SQUARE_ENVIRONMENT=production`
- `AUTH_SECRET` (generate with `openssl rand -base64 32`)

Example files (`.env.example`, etc.) are committed so others can copy them.

Or use a site overlay (`SITE_CONFIG_DIR` / `SITE_CONFIG_REPO`) with `site.json` and `overlay/`. See the README.

## Step 6: Tell people about it

On your main Square Online site, add a big clear button or section:

**"Order Custom Cakes & Dipped Treats →"**

Link it to your new Vercel URL (or custom domain).

---

## Common Questions

**Do I have to pay Vercel?**  
No. The free tier is more than enough for a bakery configurator.

**Can I use my Square Online domain?**  
Not directly (Square Online doesn't allow pointing to external sites for the whole domain). Best practice is to use a subdomain like `order.yourbakery.com` (or just link to the primary domain).

**What if I want the whole experience on one domain later?**  
You can move the entire site to a custom domain on Vercel, or eventually rebuild a lighter marketing site on Webflow/Squarespace and keep the configurator on a subpath or separate domain.

---

## Security & Pre-Deploy Checklist (IMPORTANT before going live)

Before pointing customers at the site:

- **Generate a strong `AUTH_SECRET`**  
  `openssl rand -base64 32`  
  Add it to Vercel Environment Variables (and .env.local locally). This is required for NextAuth sessions.

- **Admin sign-in**  
  `/admin/login` takes a username and password, or a passkey added by a signed-in admin. The session is an httpOnly cookie.  
  The first account uses username `admin` unless `ADMIN_USERNAME` is set, and `ADMIN_PASSWORD` as its password. There is no default password.  
  Extra admins and passkeys are saved with photo storage or Postgres when those are already configured, otherwise on that computer. This repo does not create a database.  
  Bookmark `/admin`. Customer sign-in stays separate.

- **Square credentials**  
  Use sandbox `SQUARE_ACCESS_TOKEN` + `SQUARE_LOCATION_ID` with `SQUARE_ENVIRONMENT=sandbox` until go-live.  
  Never put production Square tokens on preview / branch deployments. Preview deployments reject `SQUARE_ENVIRONMENT=production`.

- **Shop hold**  
  On Vercel production, the shop stays on the "Site build in progress" page until `SITE_BUILD_IN_PROGRESS=off`.  
  Do not set that to off for sprinkledforestbakery.com until the owner approves the shop. See TENANT.md.

- **OAuth / social login callbacks** (Important if using login)  
  Add client ID + secret in Vercel env vars (or `/admin` → Connectors locally).  
  Copy the callback URL from that panel into each provider console, e.g.  
  `https://yourbakery.com/api/auth/callback/google`  
  (and the same for apple, github, facebook, twitter).  
  `/login` only shows providers that are fully configured.

- **Vercel Blob** (for customer inspiration photos)  
  The `@vercel/blob` integration usually auto-provisions a `BLOB_READ_WRITE_TOKEN`. If uploads fail in production, add the token in Vercel env vars.

- **Environment variables on Vercel**  
  Set `NEXT_PUBLIC_APP_ENV=production` (or `preprod` for a staging project).  
  This disables the big debug panel, RAW event sniffer, force-open buttons, etc.

- **Review public links**  
  The only unauthenticated "power user" surface is the admin editor (password protected) and the inspiration photo upload endpoint.

- Run `npm run build` locally and `npm audit` (address anything high that applies to production bundles).

## After Deployment

1. Test the full flow (add a cake → go through checkout).
2. Make sure the "Back to our website" link points to your real site.
3. Update contact phone/email via env vars or `/admin` (not by committing secrets).
4. Replace placeholder images when you're ready (the cards currently use nice gradients).

### Optional: Enable Email Magic Link Login

If you want customers to be able to sign in with email (in addition to Google, Apple, Facebook, etc.), follow the guide in:

→ [EMAIL_LOGIN_SETUP.md](./EMAIL_LOGIN_SETUP.md)

It sends mail through the bakery Gmail account over SMTP. You only need a Google App Password — see EMAIL_LOGIN_SETUP.md.

---

You're done. Your custom order system is now live and connected to Square.
