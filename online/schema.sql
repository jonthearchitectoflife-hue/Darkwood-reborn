-- Apply in a separate Supabase staging project first.
create table public.dw_characters (
 id uuid primary key default gen_random_uuid(),
 owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 name text not null check (char_length(name) between 1 and 32),
 snapshot jsonb not null default '{}'::jsonb check (octet_length(snapshot::text)<65536),
 updated_at timestamptz not null default now()
);
alter table public.dw_characters enable row level security;
create policy own_characters on public.dw_characters for all to authenticated using (owner_id=auth.uid()) with check (owner_id=auth.uid());
create table public.dw_presence (
 owner_id uuid primary key references auth.users(id) on delete cascade default auth.uid(),
 name text not null check(char_length(name) between 1 and 32),
 x real not null check(x between -2000 and 3000),
 y real not null check(y between -1600 and 2400),
 seen_at timestamptz not null default now()
);
alter table public.dw_presence enable row level security;
create policy read_presence on public.dw_presence for select to authenticated using(seen_at>now()-interval '60 seconds');
create policy insert_presence on public.dw_presence for insert to authenticated with check(owner_id=auth.uid());
create policy update_presence on public.dw_presence for update to authenticated using(owner_id=auth.uid()) with check(owner_id=auth.uid());
create policy delete_presence on public.dw_presence for delete to authenticated using(owner_id=auth.uid());
create table public.dw_chat (
 id bigint generated always as identity primary key,
 owner_id uuid not null references auth.users(id) on delete cascade default auth.uid(),
 message text not null check(char_length(message) between 1 and 240),
 sent_at timestamptz not null default now()
);
alter table public.dw_chat enable row level security;
create policy read_chat on public.dw_chat for select to authenticated using(true);
create policy send_chat on public.dw_chat for insert to authenticated with check(owner_id=auth.uid());
-- Snapshots and presence are client-reported; never use them as authoritative combat or economy state.
