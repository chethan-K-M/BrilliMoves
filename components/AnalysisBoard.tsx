
"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Chess, Move, Square } from "chess.js";
import { Chessboard } from "react-chessboard";

import {
  Box,
  Button,
  LinearProgress,
  Paper,
  Stack,
  TextField,
  Typography,
} from "@mui/material";

import { Engine, Result } from "../lib/engine";
import { classifyAll, summarize, winPct } from "../lib/analysis";
import { importGames } from "../lib/import";
import { Saved, listSaved, removeGame, saveGame } from "../lib/storage";
import EvalGraph from "./EvalGraph";

type AnalysisJob = {
  gameId: string;
  title: string;
  pgn: string;
  moves: Move[];
  fens: string[];
  evals: Result[];
  status: "queued" | "running" | "done" | "error";
  summary?: ReturnType<typeof summarize>;
  error?: string;
};

const COLOR: Record<string, string> = {
  brilliant: "#36d6c5",
  best: "#75cba0",
  good: "#9aacc2",
  inaccuracy: "#d9b76e",
  mistake: "#f0a66e",
  blunder: "#ff7777",
};

const MARK: Record<string, string> = {
  brilliant: "!!",
  inaccuracy: "?!",
  mistake: "?",
  blunder: "??",
};

const C = {
  background: "#07111f",
  surface: "#0d1b2d",
  surfaceLight: "#102238",
  teal: "#36d6c5",
  gold: "#d9b76e",
  text: "#edf6ff",
  muted: "#9aacc2",
  border: "rgba(67, 219, 204, 0.18)",
};

const panelSx = {
  border: `1px solid ${C.border}`,
  borderRadius: 3,
  background: "linear-gradient(145deg, #102238 0%, #0b192a 100%)",
  color: C.text,
  boxShadow: "0 18px 45px rgba(0,0,0,0.2)",
};

const sectionTitleSx = {
  fontWeight: 800,
  color: C.text,
  letterSpacing: "-0.3px",
};

const actionButtonSx = {
  borderRadius: 2,
  textTransform: "none",
  fontWeight: 750,
  px: 2,
  py: 1,
};

const containedButtonSx = {
  ...actionButtonSx,
  color: "#04151b",
  background: "linear-gradient(100deg, #22b8aa, #55e2d0)",
  "&:hover": {
    background: "linear-gradient(100deg, #36cbbb, #70f0df)",
  },
  "&.Mui-disabled": {
    color: "rgba(255,255,255,0.35)",
    background: "#26394a",
  },
};

const outlinedButtonSx = {
  ...actionButtonSx,
  color: C.teal,
  borderColor: "rgba(54,214,197,0.45)",
  "&:hover": {
    borderColor: C.teal,
    backgroundColor: "rgba(54,214,197,0.08)",
  },
  "&.Mui-disabled": {
    color: "rgba(255,255,255,0.25)",
    borderColor: "rgba(255,255,255,0.12)",
  },
};

const inputSx = {
  "& .MuiInputLabel-root": {
    color: C.muted,
  },
  "& .MuiInputLabel-root.Mui-focused": {
    color: C.teal,
  },
  "& .MuiOutlinedInput-root": {
    color: C.text,
    backgroundColor: "rgba(255,255,255,0.035)",
    "& fieldset": {
      borderColor: "rgba(255,255,255,0.16)",
    },
    "&:hover fieldset": {
      borderColor: "rgba(54,214,197,0.5)",
    },
    "&.Mui-focused fieldset": {
      borderColor: C.teal,
    },
  },
};

