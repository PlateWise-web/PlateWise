# Paddle setup (do it all in sandbox first)

1. Paddle sandbox: create product "PlateWise Pro" with two prices, $3.99 monthly and $33.52 yearly, each with a 7-day trial.
2. Developer tools > Authentication: create a client-side token and an API key (needs permission to write customer portal sessions).
3. Paste the token and both price IDs into CFG at the top of billing.js.
4. Checkout settings: set the default payment link to your site URL.
5. In your Supabase project folder, copy in supabase/functions, add the lines in config.toml.add to supabase/config.toml, then:

       supabase secrets set PADDLE_WEBHOOK_SECRET=... PADDLE_API_KEY=... PADDLE_ENV=sandbox PADDLE_PRICE_IDS=pri_month,pri_year
       supabase functions deploy paddle-webhook --no-verify-jwt
       supabase functions deploy paddle-portal

6. Paddle > Notifications: new destination
   https://idrcnuzsdrhdyjpybbqt.supabase.co/functions/v1/paddle-webhook
   with all subscription.* events. Copy its secret into PADDLE_WEBHOOK_SECRET (step 5).
7. Upload index.html, PlateWise.html and billing.js together.
8. Test with card 4242 4242 4242 4242, any future date, CVC 100: Pro unlocks, Manage subscription opens, cancelling removes Pro at period end.

## Going live
Live account verification and domain approval; new live token, price IDs, API key and webhook secret;
env: "production" in billing.js; PADDLE_ENV=production.
