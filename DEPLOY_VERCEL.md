# Deploying to Vercel (demo setup)

Architecture: static Vite frontend + one serverless function (`api/index.ts`, the Express app) + one daily Vercel Cron.
Auth: email/name + password, plus Google OAuth 2.0 (Google Identity Services in the browser, token verified server-side). No Firebase.

## 1. Database (Supabase, or any Postgres)
1. Create a Supabase project. Copy the **pooled** connection string (Connect → Transaction pooler, port 6543).
2. Tables are created/updated automatically on every Vercel deploy (the build runs `scripts/migrate.ts --soft` using
   `POSTGRES_URL_NON_POOLING`). To run it by hand: `npm run db:migrate` (it will ask for the connection string).
   Default occasions are seeded automatically on first use.

## 2. Google OAuth client
1. console.cloud.google.com → create/select a project → APIs & Services → **OAuth consent screen** (External; add yourself as a test user while in testing).
2. Credentials → Create credentials → **OAuth client ID** → *Web application*.
   Authorized JavaScript origins: `http://localhost:3000` and your Vercel URL (`https://your-app.vercel.app`, plus any custom domain).
   (No redirect URI is needed.)
3. Copy the **Client ID** → this is `VITE_GOOGLE_CLIENT_ID`.
4. Only for Contacts import: enable the **People API** and add the `contacts.readonly` scope on the consent screen.

## 3. Put the code on your own GitHub, then your own Vercel
1. Create an empty GitHub repo. From this folder: `git remote add origin <repo-url> && git push -u origin vercel-compat`
   (Vercel can deploy any branch; or merge it to `main`).
2. vercel.com → Add New → Project → import that repo. Framework preset: Vite (`vercel.json` handles the rest).
3. Before the first deploy, add Environment Variables (Settings → Environment Variables), all environments:
   - `DATABASE_URL`: the pooled Supabase string
   - `VITE_GOOGLE_CLIENT_ID`: from step 2
   - `SESSION_SECRET`: random 32+ chars (e.g. `openssl rand -hex 32`)
   - `CRON_SECRET`: another random string
   - `ALLOWED_ORIGINS`: your Vercel URL, no trailing slash (add it after you know the URL, then redeploy)
4. Deploy. Add the final URL to the Google client's Authorized JavaScript origins if you haven't.
5. Any env var change needs a redeploy (Deployments → ⋯ → Redeploy). `VITE_*` values are baked in at build time.

CLI alternative: `npx vercel` (log in, link, deploy), then `npx vercel --prod`.

Reminders run via `/api/cron/all` once a day (08:00 IST). Hobby plan = daily crons only. Browser push is disabled.
Local dev is unchanged: `npm run dev`.
