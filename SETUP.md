# Setup — Landing Page Studio

This is the SaaS platform code. The plan is at `../plans/quero-fazer-uma-ferramenta-playful-horizon.md`.

## 1. Provision external services (manual)

You need accounts for all of these — sign up before continuing.

### Supabase (database + auth + storage)
1. Create project at https://supabase.com.
2. Go to **Settings → API**. Copy `URL`, `anon key`, `service_role key` into `.env.local`.
3. Go to **SQL Editor**, paste `supabase/migrations/0001_initial_schema.sql`, run it.
4. Paste `supabase/migrations/0002_storage_buckets.sql`, run it.

### Anthropic (Claude API)
1. Sign up at https://console.anthropic.com.
2. **Create two workspaces**: `dev` and `prod`. For each, set a **Spend Limit of $50/month** (Settings → Billing → Workspace limits).
3. Generate an API key in the `dev` workspace, paste into `.env.local` as `ANTHROPIC_API_KEY`.

### Upstash (Redis for rate limiting)
1. https://console.upstash.com → **Create Database** → Redis → Regional (pick the region closest to your Vercel deployment).
2. Copy `UPSTASH_REDIS_REST_URL` and `UPSTASH_REDIS_REST_TOKEN`.

### Cloudflare Turnstile (bot defense — optional in dev, required in prod)
1. https://dash.cloudflare.com → **Turnstile** → Add Site.
2. Copy the **Site Key** (public) and **Secret Key**.

### Resend (email — optional in dev, required for production auth emails)
1. https://resend.com → API Keys → create one.
2. Verify a sending domain in Resend (e.g. `mail.yourdomain.com`).
3. In Supabase: **Project Settings → Auth → SMTP Settings** → enter Resend's SMTP credentials.

## 2. Local env

```bash
cp .env.example .env.local
# fill values
```

## 3. Install & run

```bash
npm install
npm run dev
```

App at http://localhost:3000.

## 4. First test

1. Create an account at `/login`.
2. Click **New site**, name it.
3. In the editor chat: *"Landing page for a SaaS tool that summarizes long PDFs for lawyers. Sober, professional, navy and gold palette."*
4. Wait ~15s for Claude to generate.
5. Click **Export ZIP** — open the downloaded `index.html` in a browser to confirm portability.

## 5. Production deploy

- Push to GitHub.
- Vercel → **Import Project** → set env vars.
- After first deploy: enable **Vercel Firewall → Attack Challenge Mode** in the project settings.

## Architecture

See `../plans/quero-fazer-uma-ferramenta-playful-horizon.md` for the full plan, threat model (T1-T13), and roadmap.
