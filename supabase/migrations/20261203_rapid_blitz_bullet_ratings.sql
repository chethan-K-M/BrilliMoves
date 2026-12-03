-- BrilliMoves Phase 3: multiplayer Elo ratings for Rapid, Blitz and Bullet.
-- Run this migration in the Supabase SQL Editor as:
-- BrilliMoves_Rapid_Blitz_Bullet_Ratings_20261203

create table if not exists public.player_ratings (
  user_id uuid not null references public.profiles(id) on delete cascade,
  game_mode text not null check (game_mode in ('rapid', 'blitz', 'bullet')),
  rating integer not null default 1200 check (rating >= 0),
  games_played integer not null default 0 check (games_played >= 0),
  wins integer not null default 0 check (wins >= 0),
  draws integer not null default 0 check (draws >= 0),
  losses integer not null default 0 check (losses >= 0),
  updated_at timestamptz not null default now(),
  primary key (user_id, game_mode),
  constraint player_ratings_result_totals
    check (games_played = wins + draws + losses)
);

create table if not exists public.game_rating_events (
  game_id uuid primary key,
  game_mode text not null check (game_mode in ('rapid', 'blitz', 'bullet')),
  white_player_id uuid not null references public.profiles(id) on delete cascade,
  black_player_id uuid not null references public.profiles(id) on delete cascade,
  white_rating_change integer not null,
  black_rating_change integer not null,
  created_at timestamptz not null default now()
);

alter table public.player_ratings enable row level security;
alter table public.game_rating_events enable row level security;

drop policy if exists "Player ratings are publicly readable" on public.player_ratings;
create policy "Player ratings are publicly readable"
  on public.player_ratings for select
  using (true);

revoke all on table public.player_ratings from anon, authenticated;
grant select on table public.player_ratings to anon, authenticated;

revoke all on table public.game_rating_events from anon, authenticated;

create index if not exists player_ratings_leaderboard_idx
  on public.player_ratings (game_mode, rating desc, games_played desc);

create or replace function public.apply_brillimoves_game_rating()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
declare
  room_record record;
  white_rating integer;
  black_rating integer;
  white_score numeric;
  expected_white numeric;
  white_change integer;
  black_change integer;
  claimed_game_id uuid;
begin
  if old.result is not null or new.result is null then
    return new;
  end if;

  select gr.game_mode, gr.host_player_id, gr.guest_player_id
    into room_record
  from public.game_rooms gr
  where gr.id = new.room_id;

  if not found
    or room_record.game_mode not in ('rapid', 'blitz', 'bullet')
    or room_record.host_player_id is null
    or room_record.guest_player_id is null
    or room_record.host_player_id = room_record.guest_player_id then
    return new;
  end if;

  if new.result ilike 'draw%' then
    white_score := 0.5;
  elsif new.result ilike 'white wins%' then
    white_score := 1;
  elsif new.result ilike 'black wins%' then
    white_score := 0;
  else
    return new;
  end if;

  -- Serialize rating calculations within a time-control category.
  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('brillimoves_ratings_' || room_record.game_mode)
  );

  -- The event key makes processing idempotent if a completion request is retried.
  insert into public.game_rating_events (
    game_id, game_mode, white_player_id, black_player_id,
    white_rating_change, black_rating_change
  )
  values (
    new.id, room_record.game_mode, room_record.host_player_id,
    room_record.guest_player_id, 0, 0
  )
  on conflict (game_id) do nothing
  returning game_id into claimed_game_id;

  if claimed_game_id is null then
    return new;
  end if;

  insert into public.player_ratings (user_id, game_mode)
  values
    (room_record.host_player_id, room_record.game_mode),
    (room_record.guest_player_id, room_record.game_mode)
  on conflict (user_id, game_mode) do nothing;

  select pr.rating into white_rating
  from public.player_ratings pr
  where pr.user_id = room_record.host_player_id
    and pr.game_mode = room_record.game_mode
  for update;

  select pr.rating into black_rating
  from public.player_ratings pr
  where pr.user_id = room_record.guest_player_id
    and pr.game_mode = room_record.game_mode
  for update;

  expected_white := 1 / (
    1 + pg_catalog.power(10::numeric, (black_rating - white_rating)::numeric / 400)
  );
  white_change := pg_catalog.round(32 * (white_score - expected_white))::integer;
  black_change := -white_change;

  update public.player_ratings
  set
    rating = pg_catalog.greatest(0, rating + white_change),
    games_played = games_played + 1,
    wins = wins + case when white_score = 1 then 1 else 0 end,
    draws = draws + case when white_score = 0.5 then 1 else 0 end,
    losses = losses + case when white_score = 0 then 1 else 0 end,
    updated_at = now()
  where user_id = room_record.host_player_id
    and game_mode = room_record.game_mode;

  update public.player_ratings
  set
    rating = pg_catalog.greatest(0, rating + black_change),
    games_played = games_played + 1,
    wins = wins + case when white_score = 0 then 1 else 0 end,
    draws = draws + case when white_score = 0.5 then 1 else 0 end,
    losses = losses + case when white_score = 1 then 1 else 0 end,
    updated_at = now()
  where user_id = room_record.guest_player_id
    and game_mode = room_record.game_mode;

  update public.game_rating_events
  set
    white_rating_change = white_change,
    black_rating_change = black_change
  where game_id = new.id;

  return new;
end;
$$;

drop trigger if exists games_apply_brillimoves_rating on public.games;
create trigger games_apply_brillimoves_rating
  after update of result on public.games
  for each row
  when (old.result is null and new.result is not null)
  execute function public.apply_brillimoves_game_rating();