export default function AnalysisBoard({ initialPgn = "" }: { initialPgn?: string }) {
  const [input, setInput] = useState("");
  const [pgn, setPgn] = useState("");
  const [title, setTitle] = useState("");
  const [moves, setMoves] = useState<Move[]>([]);
  const [fens, setFens] = useState<string[]>([new Chess().fen()]);
  const [evals, setEvals] = useState<Result[]>([]);
  const [ply, setPly] = useState(0);
  const [autoplay, setAutoplay] = useState(false);
  const [flip, setFlip] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState<Saved[]>([]);
  const [jobs, setJobs] = useState<AnalysisJob[]>([]);
  const [selectedId, setSelectedId] = useState("");
  const [chessComUser, setChessComUser] = useState("");
  const jobsRef = useRef<AnalysisJob[]>([]);
  const selectedRef = useRef("");

  const engine = useRef<Engine>();
  const run = useRef(0);

  useEffect(() => {
    if (!autoplay || moves.length === 0) return;

    if (ply >= moves.length) {
      setAutoplay(false);
      return;
    }

    const timer = window.setTimeout(() => {
      setPly((previous) => Math.min(moves.length, previous + 1));
    }, 1000);

    return () => window.clearTimeout(timer);
  }, [autoplay, moves.length, ply]);

  useEffect(() => {
    listSaved().then(setSaved);

    return () => {
      run.current++;
      engine.current?.terminate();
      engine.current = undefined;
    };
  }, []);

  useEffect(() => {
    const handleKey = (event: KeyboardEvent) => {
      if ((event.target as HTMLElement).tagName === "INPUT") return;
      if ((event.target as HTMLElement).tagName === "TEXTAREA") return;

      if (event.key === "ArrowLeft") {
        setPly((previous) => Math.max(0, previous - 1));
      }

      if (event.key === "ArrowRight") {
        setPly((previous) => Math.min(moves.length, previous + 1));
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [moves.length]);

  const showJob = useCallback((job: AnalysisJob) => {
    selectedRef.current = job.gameId;
    setSelectedId(job.gameId);
    setAutoplay(false);
    setTitle(job.title);
    setPgn(job.pgn);
    setMoves(job.moves);
    setFens(job.fens);
    setEvals(job.evals);
    setPly(0);
  }, []);

  const publishJobs = useCallback(() => {
    setJobs(jobsRef.current.map((job) => ({ ...job, evals: [...job.evals] })));
  }, []);

  const open = useCallback(async (text: string, cached?: Result[]) => {
    const id = ++run.current;
    setAutoplay(false);
    setError("");
    setLoading(true);
    try {
      const imported = cached ? [{ gameId: "saved", pgn: text, title: "" }] : await importGames(text, chessComUser);
      if (id !== run.current) return;
      const queue: AnalysisJob[] = imported.slice(0, 10).map((game, index) => {
        const chess = new Chess();
        chess.loadPgn(game.pgn);
        const moves = chess.history({ verbose: true });
        if (!moves.length) throw new Error("No moves found in that game.");
        const headers = chess.header();
        return {
          gameId: `${index}:${game.gameId}`,
          title: game.title || `${headers.White ?? "White"} vs ${headers.Black ?? "Black"}`,
          pgn: game.pgn, moves, fens: [moves[0].before, ...moves.map((m) => m.after)],
          evals: [], status: "queued",
        };
      });
      jobsRef.current = queue;
      showJob(queue[0]);
      publishJobs();
      for (const job of queue) {
        if (id !== run.current) return;
        job.status = "running";
        publishJobs();
        try {
          if (cached && cached.length === job.fens.length) {
            job.evals = cached;
          } else {
            engine.current ??= new Engine();
            for (const fen of job.fens) {
              if (id !== run.current) return;
              const result = await engine.current.analyze(fen);
              if (id !== run.current) return;
              job.evals.push(result);
              if (selectedRef.current === job.gameId) setEvals([...job.evals]);
              publishJobs();
            }
          }
          job.status = "done";
          job.summary = summarize(job.moves, job.evals, classifyAll(job.moves, job.evals));
          if (selectedRef.current === job.gameId) setEvals([...job.evals]);
        } catch (error) {
          job.status = "error";
          job.error = error instanceof Error ? error.message : "Engine analysis failed.";
        }
        publishJobs();
      }
    } catch (error) {
      if (id === run.current) setError(error instanceof Error ? error.message : "Unable to analyze this game.");
    } finally {
      if (id === run.current) setLoading(false);
    }
  }, [chessComUser, publishJobs, showJob]);

  const initialPgnLoaded = useRef(false);

  useEffect(() => {
    if (!initialPgn || initialPgnLoaded.current) return;
    initialPgnLoaded.current = true;
    void open(initialPgn);
  }, [initialPgn, open]);

  const classifications = useMemo(
    () => classifyAll(moves, evals),
    [moves, evals]
  );

  const currentEval = evals[ply];

  const summary = useMemo(
    () => summarize(moves, evals, classifications),
    [moves, evals, classifications]
  );

  const engineLine = useMemo(() => {
    if (!currentEval) return "";

    const chess = new Chess(fens[ply]);
    const output: string[] = [];

    for (const uci of currentEval.pv.slice(0, 6)) {
      try {
        const move = chess.move({
          from: uci.slice(0, 2) as Square,
          to: uci.slice(2, 4) as Square,
          ...(uci[4]
            ? { promotion: uci[4] as "q" | "r" | "b" | "n" }
            : {}),
        });

        output.push(move.san);
      } catch {
        break;
      }
    }

    return output.join(" ");
  }, [currentEval, fens, ply]);

  const whiteWinProbability = currentEval
    ? winPct(currentEval.cp)
    : 50;

  const evaluationLabel = !currentEval
    ? "..."
    : currentEval.mate !== null
      ? `${currentEval.mate > 0 ? "+" : "-"}M${Math.abs(currentEval.mate)}`
      : `${currentEval.cp > 0 ? "+" : ""}${(
          currentEval.cp / 100
        ).toFixed(2)}`;

  const evaluationSummary = !currentEval
    ? "Waiting for evaluation"
    : currentEval.mate !== null
      ? currentEval.mate > 0
        ? "White has a forced checkmate"
        : "Black has a forced checkmate"
      : currentEval.cp >= 50
        ? "White is better"
        : currentEval.cp <= -50
          ? "Black is better"
          : "The position is approximately equal";

  let bestMoveLabel = "Not available";

  if (
    currentEval?.best &&
    currentEval.best.length >= 4 &&
    currentEval.best !== "(none)"
  ) {
    try {
      const bestPosition = new Chess(fens[ply]);

      const bestMove = bestPosition.move({
        from: currentEval.best.slice(0, 2) as Square,
        to: currentEval.best.slice(2, 4) as Square,
        ...(currentEval.best[4]
          ? {
              promotion: currentEval.best[4] as
                | "q"
                | "r"
                | "b"
                | "n",
            }
          : {}),
      });

      if (bestMove) {
        bestMoveLabel = `${bestMove.san} (${currentEval.best.slice(
          0,
          2
        )} → ${currentEval.best.slice(2, 4)})`;
      }
    } catch {
      bestMoveLabel = "Not available";
    }
  }

  // Teal arrow = engine's best move.
  // Gold arrow = move actually played.
  const bestUci = currentEval?.best ?? "";
  const arrows: [Square, Square, string][] = [];

  if (bestUci.length >= 4 && bestUci !== "(none)") {
    arrows.push([
      bestUci.slice(0, 2) as Square,
      bestUci.slice(2, 4) as Square,
      "#36d6c5",
    ]);
  }

  const playedMove = moves[ply];

  if (
    playedMove &&
    (!bestUci || playedMove.from + playedMove.to !== bestUci.slice(0, 4))
  ) {
    arrows.push([
      playedMove.from,
      playedMove.to,
      "#d9b76e",
    ]);
  }

  const done = moves.length > 0 && evals.length === fens.length;
  const progress = (evals.length / Math.max(fens.length, 1)) * 100;

  const handleSave = async () => {
    await saveGame({
      id: Date.now().toString(36),
      title,
      pgn,
      evals,
      savedAt: Date.now(),
    });

    setSaved(await listSaved());
  };

  const openSaved = (game: Saved) => {
    setInput("");
    void open(game.pgn, game.evals);
  };

  const deleteSaved = async (id: string) => {
    await removeGame(id);
    setSaved(await listSaved());
  };

  return (
    <Box
      className="analysis-board-page"
      sx={{
        minHeight: "100vh",
        px: { xs: 1.5, sm: 2.5, md: 4 },
        py: { xs: 3, md: 5 },
        color: C.text,
        background:
          "radial-gradient(circle at 10% 5%, rgba(25,173,166,0.12), transparent 30%), #07111f",
      }}
    >
      <Box sx={{ maxWidth: 1440, mx: "auto" }}>
        {/* HEADER */}
        <Box sx={{ mb: 3.5 }}>
          <Typography
            variant="overline"
            sx={{
              color: C.teal,
              fontWeight: 800,
              letterSpacing: 3,
            }}
          >
            BRILLIMOVES / ANALYSIS
          </Typography>

          <Typography
            variant="h3"
            sx={{
              fontSize: { xs: 30, sm: 38, md: 44 },
              lineHeight: 1.15,
              fontWeight: 900,
              letterSpacing: "-1.5px",
              color: C.text,
              mb: 1,
            }}
          >
            Game Analysis
          </Typography>

          <Typography
            sx={{
              color: C.muted,
              fontSize: { xs: 14, sm: 15 },
              maxWidth: 680,
              lineHeight: 1.8,
            }}
          >
            Discover the ideas behind every move. Review your games,
            understand your mistakes, and improve with Stockfish engine
            analysis.
          </Typography>
        </Box>

        {/* IMPORT GAME */}
        <Paper
          elevation={0}
          sx={{
            ...panelSx,
            p: { xs: 2, sm: 2.5 },
            mb: 3,
          }}
        >
          <Stack
            direction={{ xs: "column", md: "row" }}
            alignItems={{ xs: "stretch", md: "center" }}
            spacing={2}
          >
            <Box sx={{ flex: 1 }}>
              <Typography sx={sectionTitleSx}>
                Import a Game
              </Typography>

              <Typography
                variant="body2"
                sx={{ color: C.muted, mt: 0.5 }}
              >
                Paste a Lichess URL, Chess.com username, or PGN notation.
              </Typography>
            </Box>

            <Stack
              direction={{ xs: "column", sm: "row" }}
              spacing={1}
              sx={{ width: { xs: "100%", md: "60%" } }}
            >
              <TextField
                fullWidth
                multiline
                maxRows={6}
                size="small"
                value={input}
                onChange={(event) => setInput(event.target.value)}
                onKeyDown={(event) => {
                  if (
                    event.key === "Enter" && !event.shiftKey && !input.includes("\n") &&
                    input.trim() &&
                    !loading
                  ) {
                    event.preventDefault();
                    void open(input);
                  }
                }}
                placeholder="Paste game URL, username, or PGN..."
                sx={inputSx}
              />

              <Button
                variant="contained"
                disabled={loading || !input.trim()}
                onClick={() => void open(input)}
                sx={{
                  ...containedButtonSx,
                  minWidth: { xs: "100%", sm: 135 },
                }}
              >
                {loading ? "Analyzing..." : "Analyze Game"}
              </Button>
            </Stack>
          </Stack>

          <TextField
            size="small"
            label="Chess.com username (for game links)"
            value={chessComUser}
            onChange={(event) => setChessComUser(event.target.value)}
            sx={{ ...inputSx, mt: 2, width: { xs: "100%", sm: 320 } }}
          />
          <Typography variant="caption" sx={{ display: "block", color: C.muted, mt: 1 }}>
            A username loads up to 10 recent games. For a game link, enter either player’s username.
            If an archive is unavailable, paste the PGN instead.
          </Typography>
          {error && (
            <Paper
              elevation={0}
              role="alert"
              className="analysis-error"
              sx={{
                mt: 2,
                p: 1.5,
                color: "#ffb4b4",
                backgroundColor: "rgba(239,68,68,0.10)",
                border: "1px solid rgba(239,68,68,0.25)",
                borderRadius: 2,
              }}
            >
              <Stack
                direction={{ xs: "column", sm: "row" }}
                alignItems={{ xs: "stretch", sm: "center" }}
                justifyContent="space-between"
                spacing={1.5}
              >
                <Typography variant="body2" sx={{ lineHeight: 1.65 }}>{error}</Typography>
                {input.trim() && (
                  <Button
                    size="small"
                    variant="outlined"
                    disabled={loading}
                    onClick={() => void open(input)}
                    sx={{ ...outlinedButtonSx, flexShrink: 0 }}
                  >
                    Try again
                  </Button>
                )}
              </Stack>
            </Paper>
          )}
        </Paper>

        {jobs.length > 0 && (
          <Paper elevation={0} sx={{ ...panelSx, p: 2, mb: 3 }}>
            <Typography sx={sectionTitleSx}>Analysis queue</Typography>
            <Stack direction="row" flexWrap="wrap" gap={1} sx={{ mt: 1 }}>
              {jobs.map((job) => (
                <Button key={job.gameId} variant={selectedId === job.gameId ? "contained" : "outlined"}
                  onClick={() => showJob(job)}
                  sx={{ ...(selectedId === job.gameId ? containedButtonSx : outlinedButtonSx), textTransform: "none" }}>
                  {job.title} · {job.status}
                  {job.summary && ` · W ${job.summary.w.n ? Math.round(job.summary.w.acc / job.summary.w.n) : 0}% / B ${job.summary.b.n ? Math.round(job.summary.b.acc / job.summary.b.n) : 0}%`}
                </Button>
              ))}
            </Stack>
            {jobs.find((job) => job.gameId === selectedId)?.error && (
              <Typography role="alert" color="error">{jobs.find((job) => job.gameId === selectedId)?.error}</Typography>
            )}
          </Paper>
        )}

        {/* MAIN ANALYSIS LAYOUT */}
        <Box
          className="analysis-board-layout"
          sx={{
            display: "grid",
            gap: 2.5,
            gridTemplateColumns: {
              xs: "1fr",
              lg: "minmax(0, 1.08fr) minmax(0, 0.92fr)",
            },
            alignItems: "start",
          }}
        >
          {/* BOARD */}
          <Box sx={{ minWidth: 0 }}>
            <Paper
              elevation={0}
              sx={{
                ...panelSx,
                p: { xs: 1.5, sm: 2.5 },
              }}
            >
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                flexWrap="wrap"
                gap={1}
                sx={{ mb: 2 }}
              >
                <Box>
                  <Typography sx={sectionTitleSx}>
                    Analysis Board
                  </Typography>

                  <Typography
                    variant="caption"
                    sx={{ color: C.muted }}
                  >
                    {title || "Waiting for a game"}
                  </Typography>
                </Box>

                <Box
                  sx={{
                    px: 1.5,
                    py: 0.6,
                    borderRadius: 20,
                    backgroundColor: loading
                      ? "rgba(217,183,110,0.12)"
                      : "rgba(54,214,197,0.10)",
                    color: loading ? C.gold : C.teal,
                    border: `1px solid ${C.border}`,
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: 0.5,
                  }}
                >
                  {loading
                    ? "ENGINE RUNNING"
                    : done
                      ? "ANALYSIS COMPLETE"
                      : "READY"}
                </Box>
              </Stack>

              {/* Evaluation bar and chessboard */}
              <Stack
                direction="row"
                spacing={1.25}
                sx={{ alignItems: "stretch", minWidth: 0 }}
              >
                <Box
                  sx={{
                    width: { xs: 15, sm: 22 },
                    minWidth: { xs: 15, sm: 22 },
                    borderRadius: 1,
                    overflow: "hidden",
                    backgroundColor: "#26374a",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                  }}
                >
                  <Box
                    sx={{
                      height: `${whiteWinProbability}%`,
                      background: "linear-gradient(180deg, #f7f5eb, #c9d5d3)",
                      transition: "height .3s ease",
                    }}
                  />
                </Box>

                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box
                    sx={{
                      width: "100%",
                      overflow: "hidden",
                      borderRadius: 1,
                      outline: moves.length ? "2px solid #36d6c5" : "1px solid #314459",
                      boxShadow: moves.length ? "0 0 16px rgba(54,214,197,.23)" : "none",
                      "& > div": { width: "100%" },
                    }}
                  >
                    <Chessboard
                      position={fens[ply]}
                      arePiecesDraggable={false}
                      boardOrientation={flip ? "black" : "white"}
                      customArrows={arrows}
                      customLightSquareStyle={{
                        backgroundColor: "#d8e7e8",
                      }}
                      customDarkSquareStyle={{
                        backgroundColor: "#397d82",
                      }}
                    />
                  </Box>
                </Box>
              </Stack>
              <Stack direction="row" alignItems="center" flexWrap="wrap" gap={1}
                sx={{ mt: 1.5, p: 1, border: "1px solid rgba(54,214,197,.22)", borderRadius: 2 }}>
                <Typography variant="caption" sx={{ color: moves.length ? C.teal : C.muted, mr: "auto" }}>
                  {moves.length ? "● Board open for review" : "○ Board idle"}
                </Typography>
                <Button size="small" disabled={!moves.length || ply === 0} onClick={() => { setAutoplay(false); setPly((p) => Math.max(0, p - 1)); }}>Previous</Button>
                <Button size="small" variant="contained" disabled={!moves.length}
                  sx={containedButtonSx} onClick={() => {
                    if (!autoplay && ply >= moves.length) setPly(0);
                    setAutoplay((p) => !p);
                  }}>{autoplay ? "Pause" : "Auto Play"}</Button>
                <Button size="small" disabled={!moves.length || ply >= moves.length}
                  onClick={() => { setAutoplay(false); setPly((p) => Math.min(moves.length, p + 1)); }}>Next</Button>
              </Stack>

              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                flexWrap="wrap"
                gap={1}
                sx={{ mt: 2 }}
              >
                <Typography
                  variant="caption"
                  sx={{ color: C.muted }}
                >
                  Use the move list or arrow keys to navigate.
                </Typography>

                <Button
                  size="small"
                  onClick={() => setFlip((previous) => !previous)}
                  sx={{
                    color: C.teal,
                    fontWeight: 750,
                    textTransform: "none",
                  }}
                >
                  ⇅ Flip Board
                </Button>
              </Stack>

              {/* BOARD LEGEND */}
              <Stack
                direction="row"
                spacing={2}
                flexWrap="wrap"
                sx={{
                  mt: 2,
                  pt: 2,
                  borderTop: "1px solid rgba(255,255,255,0.09)",
                }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <Box
                    sx={{
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      backgroundColor: C.teal,
                    }}
                  />
                  <Typography variant="caption" sx={{ color: C.muted }}>
                    Best move
                  </Typography>
                </Stack>

                <Stack direction="row" spacing={0.75} alignItems="center">
                  <Box
                    sx={{
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      backgroundColor: C.gold,
                    }}
                  />
                  <Typography variant="caption" sx={{ color: C.muted }}>
                    Move played
                  </Typography>
                </Stack>
              </Stack>
            </Paper>
          </Box>

          {/* ENGINE DETAILS */}
          <Stack spacing={2.5} sx={{ minWidth: 0 }}>
            {/* POSITION EVALUATION */}
            <Paper
              elevation={0}
              sx={{
                ...panelSx,
                p: { xs: 2, sm: 2.5 },
              }}
            >
              <Typography sx={sectionTitleSx}>
                Position Evaluation
              </Typography>

              <Stack
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                sx={{
                  mt: 2,
                  p: 2,
                  borderRadius: 2,
                  backgroundColor: "rgba(54,214,197,0.07)",
                  border: `1px solid ${C.border}`,
                }}
              >
                <Box>
                  <Typography
                    variant="caption"
                    sx={{
                      color: C.muted,
                      fontWeight: 750,
                      letterSpacing: 0.8,
                    }}
                  >
                    STOCKFISH EVALUATION
                  </Typography>

                  <Typography
                    sx={{
                      fontSize: { xs: 32, sm: 38 },
                      fontWeight: 900,
                      color: C.teal,
                      letterSpacing: "-1px",
                      lineHeight: 1.3,
                    }}
                  >
                    {evaluationLabel}
                  </Typography>

                  <Typography
                    variant="body2"
                    sx={{ color: C.muted }}
                  >
                    {evaluationSummary}
                  </Typography>
                </Box>

                <Box
                  sx={{
                    width: 52,
                    height: 52,
                    borderRadius: 2,
                    display: "grid",
                    placeItems: "center",
                    backgroundColor: "rgba(54,214,197,0.12)",
                    color: C.teal,
                    fontSize: 25,
                  }}
                >
                  ♟
                </Box>
              </Stack>

              {/* BEST MOVE */}
              <Box
                sx={{
                  mt: 2,
                  p: 2,
                  borderRadius: 2,
                  backgroundColor: "rgba(255,255,255,0.035)",
                  border: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <Typography
                  variant="overline"
                  sx={{
                    color: C.gold,
                    fontWeight: 800,
                    letterSpacing: 1,
                  }}
                >
                  ENGINE&apos;S BEST MOVE
                </Typography>

                <Typography
                  sx={{
                    mt: 0.5,
                    fontSize: 17,
                    fontWeight: 800,
                    color: C.text,
                    overflowWrap: "anywhere",
                  }}
                >
                  {bestMoveLabel}
                </Typography>
              </Box>

              {/* ANALYSIS PROGRESS */}
              {loading && (
                <Box sx={{ mt: 2 }}>
                  <Stack
                    direction="row"
                    justifyContent="space-between"
                    sx={{ mb: 0.75 }}
                  >
                    <Typography variant="caption" sx={{ color: C.muted }}>
                      Analyzing positions
                    </Typography>

                    <Typography
                      variant="caption"
                      sx={{ color: C.teal, fontWeight: 750 }}
                    >
                      {evals.length} / {fens.length}
                    </Typography>
                  </Stack>

                  <LinearProgress
                    variant={evals.length ? "determinate" : "indeterminate"}
                    value={progress}
                    sx={{
                      height: 7,
                      borderRadius: 10,
                      backgroundColor: "rgba(255,255,255,0.08)",
                      "& .MuiLinearProgress-bar": {
                        background: "linear-gradient(90deg, #20a99f, #55e2d0)",
                        borderRadius: 10,
                      },
                    }}
                  />
                </Box>
              )}

              {/* ENGINE CONTINUATION */}
              {engineLine && (
                <Box sx={{ mt: 2 }}>
                  <Typography
                    variant="subtitle2"
                    sx={{ color: C.text, fontWeight: 800, mb: 0.75 }}
                  >
                    Suggested Continuation
                  </Typography>

                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: 2,
                      backgroundColor: "rgba(255,255,255,0.035)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{
                        color: C.teal,
                        lineHeight: 1.8,
                        fontWeight: 650,
                        overflowWrap: "anywhere",
                      }}
                    >
                      {engineLine}
                    </Typography>
                  </Box>
                </Box>
              )}
            </Paper>

            {/* EVALUATION GRAPH */}
            <Paper
              elevation={0}
              sx={{
                ...panelSx,
                p: { xs: 2, sm: 2.5 },
              }}
            >
              <Typography sx={sectionTitleSx}>
                Evaluation Graph
              </Typography>

              <Typography
                variant="caption"
                sx={{ color: C.muted, display: "block", mb: 1.5 }}
              >
                Track the advantage throughout the game
              </Typography>

              <EvalGraph
                evals={evals}
                total={moves.length}
                ply={ply}
                onSelect={setPly}
              />
            </Paper>

            {/* GAME ACCURACY */}
            {done && (
              <Paper
                elevation={0}
                sx={{
                  ...panelSx,
                  p: { xs: 2, sm: 2.5 },
                }}
              >
                <Typography sx={sectionTitleSx}>
                  Game Accuracy
                </Typography>

                <Typography
                  variant="caption"
                  sx={{ color: C.muted, display: "block", mt: 0.5, mb: 2 }}
                >
                  Performance breakdown for both players
                </Typography>

                {(["w", "b"] as const).map((playerSide) => (
                  <Box
                    key={playerSide}
                    sx={{
                      mb: 1.5,
                      p: 2,
                      borderRadius: 2,
                      backgroundColor: "rgba(255,255,255,0.035)",
                      border: "1px solid rgba(255,255,255,0.08)",
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: 1.5 }}
                    >
                      <Typography sx={{ color: C.text, fontWeight: 800 }}>
                        {playerSide === "w" ? "White" : "Black"}
                      </Typography>

                      <Typography
                        sx={{
                          fontSize: 20,
                          fontWeight: 900,
                          color: C.teal,
                        }}
                      >
                        {(
                          summary[playerSide].acc /
                          Math.max(summary[playerSide].n, 1)
                        ).toFixed(1)}
                        %
                      </Typography>
                    </Stack>

                    <Stack direction="row" flexWrap="wrap" gap={1}>
                      {[
                        {
                          label: "Brilliant",
                          count: summary[playerSide].counts.brilliant ?? 0,
                          color: COLOR.brilliant,
                        },
                        {
                          label: "Best",
                          count: summary[playerSide].counts.best ?? 0,
                          color: COLOR.best,
                        },
                        {
                          label: "Good",
                          count: summary[playerSide].counts.good ?? 0,
                          color: COLOR.good,
                        },
                        {
                          label: "Inaccuracy",
                          count: summary[playerSide].counts.inaccuracy ?? 0,
                          color: COLOR.inaccuracy,
                        },
                        {
                          label: "Mistake",
                          count: summary[playerSide].counts.mistake ?? 0,
                          color: COLOR.mistake,
                        },
                        {
                          label: "Blunder",
                          count: summary[playerSide].counts.blunder ?? 0,
                          color: COLOR.blunder,
                        },
                      ].map((item) => (
                        <Box
                          key={item.label}
                          sx={{
                            px: 1,
                            py: 0.6,
                            borderRadius: 1,
                            backgroundColor: `${item.color}18`,
                            color: item.color,
                            fontSize: 11,
                            fontWeight: 800,
                          }}
                        >
                          {item.count} {item.label}
                        </Box>
                      ))}
                    </Stack>
                  </Box>
                ))}
              </Paper>
            )}
          </Stack>
        </Box>

        {/* MOVE HISTORY */}
        <Paper
          elevation={0}
          sx={{
            ...panelSx,
            mt: 2.5,
            p: { xs: 2, sm: 2.5 },
          }}
        >
          <Stack
            direction={{ xs: "column", sm: "row" }}
            justifyContent="space-between"
            alignItems={{ xs: "flex-start", sm: "center" }}
            gap={1}
            sx={{ mb: 2 }}
          >
            <Box>
              <Typography sx={sectionTitleSx}>
                Move History
              </Typography>

              <Typography variant="caption" sx={{ color: C.muted }}>
                Select any move to inspect that position
              </Typography>
            </Box>

            <Typography
              variant="caption"
              sx={{
                px: 1.5,
                py: 0.6,
                backgroundColor: "rgba(54,214,197,0.10)",
                color: C.teal,
                border: `1px solid ${C.border}`,
                borderRadius: 20,
                fontWeight: 800,
              }}
            >
              {moves.length} MOVES
            </Typography>
          </Stack>

          <Box
            sx={{
              maxHeight: 260,
              overflowY: "auto",
              display: "flex",
              flexWrap: "wrap",
              alignContent: "flex-start",
              gap: 0.75,
              p: 1,
              borderRadius: 2,
              backgroundColor: "rgba(3,12,23,0.55)",
              border: "1px solid rgba(255,255,255,0.08)",
            }}
          >
            {moves.length === 0 && (
              <Typography sx={{ color: C.muted, p: 1 }}>
                Load a game to see its moves.
              </Typography>
            )}

            {moves.map((move, index) => {
              const classification = classifications[index];
              const active = ply === index + 1;

              return (
                <Button
                  key={index}
                  size="small"
                  variant={active ? "contained" : "text"}
                  onClick={() => setPly(index + 1)}
                  sx={{
                    minWidth: 0,
                    px: 1.2,
                    borderRadius: 1,
                    textTransform: "none",
                    fontWeight: active ? 800 : 600,
                    color: active
                      ? "#04151b"
                      : classification
                        ? COLOR[classification] ?? C.muted
                        : C.muted,
                    background: active
                      ? "linear-gradient(100deg, #22b8aa, #55e2d0)"
                      : "transparent",
                    "&:hover": {
                      backgroundColor: active
                        ? "rgba(54,214,197,0.85)"
                        : "rgba(54,214,197,0.08)",
                    },
                  }}
                >
                  {index % 2 === 0
                    ? `${Math.floor(index / 2) + 1}. `
                    : ""}
                  {move.san}
                  {classification ? MARK[classification] ?? "" : ""}
                </Button>
              );
            })}
          </Box>

          <Typography
            variant="caption"
            sx={{ display: "block", mt: 1, color: C.muted }}
          >
            Move symbols are estimates based on engine evaluations. Use the
            left and right arrow keys to navigate.
          </Typography>

          {/* NAVIGATION BUTTONS */}
          <Stack
            direction="row"
            flexWrap="wrap"
            gap={1}
            sx={{
              mt: 2.5,
              pt: 2,
              borderTop: "1px solid rgba(255,255,255,0.09)",
            }}
          >
            <Button
              variant="outlined"
              disabled={ply === 0}
              onClick={() => setPly((previous) => Math.max(0, previous - 1))}
              sx={outlinedButtonSx}
            >
              ← Previous
            </Button>

            <Button
              variant="outlined"
              disabled={ply >= moves.length}
              onClick={() => {
                setAutoplay(false);
                setPly((previous) => Math.min(moves.length, previous + 1));
              }}
              sx={outlinedButtonSx}
            >
              Next →
            </Button>


            <Button
              variant="contained"
              disabled={!done}
              onClick={() => void handleSave()}
              sx={{
                ...containedButtonSx,
                ml: { xs: 0, sm: "auto" },
              }}
            >
              ♧ Save Game
            </Button>
          </Stack>
        </Paper>

        {/* SAVED GAMES */}
        {saved.length > 0 && (
          <Paper
            elevation={0}
            sx={{
              ...panelSx,
              mt: 2.5,
              p: { xs: 2, sm: 2.5 },
            }}
          >
            <Typography sx={sectionTitleSx}>
              Saved Games
            </Typography>

            <Typography
              variant="caption"
              sx={{ color: C.muted, display: "block", mt: 0.5, mb: 2 }}
            >
              Revisit your previously analyzed games
            </Typography>

            {saved.map((game) => (
              <Stack
                key={game.id}
                direction="row"
                alignItems="center"
                justifyContent="space-between"
                spacing={1}
                sx={{
                  borderTop: "1px solid rgba(255,255,255,0.09)",
                  py: 1,
                }}
              >
                <Button
                  onClick={() => openSaved(game)}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    textTransform: "none",
                    textAlign: "left",
                    justifyContent: "flex-start",
                    color: C.teal,
                    fontWeight: 700,
                    overflowWrap: "anywhere",
                  }}
                >
                  {game.title}
                </Button>

                <Button
                  color="error"
                  size="small"
                  onClick={() => void deleteSaved(game.id)}
                  sx={{
                    textTransform: "none",
                    fontWeight: 700,
                  }}
                >
                  Delete
                </Button>
              </Stack>
            ))}
          </Paper>
        )}

        <Typography
          variant="caption"
          sx={{
            display: "block",
            textAlign: "center",
            color: "#71869e",
            mt: 4,
            pb: 2,
          }}
        >
          BrilliMoves Analysis · Powered by Stockfish
        </Typography>
      </Box>
    </Box>
  );
}

