import { notFound, redirect } from "next/navigation";
import { createClient } from "../../../../lib/supabase/server";
import OfflineGameReplay from "../../../../components/OfflineGameReplay";

export default async function OfflineReplayPage({
  params,
}: {
  params: { id: string };
}) {
  const supabase = await createClient();
  const { data: { user }, error } = await supabase.auth.getUser();
  if (error || !user) redirect("/login");

  const { data: game, error: gameError } = await supabase
    .from("offline_games")
    .select("pgn, player_color, result, created_at")
    .eq("id", params.id)
    .eq("user_id", user.id)
    .maybeSingle();

  if (gameError || !game) notFound();

  return (
    <OfflineGameReplay
      pgn={game.pgn}
      playerColor={game.player_color}
      result={game.result}
      createdAt={game.created_at}
      gameId={params.id}
    />
  );
}
