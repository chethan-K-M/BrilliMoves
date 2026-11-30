
"use client";

import { useCallback, useEffect, useRef, useState } from "react";
import { Chess, Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  Box,
  Button,
  Chip,
  CircularProgress,
  Paper,
  Stack,
  Typography,
} from "@mui/material";

type Puzzle = {
  id: string;
  rating: number;
  solution: string[];
  themes: string[];
};

const panelSx = {
  background: "linear-gradient(145deg, #102238 0%, #0b192a 100%)",
  color: "#edf6ff",
  border: "1px solid rgba(67, 219, 204, 0.18)",
  borderRadius: 3,
  boxShadow: "0 18px 45px rgba(0, 0, 0, 0.22)",
};

export default function Puzzles() {
  const game = useRef(new Chess());

  const [puz, setPuz] = useState<Puzzle | null>(null);
  const [fen, setFen] = useState(game.current.fen());
  const [step, setStep] = useState(0);
  const [msg, setMsg] = useState("Loading puzzle...");
  const [hint, setHint] = useState(false);
  const [orient, setOrient] = useState<"white" | "black">("white");
  const [loading, setLoading] = useState(false);
  const [loadError, setLoadError] = useState("");

  const load = useCallback(async () => {
    setLoading(true);
    setLoadError("");
    setMsg("Loading puzzle...");
    setHint(false);
    setPuz(null);

    try {
      let response = await fetch("https://lichess.org/api/puzzle/next");

      if (!response.ok) {
        response = await fetch("https://lichess.org/api/puzzle/daily");
      }

      if (!response.ok) {
        throw new Error("Unable to fetch puzzle");
      }

      const data = await response.json();
      const chess = new Chess();

      for (const san of data.game.pgn.split(/\s+/).filter(Boolean)) {
        chess.move(san);
      }

      // The solver moves first. Step back if the PGN
      // already contains the first solution move.
      const first = data.puzzle.solution[0];

      if (
        !chess
          .moves({ verbose: true })
          .some(
            (move) =>
              move.from + move.to + (move.promotion ?? "") === first
          )
      ) {
        chess.undo();
      }

      game.current = chess;

      setPuz(data.puzzle);
      setStep(0);
      setFen(chess.fen());

      const orientation = chess.turn() === "w" ? "white" : "black";
      setOrient(orientation);

      setMsg(
        `Find the best move for ${chess.turn() === "w" ? "White" : "Black"}`
      );
    } catch (error) {
      console.error("Puzzle loading failed:", error);
      setLoadError("Couldn't load a puzzle. Check your connection and try again.");
      setMsg("Puzzle unavailable. Please try again.");
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void load();
  }, [load]);

  const want = puz?.solution[step];

  const drop = (from: Square, to: Square): boolean => {
    const chess = game.current;

    if (!puz || !want || chess.turn() !== (orient === "white" ? "w" : "b")) {
      return false;
    }

    if (!want.startsWith(from + to)) {
      setMsg("Not the best move. Try again.");
      return false;
    }

    try {
      chess.move({
        from,
        to,
        promotion: want[4] ?? "q",
      });
    } catch {
      return false;
    }

    setFen(chess.fen());
    setHint(false);

    const next = step + 1;

    if (next >= puz.solution.length) {
      setStep(next);
      setMsg("Puzzle solved! Excellent work.");
      return true;
    }

    setMsg("Good move...");

    setTimeout(() => {
      if (game.current !== chess) return;

      const response = puz.solution[next];

      chess.move({
        from: response.slice(0, 2),
        to: response.slice(2, 4),
        promotion: response[4] ?? "q",
      });

      setFen(chess.fen());
      setStep(next + 1);
      setMsg("Your move");
    }, 400);

    return true;
  };

  const arrows: [Square, Square, string][] =
    hint && want
      ? [
          [
            want.slice(0, 2) as Square,
            want.slice(2, 4) as Square,
            "#36d6c5",
          ],
        ]
      : [];

  const solved = Boolean(puz && step >= puz.solution.length);

  return (
    <Box
      className="puzzles-page"
      sx={{
        minHeight: "100vh",
        px: { xs: 1.5, sm: 3, md: 4 },
        py: { xs: 3, md: 5 },
        color: "#edf6ff",
        background:
          "radial-gradient(circle at 12% 8%, rgba(25, 173, 166, 0.12), transparent 30%), #07111f",
      }}
    >
      <Box sx={{ maxWidth: 1180, mx: "auto" }}>
        <Box sx={{ mb: 3 }}>
          <Typography
            variant="overline"
            sx={{
              color: "#36d6c5",
              letterSpacing: 3,
              fontWeight: 800,
            }}
          >
            TRAIN YOUR MIND
          </Typography>

          <Typography
            variant="h3"
            sx={{
              fontWeight: 900,
              letterSpacing: -1.2,
              fontSize: { xs: "2rem", md: "2.8rem" },
            }}
          >
            Chess Puzzles
          </Typography>

          <Typography sx={{ color: "#9aacc2", mt: 1 }}>
            Sharpen your tactical vision. Find the winning move.
          </Typography>
        </Box>

        <Box
          className="puzzles-layout"
          sx={{
            display: "grid",
            gap: 3,
            alignItems: "start",
            gridTemplateColumns: {
              xs: "minmax(0, 1fr)",
              md: "minmax(0, 1.35fr) minmax(280px, 0.65fr)",
            },
          }}
        >
          {/* Chessboard */}
          <Paper
            elevation={0}
            sx={{
              ...panelSx,
              p: { xs: 1, sm: 2 },
              overflow: "hidden",
            }}
          >
            <Box
              sx={{
                width: "100%",
                maxWidth: 680,
                mx: "auto",
                position: "relative",
                overflow: "hidden",
                borderRadius: 2,
              }}
            >
              <Chessboard
                position={fen}
                onPieceDrop={drop}
                onPromotionCheck={() => false}
                boardOrientation={orient}
                customArrows={arrows}
                customLightSquareStyle={{
                  backgroundColor: "#dce9e7",
                }}
                customDarkSquareStyle={{
                  backgroundColor: "#397f7c",
                }}
              />
              {loading && (
                <Box
                  className="puzzle-loading-overlay"
                  role="status"
                  aria-live="polite"
                  sx={{
                    position: "absolute",
                    inset: 0,
                    zIndex: 2,
                    display: "flex",
                    flexDirection: "column",
                    alignItems: "center",
                    justifyContent: "center",
                    gap: 1.5,
                    borderRadius: 2,
                    color: "#edf6ff",
                    background: "rgba(7,17,31,0.78)",
                    backdropFilter: "blur(5px)",
                  }}
                >
                  <CircularProgress size={34} sx={{ color: "#36d6c5" }} />
                  <Typography sx={{ fontSize: 13, fontWeight: 700 }}>
                    Finding your next puzzle...
                  </Typography>
                </Box>
              )}
            </Box>
          </Paper>

          {/* Puzzle information and controls */}
          <Paper
            elevation={0}
            sx={{
              ...panelSx,
              p: { xs: 2.5, sm: 3 },
            }}
          >
            <Stack spacing={2.5}>
              <Box>
                <Typography
                  variant="overline"
                  sx={{
                    color: "#d9b76e",
                    fontWeight: 800,
                    letterSpacing: 2,
                  }}
                >
                  DAILY CHALLENGE
                </Typography>

                <Typography variant="h5" fontWeight={800}>
                  Puzzle Arena
                </Typography>

                <Typography
                  variant="body2"
                  sx={{ color: "#9aacc2", mt: 0.5 }}
                >
                  Test your calculation and discover the strongest move.
                </Typography>
              </Box>

              <Box
                sx={{
                  p: 2,
                  borderRadius: 2,
                  background: "rgba(54, 214, 197, 0.07)",
                  border: "1px solid rgba(54, 214, 197, 0.2)",
                }}
              >
                <Typography
                  aria-live="polite"
                  fontWeight={700}
                  sx={{
                    color: solved ? "#d9b76e" : "#e7f4f7",
                    lineHeight: 1.6,
                  }}
                >
                  {msg}
                </Typography>
                {loadError && (
                  <Button
                    size="small"
                    onClick={() => void load()}
                    disabled={loading}
                    sx={{ mt: 1, px: 0, color: "#36d6c5", fontWeight: 800, textTransform: "none" }}
                  >
                    Try loading again
                  </Button>
                )}
              </Box>

              {puz && (
                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: 2,
                    p: 2,
                    borderRadius: 2,
                    backgroundColor: "rgba(255,255,255,0.035)",
                    border: "1px solid rgba(255,255,255,0.07)",
                  }}
                >
                  <Box>
                    <Typography
                      variant="caption"
                      sx={{ color: "#9aacc2" }}
                    >
                      PUZZLE RATING
                    </Typography>

                    <Typography
                      variant="h4"
                      fontWeight={900}
                      sx={{ color: "#36d6c5" }}
                    >
                      {puz.rating}
                    </Typography>
                  </Box>

                  <Chip
                    label={solved ? "Completed" : "In progress"}
                    sx={{
                      color: solved ? "#d9b76e" : "#36d6c5",
                      backgroundColor: solved
                        ? "rgba(217,183,110,0.12)"
                        : "rgba(54,214,197,0.10)",
                      border: "1px solid rgba(54,214,197,0.2)",
                      fontWeight: 700,
                    }}
                  />
                </Box>
              )}

              {solved && puz && (
                <Box>
                  <Typography
                    variant="subtitle2"
                    sx={{ color: "#9aacc2", mb: 1 }}
                  >
                    PUZZLE THEMES
                  </Typography>

                  <Stack
                    direction="row"
                    spacing={1}
                    flexWrap="wrap"
                    useFlexGap
                  >
                    {puz.themes.map((theme) => (
                      <Chip
                        key={theme}
                        size="small"
                        label={theme}
                        sx={{
                          color: "#d9b76e",
                          backgroundColor: "rgba(217,183,110,0.10)",
                          border: "1px solid rgba(217,183,110,0.22)",
                        }}
                      />
                    ))}
                  </Stack>
                </Box>
              )}

              <Box>
                <Typography
                  variant="subtitle2"
                  sx={{ color: "#9aacc2", mb: 1 }}
                >
                  YOUR PROGRESS
                </Typography>

                <Box
                  sx={{
                    height: 6,
                    borderRadius: 10,
                    backgroundColor: "rgba(255,255,255,0.08)",
                    overflow: "hidden",
                  }}
                >
                  <Box
                    sx={{
                      width: puz
                        ? `${Math.min(
                            100,
                            (step / puz.solution.length) * 100
                          )}%`
                        : "0%",
                      height: "100%",
                      borderRadius: 10,
                      background:
                        "linear-gradient(90deg, #20a99f, #54e5d2)",
                      transition: "width 250ms ease",
                    }}
                  />
                </Box>

                <Typography
                  variant="caption"
                  sx={{ color: "#9aacc2", mt: 0.75, display: "block" }}
                >
                  {puz ? `${Math.min(step, puz.solution.length)} / ${puz.solution.length} moves` : "Waiting for puzzle"}
                </Typography>
              </Box>

              <Stack spacing={1.25}>
                <Button
                  fullWidth
                  variant="outlined"
                  disabled={!want || solved || loading}
                  onClick={() => setHint(true)}
                  sx={{
                    py: 1.2,
                    color: "#36d6c5",
                    borderColor: "rgba(54,214,197,0.55)",
                    fontWeight: 800,
                    "&:hover": {
                      borderColor: "#36d6c5",
                      backgroundColor: "rgba(54,214,197,0.08)",
                    },
                    "&.Mui-disabled": {
                      color: "rgba(255,255,255,0.25)",
                      borderColor: "rgba(255,255,255,0.12)",
                    },
                  }}
                >
                  Show Hint
                </Button>

                <Button
                  fullWidth
                  variant="contained"
                  disabled={loading}
                  onClick={() => void load()}
                  sx={{
                    py: 1.3,
                    color: "#04151b",
                    fontWeight: 900,
                    background:
                      "linear-gradient(100deg, #22b8aa, #55e2d0)",
                    boxShadow: "0 8px 22px rgba(32,184,170,0.18)",
                    "&:hover": {
                      background:
                        "linear-gradient(100deg, #36cbbb, #70f0df)",
                    },
                    "&.Mui-disabled": {
                      color: "rgba(255,255,255,0.35)",
                      backgroundColor: "#26394a",
                    },
                  }}
                >
                  {loading ? "Loading..." : loadError ? "Try Again" : "Next Puzzle"}
                </Button>
              </Stack>

              <Typography
                variant="caption"
                sx={{
                  color: "#71869e",
                  lineHeight: 1.7,
                }}
              >
                Tip: Look for checks, captures, and threats before choosing
                your move.
              </Typography>
            </Stack>
          </Paper>
        </Box>
      </Box>
    </Box>
  );
}
