"use client";
import { useCallback, useEffect, useRef, useState } from "react";
import { Chess, Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import { Box, Button, Chip, Paper, Stack, Typography } from "@mui/material";

type Puzzle = { id: string; rating: number; solution: string[]; themes: string[] };

export default function Puzzles() {
  const game = useRef(new Chess());
  const [puz, setPuz] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState(game.current.fen());
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState("Loading…");
  const [hint, setHint] = useState(false);
  const [orient, setOrient] = useState<"white" | "black">("white");

  const load = useCallback(async () => {
    setMsg("Loading…");
    setHint(false);
    try {
      let r = await fetch("https://lichess.org/api/puzzle/next");
      if (!r.ok) r = await fetch("https://lichess.org/api/puzzle/daily");
      const d = await r.json();
      const c = new Chess();
      for (const san of d.game.pgn.split(/\s+/).filter(Boolean)) c.move(san);
      // The solver moves first; if the PGN overshoots by one ply, step back.
      const first = d.puzzle.solution[0];
      if (!c.moves({ verbose: true }).some((m) => m.from + m.to + (m.promotion ?? "") === first)) c.undo();
      game.current = c;
      setPuz(d.puzzle);
      setStep(0);
      setFen(c.fen());
      setOrient(c.turn() === "w" ? "white" : "black");
      setMsg(`Find the best move for ${c.turn() === "w" ? "White" : "Black"}`);
    } catch {
      setMsg("Couldn't load a puzzle. Check your connection and try again.");
    }
  }, []);

  useEffect(() => { load(); }, [load]);

  const want = puz?.solution[step];

  const drop = (from: Square, to: Square) => {
    const c = game.current;
    if (!puz || !want || c.turn() !== (orient === "white" ? "w" : "b")) return false;
    if (!want.startsWith(from + to)) {
      setMsg("Not the best move. Try again");
      return false;
    }
    c.move({ from, to, promotion: want[4] ?? "q" });
    setFen(c.fen());
    setHint(false);
    const next = step + 1;
    if (next >= puz.solution.length) {
      setStep(next);
      setMsg("Solved!");
      return true;
    }
    setMsg("Good move…");
    setTimeout(() => {
      if (game.current !== c) return; // a new puzzle was loaded meanwhile
      const r = puz.solution[next];
      c.move({ from: r.slice(0, 2), to: r.slice(2, 4), promotion: r[4] });
      setFen(c.fen());
      setStep(next + 1);
      setMsg("Your move");
    }, 400);
    return true;
  };

  const arrows: [Square, Square, string][] =
    hint && want ? [[want.slice(0, 2) as Square, want.slice(2, 4) as Square, "#36d6c5"]] : [];

  return (
    <Box sx={{ p: { xs: 1, md: 3 }, maxWidth: 1000, mx: "auto", display: "grid", gap: 2, gridTemplateColumns: { xs: "1fr", md: "minmax(0, 600px) 1fr" } }}>
      <Chessboard
        position={fen}
        onPieceDrop={drop}
        onPromotionCheck={() => false}
        boardOrientation={orient}
        customLightSquareStyle={{ backgroundColor: "#d8e7e8" }}
        customDarkSquareStyle={{ backgroundColor: "#397d82" }}
        customArrows={arrows}
      />
      <Paper sx={{ p: 2 }}>
        <Stack spacing={2}>
          <Typography variant="h6">Puzzles</Typography>
          <Typography>{msg}</Typography>
          {puz && <Typography variant="body2" color="text.secondary">Rating {puz.rating}</Typography>}
          {puz && step >= puz.solution.length && (
            <Stack direction="row" spacing={0.5} flexWrap="wrap" useFlexGap>
              {puz.themes.map((t) => <Chip key={t} size="small" label={t} />)}
            </Stack>
          )}
          <Stack direction="row" spacing={1}>
            <Button variant="outlined" disabled={!want} onClick={() => setHint(true)}>Hint</Button>
            <Button variant="contained" onClick={load}>Next puzzle</Button>
          </Stack>
        </Stack>
      </Paper>
    </Box>
  );
}
