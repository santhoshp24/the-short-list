-- Fact-check chat: conversations and their messages. Personal data, owner-only, never purged with the news.

create table public.check_conversations (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null,
  title text not null,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now()
);
create index check_conversations_user on public.check_conversations (user_id, updated_at desc);

create table public.check_messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.check_conversations (id) on delete cascade,
  user_id uuid not null,
  role text not null check (role in ('user', 'assistant')),
  content text not null,
  verdicts text[] not null default '{}',
  sources jsonb not null default '[]',
  created_at timestamptz not null default now()
);
create index check_messages_conversation on public.check_messages (conversation_id, created_at);

alter table public.check_conversations enable row level security;
alter table public.check_messages enable row level security;

create policy own_rows on public.check_conversations for all to authenticated
  using (public.is_allowed() and user_id = auth.uid()) with check (public.is_allowed() and user_id = auth.uid());
create policy own_rows on public.check_messages for all to authenticated
  using (public.is_allowed() and user_id = auth.uid()) with check (public.is_allowed() and user_id = auth.uid());
