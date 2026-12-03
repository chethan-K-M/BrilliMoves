-- BrilliMoves: save completed offline Stockfish games.
-- Run in Supabase SQL Editor as: BrilliMoves_Offline_Game_Saving_20261203

create table if not exists public.offline_games (
  id uuid primary key default gen_random_uuid(),
  user_id uuid not null references auth.users(id) on delete cascade,
  player_color text not null check (player_color in ('white', 'black')),
  difficulty integer not null check (difficulty between 1 and 8),
  pgn text not null default '',
  final_fen text not null,
  moves jsonb not null default '[]'::jsonb,
  result text not null,
  termination text not null,
  created_at timestamptz not null default now()
);

create index if not exists offline_games_user_created_idx
  on public.offline_games (user_id, created_at desc);

alter table public.offline_games enable row level security;

drop policy if exists "Players can read their own offline games" on public.offline_games;
create policy "Players can read their own offline games"
  on public.offline_games for select to authenticated
  using (auth.uid() = user_id);

drop policy if exists "Players can save their own offline games" on public.offline_games;
create policy "Players can save their own offline games"
  on public.offline_games for insert to authenticated
  with check (auth.uid() = user_id);

grant select, insert on public.offline_games to authenticated;
