-- BrilliMoves rating trigger fix and safe backfill.
-- Run in Supabase SQL Editor as:
-- BrilliMoves_Fix_Rating_Trigger_And_Backfill_20261203

begin;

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

  perform pg_catalog.pg_advisory_xact_lock(
    pg_catalog.hashtext('brillimoves_ratings_' || room_record.game_mode)
  );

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
    rating = greatest(0, rating + white_change),
    games_played = games_played + 1,
    wins = wins + case when white_score = 1 then 1 else 0 end,
    draws = draws + case when white_score = 0.5 then 1 else 0 end,
    losses = losses + case when white_score = 0 then 1 else 0 end,
    updated_at = now()
  where user_id = room_record.host_player_id
    and game_mode = room_record.game_mode;

  update public.player_ratings
  set
    rating = greatest(0, rating + black_change),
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

-- Give every registered player a visible provisional rating in all three modes.
create or replace function public.initialize_brillimoves_player_ratings()
returns trigger
language plpgsql
security definer
set search_path = ''
as $$
begin
  insert into public.player_ratings (user_id, game_mode)
  values
    (new.id, 'rapid'),
    (new.id, 'blitz'),
    (new.id, 'bullet')
  on conflict (user_id, game_mode) do nothing;
  return new;
end;
$$;

drop trigger if exists profiles_initialize_brillimoves_ratings on public.profiles;
create trigger profiles_initialize_brillimoves_ratings
  after insert on public.profiles
  for each row
  execute function public.initialize_brillimoves_player_ratings();

insert into public.player_ratings (user_id, game_mode)
select p.id, modes.game_mode
from public.profiles p
cross join (values ('rapid'), ('blitz'), ('bullet')) as modes(game_mode)
on conflict (user_id, game_mode) do nothing;

-- Re-run rating processing for completed eligible games missing an event.
-- Process rows inside one DO statement so this works reliably in SQL editors
-- that execute script statements with separate transaction boundaries.
do $backfill$
declare
  game_record record;
begin
  for game_record in
    select g.id, g.result
    from public.games g
    join public.game_rooms gr on gr.id = g.room_id
    where g.result is not null
      and gr.game_mode in ('rapid', 'blitz', 'bullet')
      and gr.host_player_id is not null
      and gr.guest_player_id is not null
      and gr.host_player_id <> gr.guest_player_id
      and exists (select 1 from public.profiles p where p.id = gr.host_player_id)
      and exists (select 1 from public.profiles p where p.id = gr.guest_player_id)
      and not exists (
        select 1 from public.game_rating_events e where e.game_id = g.id
      )
      and (
        g.result ilike 'draw%'
        or g.result ilike 'white wins%'
        or g.result ilike 'black wins%'
      )
    for update of g
  loop
    update public.games
    set result = null
    where id = game_record.id;

    update public.games
    set result = game_record.result
    where id = game_record.id;
  end loop;
end;
$backfill$;

commit;
