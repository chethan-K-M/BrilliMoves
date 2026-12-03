import Link from "next/link";
import "./profile.css";
import { redirect } from "next/navigation";
import { createClient } from "../../lib/supabase/server";

async function signOutAction() {
  "use server";

  const supabase = await createClient();
  await supabase.auth.signOut();
  redirect("/");
}

export default async function ProfilePage() {
  const supabase = await createClient();
  const {
    data: { user },
    error,
  } = await supabase.auth.getUser();

  if (error || !user) redirect("/login");

  const { data: profile } = await supabase
    .from("profiles")
    .select("display_name, username, avatar_url")
    .eq("id", user.id)
    .maybeSingle();

  const displayName =
    profile?.display_name?.trim() ||
    (typeof user.user_metadata?.display_name === "string"
      ? user.user_metadata.display_name.trim()
      : "") ||
    user.email?.split("@")[0] ||
    "Chess player";

  const username =
    profile?.username?.trim() ||
    (typeof user.user_metadata?.username === "string"
      ? user.user_metadata.username.trim()
      : "") ||
    user.email?.split("@")[0] ||
    "player";
  const avatarUrl =
    profile?.avatar_url ||
    (typeof user.user_metadata?.avatar_url === "string"
      ? user.user_metadata.avatar_url
      : "");
  const initials = displayName
    .split(/\s+/)
    .map((part: string) => part[0])
    .join("")
    .slice(0, 2)
    .toUpperCase();

  const memberSince = new Intl.DateTimeFormat("en", {
    day: "numeric",
    month: "short",
    year: "numeric",
  }).format(new Date(user.created_at));

  const emailVerified = Boolean(user.email_confirmed_at);

  const { data: playerRatingRows, error: playerRatingsError } = await supabase
    .from("player_ratings")
    .select("game_mode, rating, games_played, wins, draws, losses")
    .eq("user_id", user.id);

  const ratingByMode = new Map<
    string,
    { rating: number; games_played: number; wins: number; draws: number; losses: number }
  >((playerRatingRows ?? []).map((row) => [row.game_mode, row] as const));

  const ratings = [
    { mode: "rapid", label: "RAPID", symbol: "◷", tone: "teal" },
    { mode: "blitz", label: "BLITZ", symbol: "ϟ", tone: "gold" },
    { mode: "bullet", label: "BULLET", symbol: "➤", tone: "blue" },
  ].map((mode) => {
    const rating = ratingByMode.get(mode.mode);
    return {
      ...mode,
      value: rating
        ? Number(rating.rating).toLocaleString("en-US")
        : playerRatingsError
          ? "—"
          : "1,200",
      note: rating
        ? `${rating.games_played} games · ${rating.wins} wins · ${rating.draws} draws`
        : playerRatingsError
          ? "Rating temporarily unavailable"
          : "Provisional · 0 games",
    };
  }).concat([
    { mode: "puzzles", label: "PUZZLES", symbol: "♟", value: "Ready?", note: "Train your tactics", tone: "orange" },
  ]);

  const { data: completedGames } = await supabase.from("games")
    .select("id, room_id, moves, result, updated_at")
    .not("result", "is", null)
    .order("updated_at", { ascending: false })
    .limit(50);
  const roomIds = Array.from(new Set((completedGames || []).map((game) => game.room_id).filter(Boolean)));
  const { data: historyRooms } = roomIds.length
    ? await supabase.from("game_rooms").select("id, game_mode, host_player_id, guest_player_id").in("id", roomIds)
    : { data: [] };
  const roomById = new Map((historyRooms || []).map((room) => [room.id, room]));
  const opponentIds = Array.from(new Set((historyRooms || []).map((room) => room.host_player_id === user.id ? room.guest_player_id : room.host_player_id).filter(Boolean)));
  const { data: opponentProfiles } = opponentIds.length
    ? await supabase.from("profiles").select("id, display_name, username").in("id", opponentIds)
    : { data: [] };
  const opponentById = new Map((opponentProfiles || []).map((item) => [item.id, item]));
  const { data: offlineGames } = await supabase.from("offline_games")
    .select("id, player_color, difficulty, moves, result, termination, created_at")
    .eq("user_id", user.id)
    .order("created_at", { ascending: false })
    .limit(50);
  const history = (completedGames || []).map((game) => {
    const room = roomById.get(game.room_id);
    const opponentId = room && (room.host_player_id === user.id ? room.guest_player_id : room.host_player_id);
    const opponent = opponentId ? opponentById.get(opponentId) : null;
    const result = String(game.result || "");
    const draw = /^draw/i.test(result);
    const winnerPrefix = room && room.host_player_id === user.id ? "white wins" : "black wins";
    const won = result.toLowerCase().startsWith(winnerPrefix);
    return { id: game.id, mode: room ? room.game_mode.toUpperCase() : "CHESS", opponent: (opponent && opponent.display_name) || (opponent && opponent.username ? "@" + opponent.username : "Opponent"), outcome: draw ? "DRAW" : won ? "WIN" : "LOSS", result: result, date: new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(game.updated_at)), moves: Array.isArray(game.moves) ? game.moves.length : 0 };
  });
  return (
    <main className="bm-profile-page">
      <div className="bm-profile-wrap">
        <section className="bm-profile-hero" id="overview">
          <div className="bm-profile-identity">
            <div className="bm-profile-avatar" aria-label={`Avatar for ${displayName}`}>
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img src={avatarUrl} alt={`${displayName}'s profile picture`} />
              ) : (
                initials
              )}
              <span className="bm-avatar-crown">♛</span>
            </div>
            <div className="bm-profile-heading">
              <div className="bm-profile-name-row">
                <h1>{displayName}</h1>
                <span className="bm-member-chip">BRILLIMOVES MEMBER</span>
              </div>
              <p className="bm-profile-handle">@{username}</p>
              <p className="bm-profile-email">{user.email || "No email available"}</p>
              <div className="bm-profile-meta">
                <span><i className="bm-online-dot" /> {emailVerified ? "Verified account" : "Verification pending"}</span>
                <span>Joined {memberSince}</span>
              </div>
            </div>
          </div>
          <div className="bm-profile-hero-actions">
            <Link href="/profile/edit" className="bm-profile-signout">Edit profile</Link>
            <Link href="/play" className="bm-profile-primary">Play chess <span>↗</span></Link>
            <form action={signOutAction}>
              <button type="submit" className="bm-profile-signout">Sign out</button>
            </form>
          </div>
        </section>

        <nav className="bm-profile-tabs" aria-label="Profile sections">
          <a className="is-active" href="#overview">Overview</a>
          <Link href="/play">Play</Link>
          <Link href="/analysis">Analysis</Link>
          <Link href="/puzzles">Puzzles</Link>
          <a href="#game-history">Game history</a>
          <a href="#account">Account</a>
        </nav>

        <div className="bm-profile-layout">
          <div className="bm-profile-main">
            <section className="bm-rating-grid" aria-label="Chess ratings">
              {ratings.map((rating) => (
                <article className={`bm-rating-card tone-${rating.tone}`} key={rating.label}>
                  <div className="bm-rating-top">
                    <span className="bm-rating-symbol">{rating.symbol}</span>
                    <span>{rating.label}</span>
                  </div>
                  <div className="bm-rating-value">{rating.value}</div>
                  <p>{rating.note}</p>
                  {rating.label === "PUZZLES" ? (
                    <Link href="/puzzles" className="bm-rating-link">Start solving ↗</Link>
                  ) : (
                    <span className="bm-rating-foot">Play games to build your rating</span>
                  )}
                </article>
              ))}
            </section>
            <div className="bm-rating-grid-link">
              <Link href="/leaderboard">View all player rankings <span>↗</span></Link>
            </div>

            <section className="bm-dashboard-panel bm-daily-panel">
              <div className="bm-panel-heading">
                <div>
                  <span className="bm-section-kicker">KEEP YOUR MOMENTUM</span>
                  <h2>Daily practice</h2>
                </div>
                <span className="bm-panel-count">TODAY</span>
              </div>
              <div className="bm-empty-state">
                <div className="bm-empty-icon">♞</div>
                <div>
                  <h3>Your next move starts here.</h3>
                  <p>You haven't started a session today. Play a game or solve a puzzle to get going.</p>
                </div>
                <div className="bm-empty-actions">
                  <Link href="/play" className="bm-small-primary">Play now</Link>
                  <Link href="/puzzles" className="bm-small-secondary">Solve puzzles</Link>
                </div>
              </div>
            </section>

            <section className="bm-dashboard-panel" id="offline-game-history">
              <div className="bm-panel-heading">
                <div><span className="bm-section-kicker">AGAINST STOCKFISH</span><h2>Offline games</h2></div>
                <Link href="/play" className="bm-panel-link">Play again ↗</Link>
              </div>
              {(offlineGames || []).length ? (
                <div className="bm-history-list">
                  {(offlineGames || []).map((game) => (
                    <article className="bm-history-row" key={game.id}>
                      <span className={"bm-history-result " + (game.result.toLowerCase().startsWith("draw") ? "draw" : game.result.toLowerCase().startsWith(game.player_color + " wins") ? "win" : "loss")}>{game.result.toLowerCase().startsWith("draw") ? "DRAW" : game.result.toLowerCase().startsWith(game.player_color + " wins") ? "WIN" : "LOSS"}</span>
                      <div className="bm-history-opponent"><strong>vs Stockfish · Level {game.difficulty}</strong><small>{game.player_color.toUpperCase()} · {Array.isArray(game.moves) ? game.moves.length : 0} plies · {new Intl.DateTimeFormat("en", { day: "numeric", month: "short", year: "numeric", hour: "numeric", minute: "2-digit" }).format(new Date(game.created_at))}</small></div>
                      <span className="bm-history-detail">{game.result}</span>
                      <Link href={"/profile/games/" + game.id} className="bm-panel-link">Replay ↗</Link>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="bm-history-empty"><span className="bm-history-piece">♞</span><div><h3>No offline games saved yet</h3><p>Completed games against Stockfish will appear here.</p></div></div>
              )}
            </section>
            <section className="bm-dashboard-panel" id="game-history">
              <div className="bm-panel-heading">
                <div>
                  <span className="bm-section-kicker">YOUR CHESS JOURNEY</span>
                  <h2>Game history</h2>
                </div>
                <Link href="/play" className="bm-panel-link">Play a game ↗</Link>
              </div>
              {history.length ? (
                <div className="bm-history-list">
                  {history.map((game) => (
                    <article className="bm-history-row" key={game.id}>
                      <span className={"bm-history-result " + game.outcome.toLowerCase()}>{game.outcome}</span>
                      <div className="bm-history-opponent"><strong>vs {game.opponent}</strong><small>{game.mode} · {game.moves} moves · {game.date}</small></div>
                      <span className="bm-history-detail">{game.result}</span>
                    </article>
                  ))}
                </div>
              ) : (
                <div className="bm-history-empty"><span className="bm-history-piece">♜</span><div><h3>No completed games yet</h3><p>Your completed multiplayer games will appear here.</p></div></div>
              )}
            </section>
          </div>

          <aside className="bm-profile-sidebar">
            <section className="bm-side-card bm-progress-card">
              <div className="bm-side-feature">
                <span className="bm-side-emoji">🔥</span>
                <div><h3>Your streak</h3><p>Start your first practice day</p></div>
              </div>
              <div className="bm-side-divider" />
              <div className="bm-side-feature">
                <span className="bm-side-emoji">🏆</span>
                <div><h3>BrilliMoves league</h3><p>Unranked · Keep practising</p></div>
              </div>
            </section>

            <section className="bm-board-theme-card">
              <div className="bm-mini-board" aria-hidden="true">
                {Array.from({ length: 16 }, (_, index) => (
                  <span className={(Math.floor(index / 4) + index) % 2 === 0 ? "light" : "dark"} key={index}>
                    {({ 3: "♛", 6: "♟", 9: "♙", 12: "♖" } as Record<number, string>)[index] || ""}
                  </span>
                ))}
              </div>
              <div className="bm-board-theme-copy"><strong>Your board, your style.</strong><span>Explore chess in BrilliMoves</span></div>
            </section>

            <section className="bm-side-card bm-friends-card">
              <span className="bm-section-kicker">PLAY TOGETHER</span>
              <h3>Friends</h3>
              <p>Challenge friends and share your chess journey. Social features are coming to BrilliMoves.</p>
              <Link href="/play" className="bm-small-secondary bm-side-full-link">Play a game instead</Link>
            </section>

            <section className="bm-account-card" id="account">
              <span className="bm-section-kicker">ACCOUNT DETAILS</span>
              <div className="bm-account-row"><span>Email status</span><strong className={emailVerified ? "verified" : "pending"}>{emailVerified ? "Verified" : "Pending"}</strong></div>
              <div className="bm-account-row"><span>Member since</span><strong>{memberSince}</strong></div>
              <div className="bm-account-row"><span>Account email</span><strong className="bm-account-email">{user.email}</strong></div>
              <form action={signOutAction}>
                <button type="submit" className="bm-account-logout">Sign out of BrilliMoves</button>
              </form>
            </section>
          </aside>
        </div>
      </div>

    </main>
  );
}
