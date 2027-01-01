import { parseChessComLink, type ImportedGame } from "./chesscom";

function splitPgn(text: string): ImportedGame[] {
  const chunks = text.trim().split(/\r?\n(?=\[Event\s)/i).filter((s) => s.trim());
  return chunks.slice(0, 10).map((pgn, index) => {
    const white = pgn.match(/\[White\s+"([^"]*)"/i)?.[1] ?? "White";
    const black = pgn.match(/\[Black\s+"([^"]*)"/i)?.[1] ?? "Black";
    return { gameId: `pgn-${index}`, pgn: pgn.trim(), title: `${white} vs ${black}` };
  });
}

export async function importGames(input: string, username = ""): Promise<ImportedGame[]> {
  const s = input.trim();
  if (!s) throw new Error("Enter a game URL, username, or PGN.");
  if (s.startsWith("[") || /^\d+\./.test(s)) return splitPgn(s);
  let url: URL | undefined;
  try { url = new URL(s.includes("://") ? s : `https://${s}`); } catch {}
  if (url && ["lichess.org", "www.lichess.org"].includes(url.hostname)) {
    const id = url.pathname.match(/^\/(?:game\/export\/)?([a-zA-Z0-9]{8})(?:\/|$)/)?.[1];
    if (!id) throw new Error("Enter a valid Lichess game URL.");
    const response = await fetch(`https://lichess.org/game/export/${id}`, {
      headers: { Accept: "application/x-chess-pgn" },
    });
    if (!response.ok) throw new Error("Lichess game unavailable. Paste its PGN instead.");
    return splitPgn(await response.text()).map((game) => ({ ...game, gameId: `lichess-${id}` }));
  }
  if (!parseChessComLink(s) && !/^[a-z0-9_-]{2,30}$/i.test(s)) {
    throw new Error("Enter a supported game URL, Chess.com username, or paste PGN.");
  }
  const response = await fetch("/api/import/chesscom", {
    method: "POST", headers: { "Content-Type": "application/json" },
    body: JSON.stringify({ input: s, username }),
  });
  const data = await response.json() as { games?: ImportedGame[]; error?: string };
  if (!response.ok || !data.games?.length) throw new Error(data.error ?? "Game unavailable. Paste PGN instead.");
  return data.games;
}

// Retained for callers that only need a single game.
export async function importGame(input: string): Promise<string> {
  return (await importGames(input))[0].pgn;
}
