"use client";

import { useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";

type ReplayMove = { san: string; from: string; to: string; color: string };

export default function OfflineGameReplay({
  pgn,
  playerColor,
  result,
  createdAt,
}: {
  pgn: string;
  playerColor: "white" | "black";
  result: string;
  createdAt: string;
}) {
  const positions = useMemo(() => {
    const chess = new Chess();
    const frames = [chess.fen()];
    try {
      chess.loadPgn(pgn || "");
      const history = chess.history();
      const replay = new Chess();
      for (const san of history) {
        replay.move(san);
        frames.push(replay.fen());
      }
    } catch (error) {
      console.error("Could not build replay positions:", error);
    }
    return frames;
  }, [pgn]);

  const [ply, setPly] = useState(0);
  const [flipped, setFlipped] = useState(playerColor === "black");
  const currentMove = ply > 0 ? ply : 0;
  const moveLabel = ply === 0 ? "Starting position" : "Move " + Math.ceil(ply / 2) + (ply % 2 ? " · White" : " · Black");

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#07111f", color: "#edf6ff", px: { xs: 1.5, sm: 3 }, py: 4 }}>
      <Box sx={{ maxWidth: 1100, mx: "auto" }}>
        <Typography sx={{ color: "#d9b76e", letterSpacing: ".2em", fontSize: 11, fontWeight: 800 }}>BRILLIMOVES · GAME REVIEW</Typography>
        <Typography component="h1" sx={{ fontSize: { xs: 28, sm: 38 }, fontWeight: 900, mt: 1 }}>Offline game replay</Typography>
        <Typography sx={{ color: "#9aacc2", mt: 1 }}>{result} · Played as {playerColor} · {new Date(createdAt).toLocaleString()}</Typography>

        <Stack direction={{ xs: "column", md: "row" }} spacing={3} sx={{ mt: 3, alignItems: "flex-start" }}>
          <Box sx={{ width: "100%", maxWidth: 660, mx: "auto" }}>
            <Box sx={{ borderRadius: 2, overflow: "hidden" }}>
              <Chessboard
                position={positions[ply] || positions[0]}
                arePiecesDraggable={false}
                boardOrientation={flipped ? "black" : "white"}
                customLightSquareStyle={{ backgroundColor: "#dce9e7" }}
                customDarkSquareStyle={{ backgroundColor: "#397f7c" }}
              />
            </Box>
            <Paper sx={{ mt: 2, p: 2, bgcolor: "#0d1b2d", color: "#edf6ff", border: "1px solid rgba(54,214,197,.16)", borderRadius: 3 }}>
              <Typography sx={{ textAlign: "center", color: "#36d6c5", fontWeight: 800, mb: 1 }}>{moveLabel}</Typography>
              <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap">
                <Button onClick={() => setPly(0)} disabled={ply === 0}>|◀</Button>
                <Button onClick={() => setPly((v) => Math.max(0, v - 1))} disabled={ply === 0}>◀ Previous</Button>
                <Button onClick={() => setPly((v) => Math.min(positions.length - 1, v + 1))} disabled={ply >= positions.length - 1}>Next ▶</Button>
                <Button onClick={() => setPly(positions.length - 1)} disabled={ply >= positions.length - 1}>Last ▶|</Button>
              </Stack>
              <Stack direction="row" justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
                <Typography variant="caption" sx={{ color: "#9aacc2" }}>Position {currentMove} of {positions.length - 1}</Typography>
                <Button size="small" onClick={() => setFlipped((v) => !v)} sx={{ color: "#36d6c5" }}>Flip board</Button>
              </Stack>
            </Paper>
          </Box>
          <Paper sx={{ width: { xs: "100%", md: 300 }, p: 2.5, bgcolor: "#0d1b2d", color: "#edf6ff", border: "1px solid rgba(54,214,197,.16)", borderRadius: 3 }}>
            <Typography sx={{ fontWeight: 850, fontSize: 18 }}>Game details</Typography>
            <Typography sx={{ color: "#9aacc2", mt: 1 }}>Result</Typography>
            <Typography sx={{ fontWeight: 750 }}>{result}</Typography>
            <Typography sx={{ color: "#9aacc2", mt: 2 }}>Total moves</Typography>
            <Typography sx={{ fontWeight: 750 }}>{Math.floor((positions.length - 1) / 2)}</Typography>
            <Typography sx={{ color: "#9aacc2", mt: 2 }}>Navigate</Typography>
            <Typography sx={{ fontSize: 13 }}>Use the controls to review each half-move, or jump directly to the start and finish.</Typography>
            <Button fullWidth href="/profile#offline-game-history" sx={{ mt: 3, color: "#36d6c5" }}>Back to profile</Button>
          </Paper>
        </Stack>
      </Box>
    </Box>
  );
}
