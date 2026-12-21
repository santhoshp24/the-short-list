# The Short List

A private news site: the day's news from RSS feeds and open news APIs, grouped into stories and sorted by topic. Only your account can sign in, with email and password.

- `ingest/` runs every 2 hours on GitHub Actions. It fetches sources, cleans and de-duplicates articles, groups them into stories and writes them to Supabase.
- `web/` is the site (Next.js, hosted on Vercel). It reads from Supabase with row-level security.
- `supabase/migrations/` holds the database schema and security rules.

This is Phase 1 (the feed). Worth Reading, World Top 5 and the daily brief arrive in Phase 2.

## One-time setup (about an hour)

Do these in order. Keep every key and password out of chat, email and the code.

### 1. Supabase (database and login)

1. Create a free project at [supabase.com](https://supabase.com). Choose the **Mumbai (ap-south-1)** region.
2. Open **SQL Editor**, paste the whole of `supabase/migrations/0001_init.sql`, and run it.
3. In **SQL Editor**, run this with your own email:
   ```sql
   insert into allowed_users (email) values ('you@example.com');
   ```
4. **Authentication → Sign In / Providers**: turn **off** "Allow new users to sign up". Keep **Email** enabled.
5. **Authentication → Users → Add user → Create new user**: enter your email and a strong password, and tick "Auto confirm". The site never creates accounts, so this is the only account that will exist. (To change the password later, delete the user and create it again, or use a password manager to generate a new one and repeat this step.)
6. **Authentication → URL Configuration**: set **Site URL** to your Vercel address (step 3 gives it).
7. Note these for later:
   - **Project URL** and the **anon / publishable key** (Project Settings → API). These two are safe to put in Vercel.
   - The **Session pooler** connection string (Connect → Session pooler), with your database password filled in. This one is secret: it goes only into GitHub. Use the session pooler, not the direct connection, because GitHub's runners can't reach the direct IPv6 address.

### 2. News API keys

1. Guardian Open Platform: register for a free developer key at [open-platform.theguardian.com/access](https://open-platform.theguardian.com/access/).
2. Currents API: sign up at [currentsapi.services](https://currentsapi.services/) for a free key.

### 3. Vercel (the website)

1. Import this GitHub repo at [vercel.com/new](https://vercel.com/new). Set **Root Directory** to `web`.
2. Add these environment variables:
   | Name | Value |
   | --- | --- |
   | `NEXT_PUBLIC_SUPABASE_URL` | Supabase Project URL |
   | `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Supabase anon / publishable key |
   | `ALLOWED_EMAIL` | your email |
3. Deploy. Then **Settings → Deployment Protection**: turn on **Vercel Authentication** for preview deployments.
4. Go back to Supabase step 1.6 and fill in the Site URL with this address.

Never add the database connection string or any `service_role` key to Vercel.

### 4. GitHub (the scheduled job)

In this repo: **Settings → Secrets and variables → Actions → New repository secret**, add:

| Secret | Value |
| --- | --- |
| `DATABASE_URL` | Supabase session pooler connection string |
| `GUARDIAN_API_KEY` | Guardian key |
| `CURRENTS_API_KEY` | Currents key |

Also turn on **Settings → Code security → Secret scanning** and **Dependabot alerts**.

### 5. First run

1. **Actions → Ingest news → Run workflow.** The log lists every source as `ok` or `FAIL` with a count. A failing source doesn't stop the others; fix or remove it in `ingest/sources.yaml`.
2. Open your Vercel address and sign in with your email and password. You should see stories under each topic tab.
3. Try a different email or a wrong password: you see "Email or password is incorrect." and the site stays locked.

After that, the job runs by itself every 2 hours.

### 6. Fact-check (optional, about 10 minutes)

The Fact-check page checks political claims against official Indian sources (MoSPI, RBI, budgets, CAG, PIB) using Claude.

1. Create an API key at [console.anthropic.com](https://console.anthropic.com) (Settings → API keys). Usage is billed per check; one check typically costs a few rupees.
2. In Vercel → your project → Settings → Environment Variables, add `ANTHROPIC_API_KEY` with that key. **Do not** prefix it with `NEXT_PUBLIC_` — it must stay on the server. Optionally add `CHECK_MODEL` to use a different Claude model.
3. In Supabase → SQL Editor, run `supabase/migrations/0002_fact_check.sql` (creates the private history tables).
4. Redeploy in Vercel (Deployments → ⋯ → Redeploy). Then open **Fact-check** in the site header.

## Development

```bash
# Ingest job (needs a local Postgres 16 with pgvector for the database tests)
cd ingest
uv sync
TEST_DATABASE_URL=postgresql://postgres@localhost:5432/postgres uv run pytest

# Website
cd web
cp .env.example .env.local   # fill in values
npm install
npm test && npm run lint && npm run dev
```

Adding a news source: add a line to `ingest/sources.yaml` with an `id`, `name`, `kind` (`rss`, `guardian`, `currents` or `hn`), `url` and `default_topic` (`world`, `india`, `business`, `ai-tech`, `data-bi`, `science`, `cricket` or `culture`).
