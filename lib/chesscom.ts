export type ChessComLink =
  | { kind: "game"; mode: "live" | "daily"; id: string }
  | { kind: "player"; username: string };

export function parseChessComLink(input: string): ChessComLink | null {
  let url: URL;
  try {
    url = new URL(input.includes("://") ? input : `https://${input}`);
  } catch {
    return null;
  }
  if (!["chess.com", "www.chess.com", "m.chess.com", "mobile.chess.com"].includes(url.hostname.toLowerCase())) return null;
  const parts = url.pathname.split("/").filter(Boolean);
  // Locale prefixes, e.g. /en/game/live/123 or /pt-BR/live/game/123.
  const member = parts.findIndex((part) => part.toLowerCase() === "member");
  if (member >= 0 && /^[a-z0-9_-]+$/i.test(parts[member + 1] ?? "")) {
    return { kind: "player", username: parts[member + 1].toLowerCase() };
  }
  for (let i = 0; i < parts.length - 2; i++) {
    const a = parts[i].toLowerCase(), b = parts[i + 1].toLowerCase(), id = parts[i + 2];
    if (((a === "game" && (b === "live" || b === "daily")) ||
         ((a === "live" || a === "daily") && b === "game")) && /^\d+$/.test(id)) {
      return { kind: "game", mode: (a === "game" ? b : a) as "live" | "daily", id };
    }
  }
  return null;
}

export type ImportedGame = { gameId: string; pgn: string; title: string };
