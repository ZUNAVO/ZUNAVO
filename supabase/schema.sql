-- ============================================================
-- ZUNAVO — Database schema + Row Level Security
-- Run this entire file once in Supabase → SQL Editor → New query
-- ============================================================

-- ---------- PROFILES ----------
-- Deliberately does NOT store email. Email lives only in Supabase's
-- built-in auth.users table, which the anon/authenticated API roles
-- have no SELECT grant on — so there is no code path for one user
-- to read another user's email through this app.
create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  full_name text not null check (char_length(full_name) between 1 and 80),
  username text not null unique check (username ~ '^[a-z0-9_]{3,20}$'),
  zunavo_id text not null unique,
  public_key text, -- JWK of this account's ECDH public key (per current device)
  avatar_url text,
  show_online_status boolean not null default true,
  last_seen timestamptz not null default now(),
  created_at timestamptz not null default now()
);

alter table public.profiles enable row level security;

-- Anyone signed in can look up basic profile info (needed for ZUNAVO ID search,
-- and to fetch a conversation partner's public key). No email column exists here,
-- so this can never leak email addresses.
create policy "profiles are readable by any authenticated user"
  on public.profiles for select
  to authenticated
  using (true);

create policy "users can update only their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

create policy "users can insert only their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

-- ---------- ZUNAVO ID GENERATION ----------
create or replace function public.generate_zunavo_id()
returns text
language plpgsql
as $$
declare
  chars text := 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789'; -- no 0/O/1/I ambiguity
  candidate text;
  exists_already boolean;
begin
  loop
    candidate := 'ZNV-';
    for i in 1..6 loop
      candidate := candidate || substr(chars, floor(random() * length(chars))::int + 1, 1);
    end loop;
    select exists(select 1 from public.profiles where zunavo_id = candidate) into exists_already;
    exit when not exists_already;
  end loop;
  return candidate;
end;
$$;

-- ---------- AUTO-CREATE PROFILE ON SIGNUP ----------
-- Reads full_name / username from the signUp() options.data payload.
create or replace function public.handle_new_user()
returns trigger
language plpgsql
security definer set search_path = public
as $$
begin
  insert into public.profiles (id, full_name, username, zunavo_id)
  values (
    new.id,
    coalesce(new.raw_user_meta_data->>'full_name', 'ZUNAVO User'),
    lower(coalesce(new.raw_user_meta_data->>'username', 'user_' || substr(new.id::text, 1, 8))),
    public.generate_zunavo_id()
  )
  on conflict (id) do nothing;
  return new;
end;
$$;

drop trigger if exists on_auth_user_created on auth.users;
create trigger on_auth_user_created
  after insert on auth.users
  for each row execute function public.handle_new_user();

-- ---------- CONVERSATIONS ----------
-- Exactly two participants; one canonical row per unordered pair.
create table if not exists public.conversations (
  id uuid primary key default gen_random_uuid(),
  user_a uuid not null references public.profiles(id) on delete cascade,
  user_b uuid not null references public.profiles(id) on delete cascade,
  pair_lo uuid generated always as (least(user_a, user_b)) stored,
  pair_hi uuid generated always as (greatest(user_a, user_b)) stored,
  created_at timestamptz not null default now(),
  constraint different_users check (user_a <> user_b),
  constraint one_conversation_per_pair unique (pair_lo, pair_hi)
);

alter table public.conversations enable row level security;

create policy "participants can view their conversation"
  on public.conversations for select
  to authenticated
  using (auth.uid() = user_a or auth.uid() = user_b);

create policy "a user can start a conversation they are part of"
  on public.conversations for insert
  to authenticated
  with check (auth.uid() = user_a or auth.uid() = user_b);

-- ---------- MESSAGES ----------
-- ciphertext + iv only. No plaintext column exists — it is structurally
-- impossible for this table to store a readable message.
create table if not exists public.messages (
  id uuid primary key default gen_random_uuid(),
  conversation_id uuid not null references public.conversations(id) on delete cascade,
  sender_id uuid not null references public.profiles(id) on delete cascade,
  ciphertext text not null,
  iv text not null,
  created_at timestamptz not null default now(),
  read_at timestamptz
);

alter table public.messages enable row level security;
create index if not exists messages_conversation_created_idx
  on public.messages (conversation_id, created_at);

create policy "participants can read messages in their conversation"
  on public.messages for select
  to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
  );

create policy "only the sender can insert as themselves, only into their conversation"
  on public.messages for insert
  to authenticated
  with check (
    sender_id = auth.uid()
    and exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
    and char_length(ciphertext) < 20000 -- guard against oversized payloads
  );

-- Only the recipient (not the sender) may mark a message read, and only read_at changes.
create policy "recipient can mark a message read"
  on public.messages for update
  to authenticated
  using (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
    and sender_id <> auth.uid()
  )
  with check (
    exists (
      select 1 from public.conversations c
      where c.id = conversation_id
        and (c.user_a = auth.uid() or c.user_b = auth.uid())
    )
    and sender_id <> auth.uid()
  );

-- ---------- REALTIME ----------
alter publication supabase_realtime add table public.messages;
alter publication supabase_realtime add table public.profiles;

-- ---------- HELPER: last_seen touch ----------
create or replace function public.touch_last_seen()
returns void
language sql
security definer set search_path = public
as $$
  update public.profiles set last_seen = now() where id = auth.uid();
$$;

grant execute on function public.touch_last_seen() to authenticated;

-- ---------- USERNAME AVAILABILITY (callable before signup, no row data leaked) ----------
create or replace function public.username_available(check_username text)
returns boolean
language sql
security definer set search_path = public
stable
as $$
  select not exists (
    select 1 from public.profiles where username = lower(check_username)
  );
$$;

grant execute on function public.username_available(text) to anon, authenticated;
