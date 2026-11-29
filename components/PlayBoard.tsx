"use client";

import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type CSSProperties,
} from "react";
import { Chess, Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import {
  Box,
  Button,
  Divider,
  Paper,
  Slider,
  Stack,
  TextField,
  Typography,
} from "@mui/material";
import { Engine } from "../lib/engine";

const LEVELS: [number, number][] = [
  [0, 50],
  [2, 50],
  [4, 100],
  [7, 150],
  [10, 200],
  [13, 300],
  [16, 500],
  [20, 800],
];

type PromotionPiece = "q" | "r" | "b" | "n";
type Color = "w" | "b";
type Clocks = Record<Color, number>;

const COLORS = {
  background: "#07111f",
  surface: "#0d1b2d",
  surfaceLight: "#12243a",
  teal: "#36d6c5",
  tealDark: "#20a99f",
  gold: "#d9b76e",
  text: "#edf6ff",
  muted: "#9aacc2",
  border: "rgba(54, 214, 197, 0.16)",
  danger: "#f87171",
};

const PIECE_SYMBOLS: Record<string, string> = {
  p: "♟",
  n: "♞",
  b: "♝",
  r: "♜",
  q: "♛",
  k: "♚",
  P: "♙",
  N: "♘",
  B: "♗",
  R: "♖",
  Q: "♕",
  K: "♔",
};

const panelSx = {
  background: `linear-gradient(145deg, ${COLORS.surfaceLight}, ${COLORS.surface})`,
  color: COLORS.text,
  border: `1px solid ${COLORS.border}`,
  borderRadius: { xs: 3, sm: 4 },
  boxShadow: "0 18px 55px rgba(0,0,0,0.25)",
};

const sectionTitleSx = {
  color: COLORS.text,
  fontWeight: 800,
  letterSpacing: "-0.02em",
};

const tealButtonSx = {
  bgcolor: COLORS.teal,
  color: COLORS.background,
  fontWeight: 800,
  borderRadius: 2,
  px: 2,
  py: 1.1,
  textTransform: "none",
  boxShadow: "0 6px 20px rgba(54,214,197,0.15)",
  "&:hover": {
    bgcolor: "#62e4d6",
    boxShadow: "0 8px 25px rgba(54,214,197,0.25)",
  },
  "&.Mui-disabled": {
    bgcolor: "rgba(54,214,197,0.2)",
    color: "rgba(237,246,255,0.4)",
  },
};

const outlinedButtonSx = {
  color: COLORS.text,
  borderColor: "rgba(154,172,194,0.35)",
  borderRadius: 2,
  px: 2,
  py: 1.1,
  fontWeight: 700,
  textTransform: "none",
  "&:hover": {
    borderColor: COLORS.teal,
    bgcolor: "rgba(54,214,197,0.07)",
  },
  "&.Mui-disabled": {
    color: "rgba(237,246,255,0.3)",
    borderColor: "rgba(154,172,194,0.12)",
  },
};

const textFieldSx = {
  "& .MuiInputLabel-root": {
    color: COLORS.muted,
  },
  "& .MuiInputLabel-root.Mui-focused": {
    color: COLORS.teal,
  },
  "& .MuiOutlinedInput-root": {
    color: COLORS.text,
    borderRadius: 2,
    "& fieldset": {
      borderColor: "rgba(154,172,194,0.25)",
    },
    "&:hover fieldset": {
      borderColor: "rgba(54,214,197,0.55)",
    },
    "&.Mui-focused fieldset": {
      borderColor: COLORS.teal,
    },
  },
  "& input": {
    color: COLORS.text,
  },
  "& .MuiInputBase-input.Mui-disabled": {
    WebkitTextFillColor: COLORS.muted,
  },
};

function formatTime(seconds: number): string {
  const total = Math.max(0, Math.ceil(seconds));
  const minutes = Math.floor(total / 60);
  const secs = total % 60;

  return `${String(minutes).padStart(2, "0")}:${String(secs).padStart(2, "0")}`;
}

export default function PlayBoard() {
  const game = useRef(new Chess());
  const engine = useRef<Engine | undefined>(undefined);
  const generation = useRef(0);
  const lastTick = useRef(Date.now());

  const initialClocks: Clocks = { w: 600, b: 600 };

  const [fen, setFen] = useState(game.current.fen());
  const [selectedSquare, setSelectedSquare] = useState<Square | null>(null);
  const [level, setLevel] = useState(4);
  const [side, setSide] = useState<Color>("w");
  const [thinking, setThinking] = useState(false);
  const [engineError, setEngineError] = useState("");

  const [baseMinutes, setBaseMinutes] = useState(10);
  const [incrementSeconds, setIncrementSeconds] = useState(0);
  const [clocks, setClocksState] = useState<Clocks>(initialClocks);
  const clocksRef = useRef<Clocks>(initialClocks);
  const [clockStarted, setClockStarted] = useState(false);
  const [timeExpired, setTimeExpired] = useState<Color | null>(null);
  const timeExpiredRef = useRef<Color | null>(null);

  const clockHistory = useRef<Clocks[]>([]);

  const updateClocks = (update: (previous: Clocks) => Clocks) => {
    const next = update(clocksRef.current);
    clocksRef.current = next;
    setClocksState(next);
  };

  const updateExpired = (color: Color | null) => {
    timeExpiredRef.current = color;
    setTimeExpired(color);
  };

  const resetClocks = () => {
    const fresh = {
      w: baseMinutes * 60,
      b: baseMinutes * 60,
    };

    clocksRef.current = fresh;
    setClocksState(fresh);
    clockHistory.current = [];
    setClockStarted(false);
    updateExpired(null);
    lastTick.current = Date.now();
  };

  useEffect(() => {
    return () => {
      generation.current++;
      engine.current?.terminate();
      engine.current = undefined;
    };
  }, []);

  // Chess clock: the side to move loses time, even while Stockfish thinks.
  useEffect(() => {
    lastTick.current = Date.now();

    const timer = setInterval(() => {
      const now = Date.now();
      const elapsed = (now - lastTick.current) / 1000;
      lastTick.current = now;

      if (
        !clockStarted ||
        timeExpiredRef.current ||
        game.current.isGameOver()
      ) {
        return;
      }

      const color = game.current.turn() as Color;
      const remaining = clocksRef.current[color] - elapsed;

      if (remaining <= 0) {
        updateClocks((previous) => ({
          ...previous,
          [color]: 0,
        }));
        updateExpired(color);
        setClockStarted(false);
      } else {
        updateClocks((previous) => ({
          ...previous,
          [color]: remaining,
        }));
      }
    }, 100);

    return () => clearInterval(timer);
  }, [clockStarted, fen]);

  const reply = useCallback(async () => {
    const currentGame = game.current;

    if (currentGame.isGameOver() || timeExpiredRef.current) {
      setThinking(false);
      return;
    }

    const requestId = generation.current;
    setThinking(true);
    setEngineError("");

    try {
      engine.current ??= new Engine();

      const [skill, thinkTime] = LEVELS[level - 1];
      engine.current.option("Skill Level", skill);

      const result = await engine.current.play(
        currentGame.fen(),
        thinkTime
      );

      if (
        requestId !== generation.current ||
        timeExpiredRef.current ||
        clocksRef.current[currentGame.turn() as Color] <= 0
      ) {
        return;
      }

      const match = String(result).match(
        /\b[a-h][1-8][a-h][1-8][qrbn]?\b/
      );

      if (!match) {
        throw new Error("Stockfish did not return a valid move.");
      }

      const uci = match[0];
      const mover = currentGame.turn() as Color;

      clockHistory.current.push({ ...clocksRef.current });

      currentGame.move({
        from: uci.slice(0, 2) as Square,
        to: uci.slice(2, 4) as Square,
        ...(uci[4] ? { promotion: uci[4] as PromotionPiece } : {}),
      });

      updateClocks((previous) => ({
        ...previous,
        [mover]: previous[mover] + incrementSeconds,
      }));

      setFen(currentGame.fen());
    } catch (error) {
      if (requestId === generation.current) {
        console.error("Stockfish move failed:", error);
        setEngineError(
          "The computer could not make a move. Please start a new game."
        );
      }
    } finally {
      if (requestId === generation.current) {
        setThinking(false);
      }
    }
  }, [level, incrementSeconds]);

  const drop = (
    from: Square,
    to: Square,
    promotion: PromotionPiece = "q"
  ): boolean => {
    const currentGame = game.current;

    if (
      thinking ||
      currentGame.isGameOver() ||
      timeExpiredRef.current ||
      currentGame.turn() !== side
    ) {
      return false;
    }

    const mover = currentGame.turn() as Color;

    try {
      clockHistory.current.push({ ...clocksRef.current });
      currentGame.move({ from, to, promotion });
    } catch {
      clockHistory.current.pop();
      setSelectedSquare(from);
      return false;
    }

    setSelectedSquare(null);

    updateClocks((previous) => ({
      ...previous,
      [mover]: previous[mover] + incrementSeconds,
    }));

    setClockStarted(true);
    setFen(currentGame.fen());
    void reply();

    return true;
  };

  const start = (newSide: Color) => {
    generation.current++;
    game.current = new Chess();

    setSide(newSide);
    setSelectedSquare(null);
    setFen(game.current.fen());
    setThinking(false);
    setEngineError("");
    resetClocks();

    // When playing Black, Stockfish makes the first move as White.
    if (newSide === "b") {
      setClockStarted(true);
      void reply();
    }
  };

  const undo = () => {
    const currentGame = game.current;

    if (
      thinking ||
      currentGame.history().length === 0 ||
      timeExpiredRef.current
    ) {
      return;
    }

    generation.current++;
    setThinking(false);
    setEngineError("");

    currentGame.undo();
    setSelectedSquare(null);

    let snapshot = clockHistory.current.pop();

    if (
      currentGame.history().length > 0 &&
      currentGame.turn() !== side
    ) {
      currentGame.undo();
      snapshot = clockHistory.current.pop() ?? snapshot;
    }

    if (snapshot) {
      clocksRef.current = { ...snapshot };
      setClocksState({ ...snapshot });
    }

    setClockStarted(currentGame.history().length > 0);
    updateExpired(null);
    lastTick.current = Date.now();
    setFen(currentGame.fen());
  };

  const currentGame = game.current;
  const moveHistory = currentGame.history({ verbose: true });

  const capturedByWhite = moveHistory.filter(
    (move) => move.color === "w" && move.captured
  );

  const capturedByBlack = moveHistory.filter(
    (move) => move.color === "b" && move.captured
  );

  const lastMove = moveHistory[moveHistory.length - 1];

  const checkedKingSquare = currentGame.isCheck()
    ? currentGame
        .board()
        .flat()
        .find(
          (piece) =>
            piece?.type === "k" &&
            piece.color === currentGame.turn()
        )?.square
    : undefined;

  const legalMoves = selectedSquare
    ? currentGame.moves({ square: selectedSquare, verbose: true })
    : [];

  const customSquareStyles: Record<string, CSSProperties> = {};

  if (lastMove) {
    customSquareStyles[lastMove.from] = {
      backgroundColor: "rgba(217, 183, 110, 0.40)",
    };

    customSquareStyles[lastMove.to] = {
      ...customSquareStyles[lastMove.to],
      backgroundColor: "rgba(217, 183, 110, 0.58)",
    };
  }

  if (checkedKingSquare) {
    customSquareStyles[checkedKingSquare] = {
      ...customSquareStyles[checkedKingSquare],
      backgroundColor: "rgba(239, 68, 68, 0.65)",
    };
  }

  if (selectedSquare) {
    customSquareStyles[selectedSquare] = {
      ...customSquareStyles[selectedSquare],
      backgroundColor: "rgba(54, 214, 197, 0.38)",
      boxShadow: "inset 0 0 0 3px rgba(54, 214, 197, 0.95)",
    };
  }

  for (const move of legalMoves) {
    const targetPiece = currentGame.get(move.to);

    customSquareStyles[move.to] = {
      ...customSquareStyles[move.to],
      backgroundImage: targetPiece
        ? "radial-gradient(transparent 56%, rgba(7,17,31,0.75) 58%, rgba(7,17,31,0.75) 66%, transparent 68%)"
        : "radial-gradient(rgba(7,17,31,0.38) 18%, transparent 20%)",
    };
  }

  const selectSquare = (square: Square) => {
    const current = game.current;

    if (
      thinking ||
      current.isGameOver() ||
      timeExpiredRef.current ||
      current.turn() !== side
    ) {
      setSelectedSquare(null);
      return;
    }

    const piece = current.get(square);

    if (piece && piece.color === side) {
      setSelectedSquare((previous) =>
        previous === square ? null : square
      );
    } else if (!piece) {
      if (!selectedSquare) setSelectedSquare(null);
    } else {
      setSelectedSquare(null);
    }
  };

  const finished = currentGame.isGameOver() || timeExpired !== null;

  const status = timeExpired
    ? `Time out! ${timeExpired === "w" ? "White" : "Black"} loses on time.`
    : currentGame.isCheckmate()
      ? `Checkmate! ${currentGame.turn() === "w" ? "Black" : "White"} wins.`
      : currentGame.isStalemate()
        ? "Draw — stalemate."
        : currentGame.isInsufficientMaterial()
          ? "Draw — insufficient material."
          : currentGame.isDraw()
            ? "Draw — the game is drawn."
            : currentGame.isCheck()
              ? `${currentGame.turn() === "w" ? "White" : "Black"} is in check!`
              : thinking
                ? "Stockfish is thinking…"
                : currentGame.turn() === side
                  ? "Your move"
                  : "Computer to move";

  const settingsLocked =
    clockStarted ||
    thinking ||
    moveHistory.length > 0;

  const statusIsDanger =
    Boolean(timeExpired) ||
    currentGame.isCheckmate() ||
    currentGame.isCheck();

  return (
    <Box
      sx={{
        minHeight: "100vh",
        width: "100%",
        px: { xs: 1.5, sm: 2.5, md: 4 },
        py: { xs: 3, sm: 4, md: 5 },
        background: `
          radial-gradient(ellipse at 15% 0%, rgba(32,169,159,0.12), transparent 36%),
          radial-gradient(ellipse at 95% 85%, rgba(217,183,110,0.08), transparent 32%),
          ${COLORS.background}
        `,
      }}
    >
      <Box sx={{ maxWidth: 1320, mx: "auto" }}>
        {/* Page heading */}
        <Box sx={{ mb: { xs: 3, md: 4 }, textAlign: "center" }}>
          <Typography
            sx={{
              color: COLORS.gold,
              fontSize: 11,
              fontWeight: 800,
              letterSpacing: "0.24em",
              mb: 1,
            }}
          >
            BRILLIMOVES ARENA
          </Typography>

          <Typography
            component="h1"
            sx={{
              color: COLORS.text,
              fontSize: { xs: "2rem", sm: "2.7rem", md: "3.2rem" },
              fontWeight: 800,
              letterSpacing: "-0.045em",
              lineHeight: 1.1,
            }}
          >
            Play Chess
            <Box component="span" sx={{ color: COLORS.teal }}>
              .
            </Box>
          </Typography>

          <Typography
            sx={{
              color: COLORS.muted,
              mt: 1.2,
              maxWidth: 560,
              mx: "auto",
              fontSize: { xs: 13, sm: 15 },
              lineHeight: 1.7,
            }}
          >
            Challenge Stockfish, sharpen your decisions, and make every move
            count.
          </Typography>
        </Box>

        {/* Main game layout */}
        <Box
          sx={{
            display: "grid",
            alignItems: "start",
            gap: { xs: 2.5, md: 3 },
            gridTemplateColumns: {
              xs: "minmax(0, 1fr)",
              md: "minmax(0, 1.15fr) minmax(310px, 0.85fr)",
            },
          }}
        >
          {/* Chessboard panel */}
          <Paper
            elevation={0}
            sx={{
              ...panelSx,
              width: "100%",
              maxWidth: 720,
              mx: "auto",
              p: { xs: 1.5, sm: 2.5, md: 3 },
              overflow: "hidden",
            }}
          >
            <Stack spacing={2}>
              <Box
                sx={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  gap: 1,
                  flexWrap: "wrap",
                }}
              >
                <Box>
                  <Typography sx={sectionTitleSx} variant="h6">
                    The Board
                  </Typography>
                  <Typography
                    sx={{ color: COLORS.muted, fontSize: 12, mt: 0.3 }}
                  >
                    Play against Stockfish
                  </Typography>
                </Box>

                <Box
                  sx={{
                    display: "flex",
                    alignItems: "center",
                    gap: 0.8,
                    px: 1.3,
                    py: 0.7,
                    borderRadius: 10,
                    bgcolor: "rgba(54,214,197,0.09)",
                    border: `1px solid ${COLORS.border}`,
                  }}
                >
                  <Box
                    sx={{
                      width: 7,
                      height: 7,
                      borderRadius: "50%",
                      bgcolor: thinking ? COLORS.gold : COLORS.teal,
                      boxShadow: `0 0 10px ${thinking ? COLORS.gold : COLORS.teal}`,
                    }}
                  />
                  <Typography
                    sx={{
                      color: thinking ? COLORS.gold : COLORS.teal,
                      fontSize: 10,
                      fontWeight: 800,
                      letterSpacing: "0.1em",
                    }}
                  >
                    {thinking ? "ENGINE THINKING" : "READY TO PLAY"}
                  </Typography>
                </Box>
              </Box>

              <Box
                sx={{
                  width: "100%",
                  mx: "auto",
                  p: { xs: 0.7, sm: 1 },
                  borderRadius: 2.5,
                  border: "1px solid rgba(217,183,110,0.22)",
                  background:
                    "linear-gradient(145deg, rgba(217,183,110,0.12), rgba(54,214,197,0.04))",
                  boxShadow:
                    "0 0 0 5px rgba(54,214,197,0.025), 0 18px 45px rgba(0,0,0,0.3)",
                }}
              >
                <Box
                  sx={{
                    width: "100%",
                    overflow: "hidden",
                    borderRadius: 1,
                    lineHeight: 0,
                    "& > div": {
                      width: "100%",
                    },
                  }}
                >
                  <Chessboard
                    position={fen}
                    boardOrientation={side === "w" ? "white" : "black"}
                    customSquareStyles={customSquareStyles}
                    customDarkSquareStyle={{ backgroundColor: "#557c76" }}
                    customLightSquareStyle={{ backgroundColor: "#e4e4d7" }}
                    onSquareClick={(square) => selectSquare(square)}
                    onPieceDragBegin={(_piece, sourceSquare) => {
                      const piece = game.current.get(sourceSquare);
                      if (piece && piece.color === side) {
                        setSelectedSquare(sourceSquare);
                      }
                    }}
                    onPieceDrop={(sourceSquare, targetSquare) =>
                      drop(sourceSquare, targetSquare)
                    }
                    onPromotionCheck={(sourceSquare, targetSquare, piece) =>
                      ((piece === "wP" &&
                        sourceSquare[1] === "7" &&
                        targetSquare[1] === "8") ||
                        (piece === "bP" &&
                          sourceSquare[1] === "2" &&
                          targetSquare[1] === "1")) &&
                      Math.abs(
                        sourceSquare.charCodeAt(0) -
                          targetSquare.charCodeAt(0)
                      ) <= 1
                    }
                    onPromotionPieceSelect={(
                      piece,
                      promoteFromSquare,
                      promoteToSquare
                    ) => {
                      if (
                        !piece ||
                        !promoteFromSquare ||
                        !promoteToSquare
                      ) {
                        return false;
                      }

                      const promotion = piece[1].toLowerCase();

                      if (
                        promotion !== "q" &&
                        promotion !== "r" &&
                        promotion !== "b" &&
                        promotion !== "n"
                      ) {
                        return false;
                      }

                      return drop(
                        promoteFromSquare,
                        promoteToSquare,
                        promotion
                      );
                    }}
                  />
                </Box>
              </Box>

              <Box
                sx={{
                  display: "flex",
                  justifyContent: "space-between",
                  alignItems: "center",
                  gap: 1,
                  flexWrap: "wrap",
                }}
              >
                <Typography sx={{ color: COLORS.muted, fontSize: 11 }}>
                  {side === "w" ? "Playing as White" : "Playing as Black"}
                </Typography>
                <Typography sx={{ color: COLORS.gold, fontSize: 11 }}>
                  {moveHistory.length} moves played
                </Typography>
              </Box>

              <Typography
                sx={{
                  color: COLORS.muted,
                  fontSize: 11,
                  lineHeight: 1.7,
                }}
              >
                Select a piece to see its legal moves, or drag it to a square.
                Gold highlights show the previous move; red highlights show
                check.
              </Typography>
            </Stack>
          </Paper>

          {/* Game controls panel */}
          <Paper
            elevation={0}
            sx={{
              ...panelSx,
              minWidth: 0,
              p: { xs: 2, sm: 2.5, md: 3 },
            }}
          >
            <Stack spacing={2.3}>
              <Box>
                <Typography
                  sx={{
                    color: COLORS.gold,
                    fontSize: 10,
                    fontWeight: 800,
                    letterSpacing: "0.2em",
                    mb: 0.7,
                  }}
                >
                  GAME MANAGEMENT
                </Typography>

                <Typography variant="h5" sx={sectionTitleSx}>
                  Game Controls
                </Typography>

                <Typography
                  sx={{ color: COLORS.muted, fontSize: 12, mt: 0.5 }}
                >
                  Configure your match and track the game.
                </Typography>
              </Box>

              {/* Status */}
              <Box
                sx={{
                  p: 1.7,
                  borderRadius: 2.5,
                  border: `1px solid ${
                    statusIsDanger
                      ? "rgba(248,113,113,0.35)"
                      : COLORS.border
                  }`,
                  background: statusIsDanger
                    ? "rgba(248,113,113,0.08)"
                    : "rgba(54,214,197,0.06)",
                }}
              >
                <Typography
                  sx={{
                    color: COLORS.muted,
                    fontSize: 10,
                    fontWeight: 800,
                    letterSpacing: "0.12em",
                    mb: 0.5,
                  }}
                >
                  GAME STATUS
                </Typography>

                <Typography
                  aria-live="polite"
                  sx={{
                    color: statusIsDanger ? COLORS.danger : COLORS.teal,
                    fontWeight: 800,
                    fontSize: 14,
                  }}
                >
                  {status}
                </Typography>
              </Box>

              {engineError && (
                <Typography
                  role="alert"
                  sx={{
                    color: COLORS.danger,
                    fontSize: 12,
                    lineHeight: 1.6,
                  }}
                >
                  {engineError}
                </Typography>
              )}

              <Divider sx={{ borderColor: COLORS.border }} />

              {/* Chess clock settings */}
              <Box>
                <Typography sx={sectionTitleSx} variant="subtitle1">
                  Chess Clock
                </Typography>

                <Typography
                  sx={{ color: COLORS.muted, fontSize: 11, mt: 0.4, mb: 1.5 }}
                >
                  Set the starting time and increment.
                </Typography>

                <Stack
                  direction={{ xs: "column", sm: "row" }}
                  spacing={1.2}
                >
                  <TextField
                    label="Minutes per player"
                    type="number"
                    size="small"
                    value={baseMinutes}
                    disabled={settingsLocked}
                    inputProps={{ min: 1, max: 180 }}
                    onChange={(event) => {
                      const value = Number(event.target.value);

                      if (
                        Number.isInteger(value) &&
                        value >= 1 &&
                        value <= 180
                      ) {
                        setBaseMinutes(value);

                        const fresh = {
                          w: value * 60,
                          b: value * 60,
                        };

                        clocksRef.current = fresh;
                        setClocksState(fresh);
                      }
                    }}
                    fullWidth
                    sx={textFieldSx}
                  />

                  <TextField
                    label="Increment (seconds)"
                    type="number"
                    size="small"
                    value={incrementSeconds}
                    disabled={settingsLocked}
                    inputProps={{ min: 0, max: 60 }}
                    onChange={(event) => {
                      const value = Number(event.target.value);

                      if (
                        Number.isInteger(value) &&
                        value >= 0 &&
                        value <= 60
                      ) {
                        setIncrementSeconds(value);
                      }
                    }}
                    fullWidth
                    sx={textFieldSx}
                  />
                </Stack>

                <Typography
                  sx={{
                    color: COLORS.muted,
                    fontSize: 10,
                    lineHeight: 1.6,
                    mt: 1,
                  }}
                >
                  Increment is added after each completed move. Start a new
                  game to change settings once play begins.
                </Typography>
              </Box>

              {/* Player clocks */}
              <Box
                sx={{
                  display: "grid",
                  gridTemplateColumns: "1fr 1fr",
                  gap: 1.2,
                }}
              >
                {(["w", "b"] as Color[]).map((color) => {
                  const isActive =
                    !finished &&
                    clockStarted &&
                    currentGame.turn() === color;

                  const label =
                    color === side ? "You" : "Stockfish";

                  return (
                    <Box
                      key={color}
                      sx={{
                        p: { xs: 1.3, sm: 1.6 },
                        textAlign: "center",
                        borderRadius: 2.5,
                        border: `1px solid ${
                          isActive ? COLORS.teal : COLORS.border
                        }`,
                        background: isActive
                          ? "rgba(54,214,197,0.09)"
                          : "rgba(7,17,31,0.35)",
                        boxShadow: isActive
                          ? "0 0 20px rgba(54,214,197,0.07)"
                          : "none",
                        transition: "all 180ms ease",
                      }}
                    >
                      <Typography
                        sx={{
                          color: COLORS.muted,
                          fontSize: 10,
                          fontWeight: 700,
                        }}
                      >
                        {label} · {color === "w" ? "White" : "Black"}
                      </Typography>

                      <Typography
                        sx={{
                          color:
                            clocks[color] <= 10
                              ? COLORS.danger
                              : COLORS.text,
                          fontSize: { xs: "1.6rem", sm: "1.9rem" },
                          fontWeight: 800,
                          fontVariantNumeric: "tabular-nums",
                          letterSpacing: "-0.04em",
                          mt: 0.3,
                        }}
                      >
                        {formatTime(clocks[color])}
                      </Typography>

                      {isActive && (
                        <Typography
                          sx={{
                            color: COLORS.teal,
                            fontSize: 9,
                            fontWeight: 800,
                            letterSpacing: "0.13em",
                            mt: 0.2,
                          }}
                        >
                          RUNNING
                        </Typography>
                      )}
                    </Box>
                  );
                })}
              </Box>

              <Divider sx={{ borderColor: COLORS.border }} />

              {/* Difficulty */}
              <Box>
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    gap: 1,
                  }}
                >
                  <Typography sx={sectionTitleSx} variant="subtitle2">
                    Stockfish Difficulty
                  </Typography>

                  <Typography
                    sx={{
                      color: COLORS.gold,
                      fontWeight: 800,
                      fontSize: 12,
                    }}
                  >
                    Level {level}/8
                  </Typography>
                </Box>

                <Slider
                  min={1}
                  max={8}
                  step={1}
                  marks
                  value={level}
                  disabled={thinking}
                  onChange={(_, value) => setLevel(value as number)}
                  aria-label="Stockfish difficulty"
                  sx={{
                    color: COLORS.teal,
                    mt: 1,
                    "& .MuiSlider-thumb": {
                      bgcolor: COLORS.teal,
                      boxShadow: "0 0 0 5px rgba(54,214,197,0.12)",
                    },
                    "& .MuiSlider-track": {
                      border: "none",
                    },
                    "& .MuiSlider-rail": {
                      bgcolor: "rgba(154,172,194,0.2)",
                    },
                    "& .MuiSlider-mark": {
                      bgcolor: COLORS.muted,
                    },
                    "& .MuiSlider-markLabel": {
                      color: COLORS.muted,
                      fontSize: 9,
                    },
                  }}
                />
              </Box>

              {/* Game buttons */}
              <Stack spacing={1}>
                <Button
                  fullWidth
                  variant="contained"
                  disabled={thinking}
                  onClick={() => start("w")}
                  sx={tealButtonSx}
                >
                  New Game as White
                </Button>

                <Stack direction="row" spacing={1}>
                  <Button
                    fullWidth
                    variant="outlined"
                    disabled={thinking}
                    onClick={() => start("b")}
                    sx={outlinedButtonSx}
                  >
                    Play as Black
                  </Button>

                  <Button
                    fullWidth
                    variant="outlined"
                    disabled={
                      thinking ||
                      moveHistory.length === 0 ||
                      finished
                    }
                    onClick={undo}
                    sx={outlinedButtonSx}
                  >
                    Undo
                  </Button>
                </Stack>
              </Stack>

              <Divider sx={{ borderColor: COLORS.border }} />

              {/* Captured pieces */}
              <Box>
                <Typography sx={sectionTitleSx} variant="subtitle2">
                  Captured Pieces
                </Typography>

                <Box
                  sx={{
                    display: "grid",
                    gridTemplateColumns: "1fr 1fr",
                    gap: 1,
                    mt: 1.2,
                  }}
                >
                  <Box
                    sx={{
                      p: 1.2,
                      borderRadius: 2,
                      bgcolor: "rgba(7,17,31,0.35)",
                      border: `1px solid ${COLORS.border}`,
                    }}
                  >
                    <Typography
                      sx={{ color: COLORS.muted, fontSize: 10, mb: 0.5 }}
                    >
                      Captured by White
                    </Typography>

                    <Typography
                      sx={{
                        color: COLORS.text,
                        fontSize: 23,
                        minHeight: 30,
                        letterSpacing: 1,
                        wordBreak: "break-word",
                      }}
                    >
                      {capturedByWhite.length
                        ? capturedByWhite
                            .map(
                              (move) =>
                                PIECE_SYMBOLS[move.captured!] ?? ""
                            )
                            .join(" ")
                        : "—"}
                    </Typography>
                  </Box>

                  <Box
                    sx={{
                      p: 1.2,
                      borderRadius: 2,
                      bgcolor: "rgba(7,17,31,0.35)",
                      border: `1px solid ${COLORS.border}`,
                    }}
                  >
                    <Typography
                      sx={{ color: COLORS.muted, fontSize: 10, mb: 0.5 }}
                    >
                      Captured by Black
                    </Typography>

                    <Typography
                      sx={{
                        color: COLORS.text,
                        fontSize: 23,
                        minHeight: 30,
                        letterSpacing: 1,
                        wordBreak: "break-word",
                      }}
                    >
                      {capturedByBlack.length
                        ? capturedByBlack
                            .map(
                              (move) =>
                                PIECE_SYMBOLS[
                                  move.captured!.toUpperCase()
                                ] ?? ""
                            )
                            .join(" ")
                        : "—"}
                    </Typography>
                  </Box>
                </Box>
              </Box>

              <Divider sx={{ borderColor: COLORS.border }} />

              {/* Move history */}
              <Box>
                <Box
                  sx={{
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    mb: 1,
                  }}
                >
                  <Typography sx={sectionTitleSx} variant="subtitle2">
                    Move History
                  </Typography>

                  <Typography sx={{ color: COLORS.gold, fontSize: 10 }}>
                    {moveHistory.length} moves
                  </Typography>
                </Box>

                <Box
                  sx={{
                    maxHeight: 240,
                    overflowY: "auto",
                    bgcolor: "rgba(7,17,31,0.45)",
                    p: 1,
                    borderRadius: 2,
                    border: `1px solid ${COLORS.border}`,
                    "&::-webkit-scrollbar": {
                      width: 5,
                    },
                    "&::-webkit-scrollbar-thumb": {
                      bgcolor: "rgba(54,214,197,0.35)",
                      borderRadius: 10,
                    },
                  }}
                >
                  {moveHistory.length === 0 ? (
                    <Typography
                      sx={{
                        color: COLORS.muted,
                        fontSize: 11,
                        textAlign: "center",
                        py: 2,
                      }}
                    >
                      Your moves will appear here.
                    </Typography>
                  ) : (
                    moveHistory.map((move, index) =>
                      index % 2 === 0 ? (
                        <Box
                          key={`${move.from}-${move.to}-${index}`}
                          sx={{
                            display: "grid",
                            gridTemplateColumns: "30px 1fr 1fr",
                            gap: 1,
                            alignItems: "center",
                            py: 0.8,
                            px: 1,
                            borderRadius: 1,
                            bgcolor:
                              Math.floor(index / 2) % 2 === 0
                                ? "rgba(54,214,197,0.055)"
                                : "transparent",
                          }}
                        >
                          <Typography
                            sx={{ color: COLORS.muted, fontSize: 11 }}
                          >
                            {Math.floor(index / 2) + 1}.
                          </Typography>

                          <Typography
                            sx={{
                              color: COLORS.text,
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            {move.san}
                          </Typography>

                          <Typography
                            sx={{
                              color: COLORS.teal,
                              fontSize: 12,
                              fontWeight: 700,
                            }}
                          >
                            {moveHistory[index + 1]?.san ?? ""}
                          </Typography>
                        </Box>
                      ) : null
                    )
                  )}
                </Box>
              </Box>

              {finished && (
                <Button
                  variant="contained"
                  onClick={() => start(side)}
                  sx={tealButtonSx}
                >
                  Play Again
                </Button>
              )}

              <Typography
                sx={{
                  color: COLORS.muted,
                  fontSize: 10,
                  lineHeight: 1.7,
                }}
              >
                Gold squares show the last move. Red marks a king in check.
                Select a piece to show legal moves: dots are empty destinations
                and rings mark captures.
              </Typography>
            </Stack>
          </Paper>
        </Box>
      </Box>
    </Box>
  );
}
