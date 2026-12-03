import Link from "next/link";
import { createClient } from "../../lib/supabase/server";
import "./leaderboard.css";

type GameMode = "rapid" | "blitz" | "bullet";

const modes: { id: GameMode; label: string; symbol: string; description: string }[] = [
  { id: "rapid", label: "Rapid", symbol: "◷", description: "Longer games. Deeper plans." },
  { id: "blitz", label: "Blitz", symbol: "ϟ", description: "Fast decisions. Sharp tactics." },
  { id: "bullet", label: "Bullet", symbol: "➤", description: "Every second counts." },
];

type LeaderboardRow = {
  user_id: string;
  game_mode: GameMode;
  rating: number;
  games_played: number;
  wins: number;
  draws: number;
  losses: number;
};

type PlayerProfile = {
  id: string;
  username: string | null;
  display_name: string | null;
  avatar_url: string | null;
};

export default async function LeaderboardPage({
  searchParams,
}: {
  searchParams?: { mode?: string };
}) {
  const requestedMode = searchParams?.mode?.toLowerCase();
  const activeMode: GameMode =
    requestedMode === "blitz" || requestedMode === "bullet" ? requestedMode : "rapid";
  const activeTab = modes.find((mode) => mode.id === activeMode)!;

  const supabase = await createClient();
  const { data: ratingData, error: ratingsError } = await supabase
    .from("player_ratings")
    .select("user_id, game_mode, rating, games_played, wins, draws, losses")
    .eq("game_mode", activeMode)
    .order("rating", { ascending: false })
    .order("games_played", { ascending: false })
    .limit(100);

  const ratings = (ratingData ?? []) as LeaderboardRow[];
  const playerIds = ratings.map((row) => row.user_id);
  let profiles: PlayerProfile[] = [];

  if (playerIds.length > 0) {
    const { data: profileData } = await supabase
      .from("profiles")
      .select("id, username, display_name, avatar_url")
      .in("id", playerIds);
    profiles = (profileData ?? []) as PlayerProfile[];
  }

  const profileById = new Map(profiles.map((profile) => [profile.id, profile]));
  const players = ratings.map((rating, index) => {
    const profile = profileById.get(rating.user_id);
    const name =
      profile?.display_name?.trim() ||
      profile?.username?.trim() ||
      "BrilliMoves player";
    return {
      ...rating,
      rank: index + 1,
      name,
      username: profile?.username?.trim() || "",
      avatarUrl: profile?.avatar_url || "",
      initials: name
        .split(/\s+/)
        .map((part) => part[0])
        .join("")
        .slice(0, 2)
        .toUpperCase(),
      winRate:
        rating.games_played > 0
          ? Math.round((rating.wins / rating.games_played) * 100)
          : 0,
    };
  });

  const podium = players.slice(0, 3);

  return (
    <main className="bm-leaderboard-page">
      <div className="bm-leaderboard-wrap">
        <header className="bm-leaderboard-hero">
          <span className="bm-leaderboard-kicker">THE BRILLIMOVES ARENA</span>
          <h1>Leaderboard<span>.</span></h1>
          <p>Compete, climb the rankings, and make every game count.</p>
          <div className="bm-leaderboard-hero-meta">
            <span><i /> Live player rankings</span>
            <span>Up to 100 players shown</span>
          </div>
        </header>

        <nav className="bm-leaderboard-modes" aria-label="Leaderboard game mode">
          {modes.map((mode) => (
            <Link
              key={mode.id}
              href={`/leaderboard?mode=${mode.id}`}
              className={activeMode === mode.id ? "is-active" : ""}
              aria-current={activeMode === mode.id ? "page" : undefined}
            >
              <span className="bm-mode-symbol">{mode.symbol}</span>
              <span className="bm-mode-copy">
                <strong>{mode.label}</strong>
                <small>{mode.description}</small>
              </span>
              {activeMode === mode.id && <span className="bm-mode-check">✓</span>}
            </Link>
          ))}
        </nav>

        <section className="bm-leaderboard-section">
          <div className="bm-leaderboard-section-heading">
            <div>
              <span className="bm-leaderboard-eyebrow">{activeTab.label.toUpperCase()} RANKINGS</span>
              <h2>Top players</h2>
            </div>
            <span className="bm-player-count">{players.length} ranked {players.length === 1 ? "player" : "players"}</span>
          </div>

          {ratingsError ? (
            <div className="bm-leaderboard-empty">
              <span className="bm-empty-chess">♟</span>
              <h3>Rankings are temporarily unavailable</h3>
              <p>We couldn't load the {activeTab.label.toLowerCase()} ratings. Please refresh and try again.</p>
            </div>
          ) : players.length === 0 ? (
            <div className="bm-leaderboard-empty">
              <span className="bm-empty-chess">♔</span>
              <h3>The {activeTab.label} race starts here</h3>
              <p>No rated games have been completed in this category yet. Finish a multiplayer game to earn your first rating and appear here.</p>
              <Link href="/multiplayer" className="bm-leaderboard-play">Find a game <span>↗</span></Link>
            </div>
          ) : (
            <>
              {podium.length > 0 && (
                <div className="bm-podium" aria-label="Top three players">
                  {podium.map((player) => (
                    <article className={`bm-podium-card rank-${player.rank}`} key={player.user_id}>
                      <span className="bm-podium-medal">{player.rank === 1 ? "♛" : player.rank === 2 ? "♜" : "♞"}</span>
                      <span className="bm-podium-rank">#{player.rank}</span>
                      <div className="bm-player-avatar">
                        {player.avatarUrl ? (
                          // eslint-disable-next-line @next/next/no-img-element
                          <img src={player.avatarUrl} alt="" />
                        ) : player.initials}
                      </div>
                      <strong className="bm-podium-name">{player.name}</strong>
                      {player.username && <span className="bm-podium-handle">@{player.username}</span>}
                      <span className="bm-podium-rating">{player.rating.toLocaleString("en-US")}</span>
                      <small>RATING</small>
                    </article>
                  ))}
                </div>
              )}

              <div className="bm-ranking-table-wrap">
                <table className="bm-ranking-table">
                  <thead>
                    <tr>
                      <th scope="col">Rank</th>
                      <th scope="col">Player</th>
                      <th scope="col">Rating</th>
                      <th scope="col">Games</th>
                      <th scope="col">W / D / L</th>
                      <th scope="col">Win rate</th>
                    </tr>
                  </thead>
                  <tbody>
                    {players.map((player) => (
                      <tr key={player.user_id}>
                        <td><span className={player.rank <= 3 ? "bm-table-rank top-rank" : "bm-table-rank"}>#{player.rank}</span></td>
                        <td>
                          <div className="bm-table-player">
                            <span className="bm-table-avatar">
                              {player.avatarUrl ? (
                                // eslint-disable-next-line @next/next/no-img-element
                                <img src={player.avatarUrl} alt="" />
                              ) : player.initials}
                            </span>
                            <span><strong>{player.name}</strong>{player.username && <small>@{player.username}</small>}</span>
                          </div>
                        </td>
                        <td><strong className="bm-table-rating">{player.rating.toLocaleString("en-US")}</strong></td>
                        <td>{player.games_played}</td>
                        <td><span className="bm-record"><b>{player.wins}</b> / {player.draws} / <i>{player.losses}</i></span></td>
                        <td><span className="bm-win-rate">{player.winRate}%</span></td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </>
          )}
        </section>

        <footer className="bm-leaderboard-footer">
          <span>Ratings update automatically when multiplayer games finish.</span>
          <Link href="/multiplayer">Play multiplayer <span>↗</span></Link>
        </footer>
      </div>
    </main>
  );
}
