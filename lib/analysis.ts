import { Chess, Move } from "chess.js";
import type { Result } from "./engine";

export type Cls = "brilliant" | "best" | "good" | "inaccuracy" | "mistake" | "blunder";

// Lichess' centipawn -> win% curve (0-100)
export const winPct = (cp: number) => 50 + 50 * (2 / (1 + Math.exp(-0.00368208 * cp)) - 1);

const VAL: Record<string, number> = { p: 1, n: 3, b: 3, r: 5, q: 9, k: 0 };

// evals[i] is the evaluation of the position before move i; evals[i + 1] is after it.
export function classifyAll(moves: Move[], evals: Result[]): (Cls | undefined)[] {
  const c = new Chess(moves[0]?.before);
  return moves.map((m, i): Cls | undefined => {
    c.move(m.san);
    const a = evals[i];
    const b = evals[i + 1];
    if (!a || !b) return undefined;
    const sign = m.color === "w" ? 1 : -1;
    const before = winPct(a.cp * sign);
    const after = winPct(b.cp * sign);
    const loss = before - after;
    if (loss >= 15) return "blunder";
    if (loss >= 10) return "mistake";
    if (loss >= 5) return "inaccuracy";
    // Brilliant (heuristic): a piece lands where a cheaper piece can take it, yet the eval holds.
    const attackers = c
      .moves({ verbose: true })
      .filter((x) => x.to === m.to && x.captured)
      .map((x) => VAL[x.piece]);
    const sac =
      m.piece !== "p" &&
      m.piece !== "k" &&
      attackers.length > 0 &&
      Math.min(...attackers) < VAL[m.piece] - (m.captured ? VAL[m.captured] : 0);
    if (sac && loss <= 2 && before < 90 && after >= 45) return "brilliant";
    return loss <= 1 ? "best" : "good";
  });
}

type Side = { acc: number; n: number; counts: Record<string, number> };

// Per-side accuracy (Lichess formula) and counts of each move class.
export function summarize(moves: Move[], evals: Result[], cls: (Cls | undefined)[]) {
  const s: Record<"w" | "b", Side> = { w: { acc: 0, n: 0, counts: {} }, b: { acc: 0, n: 0, counts: {} } };
  moves.forEach((m, i) => {
    const a = evals[i];
    const b = evals[i + 1];
    const c = cls[i];
    if (!a || !b || !c) return;
    const sign = m.color === "w" ? 1 : -1;
    const loss = Math.max(0, winPct(a.cp * sign) - winPct(b.cp * sign));
    const side = s[m.color];
    side.acc += 103.1668 * Math.exp(-0.04354 * loss) - 3.1669;
    side.n++;
    side.counts[c] = (side.counts[c] ?? 0) + 1;
  });
  return s;
}
