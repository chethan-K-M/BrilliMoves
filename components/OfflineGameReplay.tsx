"use client";

import { useEffect, useMemo, useState } from "react";
import { Chess } from "chess.js";
import { Chessboard } from "react-chessboard";
import { Box, Button, Paper, Stack, Typography } from "@mui/material";

const replayDateFormatter = new Intl.DateTimeFormat("en-IN", {
  day: "2-digit",
  month: "2-digit",
  year: "numeric",
  hour: "2-digit",
  minute: "2-digit",
  second: "2-digit",
  hour12: true,
  timeZone: "Asia/Kolkata",
});

export default function OfflineGameReplay({
  pgn,
  playerColor,
  result,
  createdAt,
  gameId,
}: {
  pgn: string;
  playerColor: "white" | "black";
  result: string;
  createdAt: string;
  gameId: string;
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
  const [isPlaying, setIsPlaying] = useState(false);
  const [speed, setSpeed] = useState(1);
  const lastPly = positions.length - 1;

  useEffect(() => {
    if (!isPlaying) return;
    if (ply >= lastPly) {
      setIsPlaying(false);
      return;
    }

    const timer = window.setInterval(() => {
      setPly((current) => {
        const next = Math.min(current + 1, lastPly);
        if (next >= lastPly) setIsPlaying(false);
        return next;
      });
    }, 1000 / speed);

    return () => window.clearInterval(timer);
  }, [isPlaying, lastPly, ply, speed]);

  const moveLabel =
    ply === 0
      ? "Starting position"
      : "Move " + Math.ceil(ply / 2) + (ply % 2 ? " · White" : " · Black");

  const startPlayback = () => {
    if (lastPly <= 0) return;
    if (ply >= lastPly) setPly(0);
    setIsPlaying(true);
  };

  const goToPly = (nextPly: number) => {
    setIsPlaying(false);
    setPly(Math.max(0, Math.min(lastPly, nextPly)));
  };

  return (
    <Box sx={{ minHeight: "100vh", bgcolor: "#07111f", color: "#edf6ff", px: { xs: 1.5, sm: 3 }, py: 4 }}>
      <Box sx={{ maxWidth: 1100, mx: "auto" }}>
        <Typography sx={{ color: "#d9b76e", letterSpacing: ".2em", fontSize: 11, fontWeight: 800 }}>BRILLIMOVES · GAME REVIEW</Typography>
        <Typography component="h1" sx={{ fontSize: { xs: 28, sm: 38 }, fontWeight: 900, mt: 1 }}>Offline game replay</Typography>
        <Typography sx={{ color: "#9aacc2", mt: 1 }}>{result} · Played as {playerColor} · {replayDateFormatter.format(new Date(createdAt))}</Typography>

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
              <Stack direction="row" spacing={1} justifyContent="center" flexWrap="wrap" useFlexGap>
                <Button onClick={() => goToPly(0)} disabled={ply === 0 && !isPlaying}>|◀</Button>
                <Button onClick={() => goToPly(ply - 1)} disabled={ply === 0}>◀ Previous</Button>
                <Button
                  variant="contained"
                  onClick={() => (isPlaying ? setIsPlaying(false) : startPlayback())}
                  disabled={lastPly === 0}
                  sx={{ bgcolor: "#36d6c5", color: "#07111f", fontWeight: 800, minWidth: 105, "&:hover": { bgcolor: "#63e5d7" } }}
                >
                  {isPlaying ? "❚❚ Pause" : "▶ Play"}
                </Button>
                <Button onClick={() => goToPly(ply + 1)} disabled={ply >= lastPly}>Next ▶</Button>
                <Button onClick={() => goToPly(lastPly)} disabled={ply >= lastPly}>Last ▶|</Button>
              </Stack>
              <Stack direction={{ xs: "column", sm: "row" }} justifyContent="space-between" alignItems="center" sx={{ mt: 1 }}>
                <Typography variant="caption" sx={{ color: "#9aacc2" }}>Position {ply} of {lastPly}</Typography>
                <Stack direction="row" spacing={0.5} alignItems="center">
                  <Typography variant="caption" sx={{ color: "#9aacc2", mr: 0.5 }}>Speed</Typography>
                  {[0.5, 1, 2].map((value) => (
                    <Button
                      key={value}
                      size="small"
                      onClick={() => setSpeed(value)}
                      variant={speed === value ? "contained" : "text"}
                      sx={speed === value ? { bgcolor: "#244b58", color: "#36d6c5" } : { color: "#9aacc2" }}
                    >
                      {value}×
                    </Button>
                  ))}
                  <Button size="small" onClick={() => setFlipped((v) => !v)} sx={{ color: "#36d6c5" }}>Flip board</Button>
                </Stack>
              </Stack>
            </Paper>
          </Box>
          <Paper sx={{ width: { xs: "100%", md: 300 }, p: 2.5, bgcolor: "#0d1b2d", color: "#edf6ff", border: "1px solid rgba(54,214,197,.16)", borderRadius: 3 }}>
            <Typography sx={{ fontWeight: 850, fontSize: 18 }}>Game details</Typography>
            <Typography sx={{ color: "#9aacc2", mt: 1 }}>Result</Typography>
            <Typography sx={{ fontWeight: 750 }}>{result}</Typography>
            <Typography sx={{ color: "#9aacc2", mt: 2 }}>Total moves</Typography>
            <Typography sx={{ fontWeight: 750 }}>{Math.floor(lastPly / 2)}</Typography>
            <Typography sx={{ color: "#9aacc2", mt: 2 }}>Navigate</Typography>
            <Typography sx={{ fontSize: 13 }}>Press Play to watch the full game automatically. You can pause, change playback speed, or navigate through moves manually at any time.</Typography>
            <Button fullWidth variant="contained" href={`/analysis?gameId=${encodeURIComponent(gameId)}`} sx={{ mt: 3, bgcolor: "#36d6c5", color: "#07111f", fontWeight: 800, "&:hover": { bgcolor: "#63e5d7" } }}>Analyze Game with Stockfish</Button>
            <Button fullWidth href="/profile#offline-game-history" sx={{ mt: 1, color: "#36d6c5" }}>Back to profile</Button>
          </Paper>
        </Stack>
      </Box>
    </Box>
  );
}
