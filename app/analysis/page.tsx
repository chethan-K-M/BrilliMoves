import type { Metadata } from "next";
import { notFound, redirect } from "next/navigation";
import AnalysisBoard from "../../components/AnalysisBoard";
import { createClient } from "../../lib/supabase/server";

export const metadata: Metadata = {
  title: "Game Analysis | BrilliMoves",
  description:
    "Review chess games, explore Stockfish evaluations, compare moves, and improve your chess decisions.",
};

export default async function AnalysisPage({
  searchParams,
}: {
  searchParams: { gameId?: string };
}) {
  let initialPgn = "";

  if (searchParams.gameId) {
    const supabase = await createClient();
    const {
      data: { user },
      error: authError,
    } = await supabase.auth.getUser();

    if (authError || !user) redirect("/login");

    const { data: game, error } = await supabase
      .from("offline_games")
      .select("pgn")
      .eq("id", searchParams.gameId)
      .eq("user_id", user.id)
      .maybeSingle();

    if (error || !game) notFound();
    initialPgn = game.pgn;
  }

  return (
    <main className="analysis-page">
      <AnalysisBoard initialPgn={initialPgn} />
    </main>
  );
}
