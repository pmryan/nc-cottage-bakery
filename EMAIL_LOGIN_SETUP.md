# Email sign-in (Gmail SMTP)

Customers get a **one-time sign-in link**. Mail is sent through the bakery Gmail account over SMTP. No extra email vendor.

## 1. Google App Password

The normal Gmail password will not work. Create an app password:

1. Sign in to the Gmail account you want to send from (for example `bakery@gmail.com`)
2. Turn on [2-Step Verification](https://myaccount.google.com/signinoptions/two-step-verification) if it is not on
3. Open [App passwords](https://myaccount.google.com/apppasswords)
4. Create one named “Bakery site”
5. Copy the 16-character password

## 2. Store it

**Production (Vercel):** Project → Settings → Environment Variables  
Add `EMAIL_SERVER_PASSWORD` as **Sensitive**, Production (and Preview if you test there). Then redeploy.

**Local:** `/admin` → Connectors → **Email (Gmail SMTP)**, or `.env.local`:

```env
EMAIL_SERVER_HOST=smtp.gmail.com
EMAIL_SERVER_PORT=587
EMAIL_SERVER_USER=
EMAIL_SERVER_PASSWORD=xxxx xxxx xxxx xxxx
EMAIL_FROM="Your NC Cottage Bakery <hello@yourdomain.com>"
```

Set `EMAIL_SERVER_USER` to the Gmail address that owns the app password. Set `EMAIL_FROM` to the public From line customers will see.

## 3. Try it

Open `https://your-domain.example/login` (or http://localhost:3000/login locally), request a link, then **Continue to your account**. The link expires in 15 minutes and works once.

## Notes

- Gmail free accounts: about 500 sends/day (enough for a small bakery)
- Check spam the first time
- If Google blocks the login, the app password was wrong or 2-Step Verification is off
