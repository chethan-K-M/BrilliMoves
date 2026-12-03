-- BrilliMoves Phase 2: public player profiles and unique usernames
-- Save/run this migration in the Supabase SQL Editor as:
-- BrilliMoves_Player_Profiles_and_Unique_Usernames_20261203

create table if not exists public.profiles (
  id uuid primary key references auth.users(id) on delete cascade,
  username text not null,
  display_name text not null default 'Chess player',
  avatar_url text,
  created_at timestamptz not null default now(),
  updated_at timestamptz not null default now(),
  constraint profiles_username_format
    check (username ~ '^[a-z0-9_]{3,20}$')
);

create unique index if not exists profiles_username_lower_unique
  on public.profiles (lower(username));

alter table public.profiles enable row level security;

drop policy if exists "Public profiles are viewable by everyone" on public.profiles;
create policy "Public profiles are viewable by everyone"
  on public.profiles for select
  using (true);

drop policy if exists "Users can insert their own profile" on public.profiles;
create policy "Users can insert their own profile"
  on public.profiles for insert
  to authenticated
  with check (auth.uid() = id);

drop policy if exists "Users can update their own profile" on public.profiles;
create policy "Users can update their own profile"
  on public.profiles for update
  to authenticated
  using (auth.uid() = id)
  with check (auth.uid() = id);

-- Backfill existing accounts. Keep valid usernames where possible; append a
-- short account-specific suffix when a username is missing or already taken.
do $$
declare
  account record;
  base_name text;
  chosen_name text;
begin
  for account in
    select id, email, raw_user_meta_data, created_at
    from auth.users
    order by created_at, id
  loop
    base_name := lower(regexp_replace(
      coalesce(
        account.raw_user_meta_data ->> 'username',
        split_part(coalesce(account.email, ''), '@', 1),
        'player'
      ),
      '[^a-z0-9_]', '', 'g'
    ));

    if length(base_name) < 3 then
      base_name := 'player';
    end if;

    base_name := left(base_name, 20);
    chosen_name := base_name;

    if exists (
      select 1 from public.profiles p
      where lower(p.username) = lower(chosen_name)
        and p.id <> account.id
    ) then
      chosen_name := left(base_name, 11) || '_' ||
        substr(replace(account.id::text, '-', ''), 1, 8);
    end if;

    insert into public.profiles (
      id, username, display_name, avatar_url, created_at, updated_at
    )
    values (
      account.id,
      chosen_name,
      coalesce(
        nullif(btrim(account.raw_user_meta_data ->> 'display_name'), ''),
        nullif(split_part(coalesce(account.email, ''), '@', 1), ''),
        'Chess player'
      ),
      nullif(account.raw_user_meta_data ->> 'avatar_url', ''),
      coalesce(account.created_at, now()),
      now()
    )
    on conflict (id) do nothing;
  end loop;
end;
$$;

create or replace function public.handle_new_brillimoves_profile()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  base_name text;
  chosen_name text;
begin
  base_name := lower(regexp_replace(
    coalesce(
      new.raw_user_meta_data ->> 'username',
      split_part(coalesce(new.email, ''), '@', 1),
      'player'
    ),
    '[^a-z0-9_]', '', 'g'
  ));

  if length(base_name) < 3 then
    base_name := 'player';
  end if;

  base_name := left(base_name, 20);
  chosen_name := base_name;

  if exists (
    select 1 from public.profiles p
    where lower(p.username) = lower(chosen_name)
  ) then
    chosen_name := left(base_name, 11) || '_' ||
      substr(replace(new.id::text, '-', ''), 1, 8);
  end if;

  insert into public.profiles (id, username, display_name, avatar_url)
  values (
    new.id,
    chosen_name,
    coalesce(
      nullif(btrim(new.raw_user_meta_data ->> 'display_name'), ''),
      nullif(split_part(coalesce(new.email, ''), '@', 1), ''),
      'Chess player'
    ),
    nullif(new.raw_user_meta_data ->> 'avatar_url', '')
  )
  on conflict (id) do nothing;

  return new;
end;
$$;

drop trigger if exists on_auth_user_created_brillimoves_profile on auth.users;
create trigger on_auth_user_created_brillimoves_profile
  after insert on auth.users
  for each row execute procedure public.handle_new_brillimoves_profile();

create or replace function public.set_profile_updated_at()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at = now();
  return new;
end;
$$;

drop trigger if exists profiles_set_updated_at on public.profiles;
create trigger profiles_set_updated_at
  before update on public.profiles
  for each row execute procedure public.set_profile_updated_at();
