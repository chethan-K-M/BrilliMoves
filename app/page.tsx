import Link from "next/link";
import { createClient } from "../lib/supabase/server";

const tools = [
  {
    number: "01",
    title: "Play chess",
    description:
      "Play a complete game against Stockfish. Choose your side, set the clock, and make every move count.",
    href: "/play",
    action: "Start a game",
  },
  {
    number: "02",
    title: "Review a game",
    description:
      "Load a PGN or review a saved game. Follow the evaluation and compare your moves with engine suggestions.",
    href: "/analysis",
    action: "Open analysis",
  },
  {
    number: "03",
    title: "Train tactics",
    description:
      "Work through chess positions and practise finding the move that changes the game.",
    href: "/puzzles",
    action: "Solve puzzles",
  },
];

const board = [
  ["♜", "♞", "♝", "♛", "♚", "♝", "♞", "♜"],
  ["♟", "♟", "♟", "♟", "♟", "♟", "♟", "♟"],
  ["", "", "", "", "", "", "", ""],
  ["", "", "", "", "", "", "", ""],
  ["", "", "", "", "", "", "", ""],
  ["", "", "", "", "", "", "", ""],
  ["♙", "♙", "♙", "♙", "♙", "♙", "♙", "♙"],
  ["♖", "♘", "♗", "♕", "♔", "♗", "♘", "♖"],
];

export default async function HomePage() {
  const supabase = await createClient();
  const { data: { user } } = await supabase.auth.getUser();
  const { data: ratingRows } = user ? await supabase.from("player_ratings").select("game_mode, rating").eq("user_id", user.id) : { data: [] };
  const highestRating = (ratingRows || []).reduce((best, row) => !best || Number(row.rating) > Number(best.rating) ? row : best, null);
  return (
    <main className="home-page">
      <section className="hero wrap">
        <div className="hero-copy">
          <p className="eyebrow">
            <span className="eyebrow-line" />
            ENGINE-POWERED CHESS STUDIO
          </p>

          <h1>
            Make your next
            <br />
            move <em>your best.</em>
          </h1>

          <p className="hero-text">
            Play against an engine, review your decisions, and practise
            tactical positions. The tools you need to learn from the game,
            all in one place.
          </p>

          <div className="hero-actions">
            <Link className="button button-dark" href="/play">
              Play chess <span aria-hidden="true">↗</span>
            </Link>

            <Link className="text-link" href="/analysis">
              Review a game <span aria-hidden="true">→</span>
            </Link>

            <Link className="text-link" href="/multiplayer">
              Play online <span aria-hidden="true">↗</span>
            </Link>
          </div>

          <div className="hero-proof" aria-label="BrilliMoves features">
            <span>
              <strong>01</strong> Play vs Stockfish
            </span>
            <i />
            <span>
              <strong>02</strong> Analyse every move
            </span>
            <i />
            <span>
              <strong>03</strong> Train tactics
            </span>
          </div>

          <p className="hero-note">
            Your chess workspace. One move at a time.
          </p>
          {user && <div className="home-rating-card"><span>YOUR HIGHEST RATING</span><strong>{highestRating ? Number(highestRating.rating).toLocaleString("en-US") : "1,200"}</strong><small>{highestRating ? highestRating.game_mode.toUpperCase() + " · Best rating" : "Provisional · 0 games"}</small><Link href="/profile">View rating details ↗</Link></div>}
        </div>

        <div
          className="board-panel"
          aria-label="Illustration of a chessboard in the starting position"
        >
          <div className="board-topline">
            <span>LIVE POSITION</span>
            <span className="board-live">
              <i className="status-dot" /> WHITE TO MOVE
            </span>
          </div>

          <div className="chessboard">
            {board.flatMap((row, r) =>
              row.map((piece, c) => (
                <div
                  key={`${r}-${c}`}
                  className={`square ${
                    (r + c) % 2 === 0 ? "light" : "dark"
                  } ${r === 6 && c === 4 ? "last-from" : ""} ${
                    r === 4 && c === 4 ? "last-to" : ""
                  }`}
                >
                  <span className={r < 2 ? "black-piece" : "white-piece"}>
                    {piece}
                  </span>
                </div>
              ))
            )}
          </div>

          <div className="board-bottomline">
            <span>
              <i className="status-dot" /> Board ready
            </span>
            <span>64 SQUARES · INFINITE POSSIBILITIES</span>
          </div>
        </div>
      </section>

      <section className="tool-section">
        <div className="wrap">
          <div className="section-heading">
            <div>
              <p className="eyebrow">THE TOOLKIT</p>
              <h2>
                Three ways to <em>get better.</em>
              </h2>
            </div>

            <p className="section-intro">
              Use each tool on its own, or make them part of your regular
              chess routine.
            </p>
          </div>

          <div className="tool-grid">
            {tools.map((tool) => (
              <article className="tool-card" key={tool.number}>
                <div className="card-top">
                  <span className="card-number">{tool.number}</span>
                  <span className="card-arrow" aria-hidden="true">
                    ↗
                  </span>
                </div>

                <h3>{tool.title}</h3>
                <p>{tool.description}</p>

                <Link href={tool.href} className="card-link">
                  {tool.action} <span aria-hidden="true">→</span>
                </Link>
              </article>
            ))}
          </div>
        </div>
      </section>

      <section className="practice-section wrap">
        <div className="practice-rule" />

        <div className="practice-copy">
          <p className="eyebrow">A BETTER WAY TO REVIEW</p>

          <h2>
            Don’t just check the result.
            <br />
            <em>Understand the position.</em>
          </h2>

          <p>
            Look back at critical moments, explore alternative moves, and
            connect the engine’s evaluation to what happened on the board.
            Improvement starts with asking why.
          </p>

          <Link className="button button-outline" href="/analysis">
            Explore game analysis <span aria-hidden="true">↗</span>
          </Link>
        </div>

        <div className="notation-card">
          <div className="notation-head">
            <span>MOVE REVIEW</span>
            <span className="notation-tag">EXAMPLE</span>
          </div>

          <div className="notation-row">
            <span className="move-no">01.</span>
            <span>e4</span>
            <span className="move-note">A central opening</span>
          </div>

          <div className="notation-row">
            <span className="move-no">01...</span>
            <span>e5</span>
            <span className="move-note">Black responds</span>
          </div>

          <div className="notation-row active-row">
            <span className="move-no">02.</span>
            <span>Nf3</span>
            <span className="move-note">Develops with tempo</span>
          </div>

          <p className="notation-foot">
            Illustrative notation, not an engine evaluation.
          </p>
        </div>
      </section>

      <section className="closing-band">
        <div className="wrap closing-inner">
          <div>
            <p className="eyebrow">YOUR NEXT GAME STARTS HERE</p>
            <h2>Learn one move at a time.</h2>
          </div>

          <Link className="button button-light" href="/play">
            Start playing <span aria-hidden="true">↗</span>
          </Link>
        </div>
      </section>

      <footer className="site-footer wrap">
        <Link className="brand footer-brand" href="/">
          <span className="brand-mark" aria-hidden="true">
            B
          </span>
          <span>BrilliMoves</span>
        </Link>

        <p>Built for thoughtful chess practice.</p>

        <nav aria-label="Legal navigation">
          <Link href="/privacy">Privacy policy</Link>
          <Link href="/terms">Terms and conditions</Link>
        </nav>

        <span className="copyright">
          © {new Date().getFullYear()} BrilliMoves
        </span>
      </footer>
    </main>
  );
}
