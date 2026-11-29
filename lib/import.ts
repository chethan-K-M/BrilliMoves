async function json(url: string) {
  const r = await fetch(url);
  if (!r.ok) throw new Error(`Not found: ${url}`);
  return r.json();
}

// Accepts a PGN, a Lichess game URL, or a chess.com username / profile URL (latest game).
export async function importGame(input: string): Promise<string> {
  const s = input.trim();
  if (s.startsWith("[") || /^\d+\./.test(s)) return s;

  const li = s.match(/lichess\.org\/(?:game\/export\/)?([A-Za-z0-9]{8})/);
  if (li) {
    const r = await fetch(`https://lichess.org/game/export/${li[1]}`, {
      headers: { Accept: "application/x-chess-pgn" },
    });
    if (!r.ok) throw new Error("Lichess game not found");
    return r.text();
  }

  const user = s.replace(/^.*chess\.com\/member\//, "").replace(/\/.*$/, "").toLowerCase();
  const { archives } = await json(`https://api.chess.com/pub/player/${user}/games/archives`);
  if (!archives?.length) throw new Error("No chess.com games found");
  const { games } = await json(archives[archives.length - 1]);
  if (!games?.length) throw new Error("No chess.com games found");
  return games[games.length - 1].pgn;
}
