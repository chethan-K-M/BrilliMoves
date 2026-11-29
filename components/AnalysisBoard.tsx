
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
import { importGame } from "../lib/import";
import { Saved, listSaved, removeGame, saveGame } from "../lib/storage";
import EvalGraph from "./EvalGraph";

const COLOR: Record<string, string> = {
  brilliant: "#36d6c5",
  best: "#36d6c5",
  good: "#397d82",
  inaccuracy: "#e8bd72",
  mistake: "#f0a46d",
  blunder: "#e57373",
};

const MARK: Record<string, string> = {
  brilliant: "!!",
  inaccuracy: "?!",
  mistake: "?",
  blunder: "??",
};

const panelSx = {
  border: "1px solid rgba(151, 183, 210, 0.16)",
  borderRadius: "16px",
  backgroundColor: "#12243a",
  boxShadow: "0 5px 24px rgba(31, 47, 35, 0.045)",
};

const sectionTitleSx = {
  fontWeight: 750,
  color: "#edf6ff",
  letterSpacing: "-0.3px",
};

const actionButtonSx = {
  borderRadius: "9px",
  textTransform: "none",
  fontWeight: 650,
  px: 2,
  py: 1,
};

export default function AnalysisBoard() {
  const [input, setInput] = useState("");
  const [pgn, setPgn] = useState("");
  const [title, setTitle] = useState("");
  const [moves, setMoves] = useState<Move[]>([]);
  const [fens, setFens] = useState<string[]>([new Chess().fen()]);
  const [evals, setEvals] = useState<Result[]>([]);
  const [ply, setPly] = useState(0);
  const [flip, setFlip] = useState(false);
  const [error, setError] = useState("");
  const [loading, setLoading] = useState(false);
  const [saved, setSaved] = useState<Saved[]>([]);

  const engine = useRef<Engine>();
  const run = useRef(0);

  useEffect(() => {
    listSaved().then(setSaved);

    return () => {
      run.current++;
      engine.current?.terminate();
      engine.current = undefined;
    };
  }, []);

  useEffect(() => {
    const handleKey = (e: KeyboardEvent) => {
      if ((e.target as HTMLElement).tagName === "INPUT") return;
      if ((e.target as HTMLElement).tagName === "TEXTAREA") return;

      if (e.key === "ArrowLeft") {
        setPly((p) => Math.max(0, p - 1));
      }

      if (e.key === "ArrowRight") {
        setPly((p) => Math.min(moves.length, p + 1));
      }
    };

    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [moves.length]);

  const open = useCallback(async (text: string, cached?: Result[]) => {
    const id = ++run.current;

    setError("");
    setLoading(true);

    try {
      const raw = cached ? text : await importGame(text);

      if (id !== run.current) return;

      const chess = new Chess();
      chess.loadPgn(raw);

      const history = chess.history({ verbose: true });

      if (!history.length) {
        throw new Error("No moves found in that game.");
      }

      const positions = [
        history[0].before,
        ...history.map((move) => move.after),
      ];

      const headers = chess.header();

      setPgn(raw);
      setTitle(
        `${headers.White ?? "White"} vs ${headers.Black ?? "Black"}`
      );
      setMoves(history);
      setFens(positions);
      setPly(0);
      setEvals(cached ?? []);

      if (!cached) {
        engine.current ??= new Engine();

        const results: Result[] = [];

        for (const fen of positions) {
          if (id !== run.current) return;

          const result = await engine.current.analyze(fen);

          if (id !== run.current) return;

          results.push(result);
          setEvals([...results]);
        }
      }
    } catch (e) {
      if (id === run.current) {
        setError(
          e instanceof Error ? e.message : "Unable to analyze this game."
        );
      }
    } finally {
      if (id === run.current) {
        setLoading(false);
      }
    }
  }, []);

  const classifications = useMemo(
    () => classifyAll(moves, evals),
    [moves, evals]
  );

  const currentEval = evals[ply];

  const summary = useMemo(
    () => summarize(moves, evals, classifications),
    [moves, evals, classifications]
  );

  // Convert Stockfish's principal variation from UCI into SAN notation.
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
      ? `${currentEval.mate > 0 ? "+" : "-"}M${Math.abs(
          currentEval.mate
        )}`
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

  // Convert Stockfish's best move into readable chess notation.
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

  // Green arrow = best move; blue arrow = move actually played.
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
      "#64a9e8",
    ]);
  }

  const done =
    moves.length > 0 && evals.length === fens.length;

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

  const progress = (evals.length / Math.max(fens.length, 1)) * 100;

  return (
    <Box
      sx={{
        minHeight: "100vh",
        backgroundColor: "#0a1728",
        px: { xs: 1.5, sm: 2.5, md: 4 },
        py: { xs: 3, md: 5 },
      }}
    >
      <Box sx={{ maxWidth: 1440, mx: "auto" }}>

        {/* PAGE HEADER */}
        <Box sx={{ mb: 3.5 }}>
          <Stack
            direction="row"
            alignItems="center"
            spacing={1}
            sx={{ mb: 1 }}
          >
            <Box
              sx={{
                width: 34,
                height: 34,
                display: "grid",
                placeItems: "center",
                backgroundColor: "rgba(54, 214, 197, 0.12)",
                color: "#36d6c5",
                borderRadius: "10px",
                fontSize: 19,
              }}
            >
              ♟
            </Box>

            <Typography
              variant="overline"
              sx={{
                color: "#5ce9d8",
                fontWeight: 800,
                letterSpacing: 2,
              }}
            >
              BRILLIMOVES / ANALYSIS
            </Typography>
          </Stack>

          <Typography
            sx={{
              fontSize: { xs: 30, sm: 38, md: 44 },
              lineHeight: 1.15,
              fontWeight: 800,
              letterSpacing: "-1.5px",
              color: "#edf6ff",
              mb: 1,
            }}
          >
            Game Analysis
          </Typography>

          <Typography
            sx={{
              color: "#9aacc2",
              fontSize: { xs: 14, sm: 15 },
              maxWidth: 650,
              lineHeight: 1.7,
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
                Import a game
              </Typography>

              <Typography
                variant="body2"
                sx={{ color: "#9aacc2", mt: 0.5 }}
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
                size="small"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" && input.trim() && !loading) {
                    open(input);
                  }
                }}
                placeholder="Paste game URL, username, or PGN..."
                sx={{
                  "& .MuiOutlinedInput-root": {
                    borderRadius: "10px",
                    backgroundColor: "#0d1b2d",
                    "& fieldset": {
                      borderColor: "rgba(151, 183, 210, 0.24)",
                    },
                    "&:hover fieldset": {
                      borderColor: "#397d82",
                    },
                    "&.Mui-focused fieldset": {
                      borderColor: "#36d6c5",
                    },
                  },
                }}
              />

              <Button
                variant="contained"
                disabled={loading || !input.trim()}
                onClick={() => open(input)}
                sx={{
                  ...actionButtonSx,
                  minWidth: { xs: "100%", sm: 125 },
                  backgroundColor: "#36d6c5",
                  "&:hover": {
                    backgroundColor: "#168e88",
                  },
                }}
              >
                {loading ? "Analyzing..." : "Analyze Game"}
              </Button>
            </Stack>
          </Stack>

          {error && (
            <Paper
              elevation={0}
              sx={{
                mt: 2,
                p: 1.5,
                backgroundColor: "#3b2028",
                color: "#ff9b91",
                border: "1px solid rgba(229, 115, 115, 0.35)",
                borderRadius: "10px",
              }}
            >
              <Typography variant="body2">{error}</Typography>
            </Paper>
          )}
        </Paper>

        {/* MAIN ANALYSIS LAYOUT */}
        <Box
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

          {/* LEFT COLUMN: BOARD */}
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
                    sx={{ color: "#8196aa" }}
                  >
                    {title || "Waiting for a game"}
                  </Typography>
                </Box>

                <Box
                  sx={{
                    px: 1.5,
                    py: 0.6,
                    borderRadius: "20px",
                    backgroundColor: loading ? "#382f1b" : "#102c32",
                    color: loading ? "#e8bd72" : "#36d6c5",
                    fontSize: 11,
                    fontWeight: 800,
                    letterSpacing: 0.5,
                  }}
                >
                  {loading ? "ENGINE RUNNING" : done ? "ANALYSIS COMPLETE" : "READY"}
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
                    borderRadius: "5px",
                    overflow: "hidden",
                    backgroundColor: "#33485c",
                    display: "flex",
                    flexDirection: "column",
                    justifyContent: "flex-end",
                  }}
                >
                  <Box
                    sx={{
                      height: `${whiteWinProbability}%`,
                      backgroundColor: "#0a1728",
                      transition: "height .3s ease",
                    }}
                  />
                </Box>

                <Box sx={{ flex: 1, minWidth: 0 }}>
                  <Box
                    sx={{
                      width: "100%",
                      overflow: "hidden",
                      borderRadius: "5px",
                      "& > div": {
                        width: "100%",
                      },
                    }}
                  >
                    <Chessboard
                      position={fens[ply]}
                      arePiecesDraggable={false}
                      boardOrientation={flip ? "black" : "white"}
                      customLightSquareStyle={{ backgroundColor: "#d8e7e8" }}
                      customDarkSquareStyle={{ backgroundColor: "#397d82" }}
                      customArrows={arrows}
                    />
                  </Box>
                </Box>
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
                  sx={{ color: "#8196aa" }}
                >
                  Use the move list or arrow keys to navigate.
                </Typography>

                <Button
                  size="small"
                  onClick={() => setFlip((f) => !f)}
                  sx={{
                    color: "#36d6c5",
                    fontWeight: 700,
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
                  borderTop: "1px solid rgba(151, 183, 210, 0.12)",
                }}
              >
                <Stack direction="row" spacing={0.75} alignItems="center">
                  <Box
                    sx={{
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      backgroundColor: "#36d6c5",
                    }}
                  />
                  <Typography variant="caption" color="text.secondary">
                    Best move
                  </Typography>
                </Stack>

                <Stack direction="row" spacing={0.75} alignItems="center">
                  <Box
                    sx={{
                      width: 9,
                      height: 9,
                      borderRadius: "50%",
                      backgroundColor: "#64a9e8",
                    }}
                  />
                  <Typography variant="caption" color="text.secondary">
                    Move played
                  </Typography>
                </Stack>
              </Stack>
            </Paper>
          </Box>

          {/* RIGHT COLUMN: ENGINE DETAILS */}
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
                  borderRadius: "12px",
                  backgroundColor: "#0a1728",
                  border: "1px solid rgba(151, 183, 210, 0.16)",
                }}
              >
                <Box>
                  <Typography
                    variant="caption"
                    sx={{
                      color: "#9aacc2",
                      fontWeight: 700,
                      letterSpacing: 0.8,
                    }}
                  >
                    STOCKFISH EVALUATION
                  </Typography>

                  <Typography
                    sx={{
                      fontSize: { xs: 32, sm: 38 },
                      fontWeight: 800,
                      color: "#36d6c5",
                      letterSpacing: "-1px",
                      lineHeight: 1.3,
                    }}
                  >
                    {evaluationLabel}
                  </Typography>

                  <Typography
                    variant="body2"
                    sx={{ color: "#9aacc2" }}
                  >
                    {evaluationSummary}
                  </Typography>
                </Box>

                <Box
                  sx={{
                    width: 52,
                    height: 52,
                    borderRadius: "15px",
                    display: "grid",
                    placeItems: "center",
                    backgroundColor: "rgba(54, 214, 197, 0.12)",
                    color: "#36d6c5",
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
                  borderRadius: "12px",
                  backgroundColor: "#0d1b2d",
                  border: "1px solid rgba(151, 183, 210, 0.16)",
                }}
              >
                <Typography
                  variant="overline"
                  sx={{
                    color: "#9aacc2",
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
                    fontWeight: 750,
                    color: "#36d6c5",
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
                    <Typography variant="caption" color="text.secondary">
                      Analyzing positions
                    </Typography>

                    <Typography
                      variant="caption"
                      sx={{ color: "#36d6c5", fontWeight: 700 }}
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
                      backgroundColor: "#102c32",
                      "& .MuiLinearProgress-bar": {
                        backgroundColor: "#36d6c5",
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
                    sx={{ color: "#edf6ff", fontWeight: 750, mb: 0.75 }}
                  >
                    Suggested Continuation
                  </Typography>

                  <Box
                    sx={{
                      p: 1.5,
                      borderRadius: "10px",
                      backgroundColor: "#0a1728",
                      border: "1px solid rgba(151, 183, 210, 0.16)",
                    }}
                  >
                    <Typography
                      variant="body2"
                      sx={{
                        color: "#9aacc2",
                        lineHeight: 1.8,
                        fontWeight: 600,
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
              <Stack
                direction="row"
                justifyContent="space-between"
                alignItems="center"
                sx={{ mb: 1.5 }}
              >
                <Box>
                  <Typography sx={sectionTitleSx}>
                    Evaluation Graph
                  </Typography>

                  <Typography variant="caption" color="text.secondary">
                    Track the advantage throughout the game
                  </Typography>
                </Box>
              </Stack>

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
                  color="text.secondary"
                  display="block"
                  sx={{ mt: 0.5, mb: 2 }}
                >
                  Performance breakdown for both players
                </Typography>

                {(["w", "b"] as const).map((side) => (
                  <Box
                    key={side}
                    sx={{
                      mb: 1.5,
                      p: 2,
                      borderRadius: "11px",
                      backgroundColor: "#0a1728",
                      border: "1px solid rgba(151, 183, 210, 0.16)",
                    }}
                  >
                    <Stack
                      direction="row"
                      justifyContent="space-between"
                      alignItems="center"
                      sx={{ mb: 1.5 }}
                    >
                      <Typography
                        sx={{ color: "#edf6ff", fontWeight: 750 }}
                      >
                        {side === "w" ? "White" : "Black"}
                      </Typography>

                      <Typography
                        sx={{
                          fontSize: 20,
                          fontWeight: 800,
                          color: "#36d6c5",
                        }}
                      >
                        {(
                          summary[side].acc /
                          Math.max(summary[side].n, 1)
                        ).toFixed(1)}
                        %
                      </Typography>
                    </Stack>

                    <Stack
                      direction="row"
                      flexWrap="wrap"
                      gap={1}
                    >
                      {[
                        {
                          label: "Brilliant",
                          count: summary[side].counts.brilliant ?? 0,
                          color: COLOR.brilliant,
                        },
                        {
                          label: "Best",
                          count: summary[side].counts.best ?? 0,
                          color: COLOR.best,
                        },
                        {
                          label: "Good",
                          count: summary[side].counts.good ?? 0,
                          color: COLOR.good,
                        },
                        {
                          label: "Inaccuracy",
                          count: summary[side].counts.inaccuracy ?? 0,
                          color: COLOR.inaccuracy,
                        },
                        {
                          label: "Mistake",
                          count: summary[side].counts.mistake ?? 0,
                          color: COLOR.mistake,
                        },
                        {
                          label: "Blunder",
                          count: summary[side].counts.blunder ?? 0,
                          color: COLOR.blunder,
                        },
                      ].map((item) => (
                        <Box
                          key={item.label}
                          sx={{
                            px: 1,
                            py: 0.6,
                            borderRadius: "7px",
                            backgroundColor: `${item.color}15`,
                            color: item.color,
                            fontSize: 11,
                            fontWeight: 750,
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

              <Typography variant="caption" color="text.secondary">
                Select any move to inspect that position
              </Typography>
            </Box>

            <Typography
              variant="caption"
              sx={{
                px: 1.5,
                py: 0.6,
                backgroundColor: "#edf2eb",
                color: "#5ce9d8",
                borderRadius: "20px",
                fontWeight: 750,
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
              borderRadius: "10px",
              backgroundColor: "#091626",
              border: "1px solid rgba(151, 183, 210, 0.12)",
            }}
          >
            {moves.length === 0 && (
              <Typography color="text.secondary" p={1}>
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
                    borderRadius: "7px",
                    textTransform: "none",
                    fontWeight: active ? 750 : 600,
                    color: active
                      ? "#12243a"
                      : classification
                        ? COLOR[classification] ?? "#9aacc2"
                        : "#9aacc2",
                    backgroundColor: active ? "#36d6c5" : "transparent",
                    "&:hover": {
                      backgroundColor: active ? "#168e88" : "rgba(54, 214, 197, 0.12)",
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
            color="text.secondary"
            sx={{ display: "block", mt: 1 }}
          >
            Move symbols are estimates based on engine evaluations.
            Use the left and right arrow keys to navigate.
          </Typography>

          {/* NAVIGATION BUTTONS */}
          <Stack
            direction="row"
            flexWrap="wrap"
            gap={1}
            sx={{
              mt: 2.5,
              pt: 2,
              borderTop: "1px solid rgba(151, 183, 210, 0.12)",
            }}
          >
            <Button
              variant="outlined"
              disabled={ply === 0}
              onClick={() => setPly((p) => Math.max(0, p - 1))}
              sx={{
                ...actionButtonSx,
                borderColor: "rgba(151, 183, 210, 0.24)",
                color: "#36d6c5",
              }}
            >
              ← Previous
            </Button>

            <Button
              variant="outlined"
              disabled={ply >= moves.length}
              onClick={() =>
                setPly((p) => Math.min(moves.length, p + 1))
              }
              sx={{
                ...actionButtonSx,
                borderColor: "rgba(151, 183, 210, 0.24)",
                color: "#36d6c5",
              }}
            >
              Next →
            </Button>

            <Button
              variant="contained"
              disabled={!done}
              onClick={handleSave}
              sx={{
                ...actionButtonSx,
                ml: { xs: 0, sm: "auto" },
                backgroundColor: "#36d6c5",
                "&:hover": {
                  backgroundColor: "#168e88",
                },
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
              color="text.secondary"
              display="block"
              sx={{ mt: 0.5, mb: 2 }}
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
                  borderTop: "1px solid rgba(151, 183, 210, 0.12)",
                  py: 1,
                }}
              >
                <Button
                  onClick={() => open(game.pgn, game.evals)}
                  sx={{
                    flex: 1,
                    minWidth: 0,
                    textTransform: "none",
                    textAlign: "left",
                    justifyContent: "flex-start",
                    color: "#36d6c5",
                    fontWeight: 650,
                    overflowWrap: "anywhere",
                  }}
                >
                  {game.title}
                </Button>

                <Button
                  color="error"
                  size="small"
                  onClick={async () => {
                    await removeGame(game.id);
                    setSaved(await listSaved());
                  }}
                  sx={{
                    textTransform: "none",
                    fontWeight: 650,
                  }}
                >
                  Delete
                </Button>
              </Stack>
            ))}
          </Paper>
        )}

        {/* FOOTER NOTE */}
        <Typography
          variant="caption"
          sx={{
            display: "block",
            textAlign: "center",
            color: "#8196aa",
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
