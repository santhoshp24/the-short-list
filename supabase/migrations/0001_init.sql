-- The Short List: initial schema.
-- News tables are written only by the ingest job (service role, which bypasses row-level security).
-- Signed-in users can read news only if their email is in allowed_users; personal rows only if they own them.

create extension if not exists vector;

-- Who may use the site. Not readable through the API.
create table public.allowed_users (
  email text primary key
);

create or replace function public.is_allowed() returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (
    select 1 from public.allowed_users
    where lower(email) = lower(coalesce(auth.jwt()->>'email', ''))
  );
$$;
revoke all on function public.is_allowed() from public;
grant execute on function public.is_allowed() to anon, authenticated;

-- News ---------------------------------------------------------------------

create table public.sources (
  id text primary key,
  name text not null,
  kind text not null check (kind in ('rss', 'guardian', 'currents', 'hn')),
  url text not null,
  default_topic text not null,
  paywalled boolean not null default false,
  active boolean not null default true,
  last_success_at timestamptz,
  last_error text
);

create table public.stories (
  id uuid primary key default gen_random_uuid(),
  topic text not null,
  headline text not null,
  summary text,
  first_seen timestamptz not null default now(),
  last_updated timestamptz not null default now(),
  outlet_count integer not null default 1,
  region_count integer not null default 0
);
create index stories_topic_updated on public.stories (topic, last_updated desc);
create index stories_updated on public.stories (last_updated desc);

create table public.articles (
  id uuid primary key default gen_random_uuid(),
  source_id text not null references public.sources (id) on delete cascade,
  url text not null unique,
  headline text not null,
  snippet text not null default '',
  image_url text,
  published_at timestamptz not null,
  fetched_at timestamptz not null default now(),
  embedding vector(384),
  story_id uuid references public.stories (id) on delete set null
);
create index articles_story on public.articles (story_id);
create index articles_published on public.articles (published_at desc);
create index articles_embedding on public.articles using hnsw (embedding vector_cosine_ops);

create table public.top5_snapshots (
  id uuid primary key default gen_random_uuid(),
  run_at timestamptz not null default now(),
  items jsonb not null
);

create table public.daily_briefs (
  day date primary key,
  body text not null
);

-- Personal -----------------------------------------------------------------

create table public.profiles (
  user_id uuid primary key,
  interest_profile text not null default '',
  learned_preferences text not null default '',
  muted jsonb not null default '{}'::jsonb,
  updated_at timestamptz not null default now()
);

create table public.collections (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  name text not null,
  created_at timestamptz not null default now()
);

create table public.saved_items (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  story_id uuid references public.stories (id) on delete set null,
  article_id uuid references public.articles (id) on delete set null,
  headline text not null,
  summary text,
  url text not null,
  collection_id uuid references public.collections (id) on delete set null,
  note text,
  is_read boolean not null default false,
  saved_at timestamptz not null default now()
);
create index saved_items_user on public.saved_items (user_id, saved_at desc);

create table public.feedback (
  id bigint generated always as identity primary key,
  user_id uuid not null,
  story_id uuid references public.stories (id) on delete cascade,
  action text not null check (action in ('up', 'down', 'more', 'less', 'open')),
  created_at timestamptz not null default now()
);

create table public.worth_reading (
  id uuid primary key default gen_random_uuid(),
  day date not null,
  user_id uuid not null,
  story_id uuid references public.stories (id) on delete set null,
  tag text not null,
  why text not null,
  rank integer not null
);

-- Row-level security ------------------------------------------------------

alter table public.allowed_users enable row level security;
alter table public.sources enable row level security;
alter table public.stories enable row level security;
alter table public.articles enable row level security;
alter table public.top5_snapshots enable row level security;
alter table public.daily_briefs enable row level security;
alter table public.profiles enable row level security;
alter table public.collections enable row level security;
alter table public.saved_items enable row level security;
alter table public.feedback enable row level security;
alter table public.worth_reading enable row level security;

-- allowed_users: no policies, so no API role can read or change it.

create policy news_read on public.sources for select to authenticated using (public.is_allowed());
create policy news_read on public.stories for select to authenticated using (public.is_allowed());
create policy news_read on public.articles for select to authenticated using (public.is_allowed());
create policy news_read on public.top5_snapshots for select to authenticated using (public.is_allowed());
create policy news_read on public.daily_briefs for select to authenticated using (public.is_allowed());

create policy own_rows on public.profiles for all to authenticated
  using (public.is_allowed() and user_id = auth.uid()) with check (public.is_allowed() and user_id = auth.uid());
create policy own_rows on public.collections for all to authenticated
  using (public.is_allowed() and user_id = auth.uid()) with check (public.is_allowed() and user_id = auth.uid());
create policy own_rows on public.saved_items for all to authenticated
  using (public.is_allowed() and user_id = auth.uid()) with check (public.is_allowed() and user_id = auth.uid());
create policy own_rows on public.feedback for all to authenticated
  using (public.is_allowed() and user_id = auth.uid()) with check (public.is_allowed() and user_id = auth.uid());
create policy own_rows on public.worth_reading for select to authenticated
  using (public.is_allowed() and user_id = auth.uid());
