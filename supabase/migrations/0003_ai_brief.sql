-- AI Brief: one edition a week, written only by the weekly job (service role, which bypasses row-level security).
-- Not part of the 30-day news purge. Safe to run more than once.

create table if not exists public.ai_briefs (
  edition_day date primary key,                -- the Friday the edition belongs to (India time)
  status text not null default 'pending' check (status in ('pending', 'ready')),
  attempts integer not null default 0,         -- runs started for this edition
  edition jsonb,                               -- findings and optional dated notice; null until ready
  model text,
  cost_usd numeric(8, 4) not null default 0,   -- total of every attempt
  published_at timestamptz,
  updated_at timestamptz not null default now(),
  check (status <> 'ready' or edition is not null)
);

alter table public.ai_briefs enable row level security;

drop policy if exists news_read on public.ai_briefs;
create policy news_read on public.ai_briefs for select to authenticated using (public.is_allowed());
