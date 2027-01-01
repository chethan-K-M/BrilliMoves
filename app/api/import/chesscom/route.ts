import { NextResponse } from "next/server";
import { parseChessComLink, type ImportedGame } from "../../../../lib/chesscom";

type ArchiveGame = { url?: string; pgn?: string; rules?: string; white?: { username?: string }; black?: { username?: string } };

const fail = (status: number, error: string) => NextResponse.json({ error, fallback: "Paste the game PGN instead." }, { status });

export async function POST(request: Request) {
  let body: { input?: unknown; username?: unknown };
  try { body = await request.json(); } catch { return fail(400, "Invalid request."); }
  if (!body || typeof body !== "object" || Array.isArray(body)) return fail(400, "Invalid request.");
  const input = typeof body.input === "string" ? body.input.trim() : "";
  const link = parseChessComLink(input);
  if (link?.kind === "game" && !(typeof body.username === "string" && body.username.trim())) {
    return fail(422, "Enter either player's Chess.com username to locate this game in public archives.");
  }
  const username = (link?.kind === "player" ? link.username : typeof body.username === "string" ? body.username.trim() : input).toLowerCase();
  if (!link && !/^[a-z0-9_-]{2,30}$/i.test(input)) return fail(400, "Enter a Chess.com game URL or username.");
  if (!/^[a-z0-9_-]{2,30}$/i.test(username)) return fail(422, "Enter either player's Chess.com username to locate this game in public archives.");

  const deadline = Date.now() + 20000;
  async function get(path: string) {
    const remaining = deadline - Date.now();
    if (remaining <= 0) throw new Error("timeout");
    return fetch(`https://api.chess.com/pub/player/${encodeURIComponent(username)}${path}`, {
      cache: "no-store", signal: AbortSignal.timeout(Math.min(8000, remaining)),
    });
  }
  try {
    const archivesResponse = await get("/games/archives");
    if (archivesResponse.status === 404) return fail(404, "Chess.com player or public archives not found.");
    if (!archivesResponse.ok) return fail(502, "Chess.com archives are temporarily unavailable.");
    const data = await archivesResponse.json() as { archives?: string[] };
    const months = (Array.isArray(data.archives) ? data.archives : [])
      .map((url) => typeof url === "string" ? url.match(/\/(\d{4})\/(0[1-9]|1[0-2])$/) : null)
      .filter((m): m is RegExpMatchArray => !!m).reverse();
    const games: ImportedGame[] = [];
    let matchedWithoutPgn = false;
    for (const month of months) {
      const response = await get(`/games/${month[1]}/${month[2]}`);
      if (!response.ok) return fail(502, "A Chess.com monthly archive could not be loaded.");
      const archive = await response.json() as { games?: ArchiveGame[] };
      for (const game of (archive.games ?? []).slice().reverse()) {
        const gameLink = game.url ? parseChessComLink(game.url) : null;
        if (link?.kind === "game" && (gameLink?.kind !== "game" || gameLink.mode !== link.mode || gameLink.id !== link.id)) continue;
        if (!game.pgn || (game.rules && game.rules !== "chess")) { matchedWithoutPgn = true; continue; }
        games.push({
          gameId: game.url || `${month[1]}-${month[2]}-${games.length}`,
          pgn: game.pgn,
          title: `${game.white?.username ?? "White"} vs ${game.black?.username ?? "Black"}`,
        });
        if (link?.kind === "game" || games.length >= 10) return NextResponse.json({ games });
      }
    }
    if (games.length) return NextResponse.json({ games });
    if (matchedWithoutPgn) return fail(422, "The game has no standard chess PGN available.");
    return fail(404, "No matching completed game was found in this player's public archives.");
  } catch {
    return fail(502, "Chess.com could not be reached or the archive lookup timed out.");
  }
}
