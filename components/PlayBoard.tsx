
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

  // Clock configuration.
  const [baseMinutes, setBaseMinutes] = useState(10);
  const [incrementSeconds, setIncrementSeconds] = useState(0);
  const [clocks, setClocksState] = useState<Clocks>(initialClocks);
  const clocksRef = useRef<Clocks>(initialClocks);
  const [clockStarted, setClockStarted] = useState(false);
  const [timeExpired, setTimeExpired] = useState<Color | null>(null);
  const timeExpiredRef = useRef<Color | null>(null);

  // Clock snapshots for undo.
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

  // Clean up Stockfish.
  useEffect(() => {
    return () => {
      generation.current++;
      engine.current?.terminate();
      engine.current = undefined;
    };
  }, []);

  // Chess clock.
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

  // Stockfish response.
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
        ...(uci[4]
          ? { promotion: uci[4] as PromotionPiece }
          : {}),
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

  // Player move.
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

      currentGame.move({
        from,
        to,
        promotion,
      });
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

  // Start a new game.
  const start = (newSide: Color) => {
    generation.current++;

    game.current = new Chess();

    setSide(newSide);
    setSelectedSquare(null);
    setFen(game.current.fen());
    setThinking(false);
    setEngineError("");

    resetClocks();

    // When playing Black, Stockfish moves first.
    if (newSide === "b") {
      setClockStarted(true);
      void reply();
    }
  };

  // Undo.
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

    // Undo the previous player move as well.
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

  // Captured pieces.
  const capturedByWhite = moveHistory.filter(
    (move) => move.color === "w" && move.captured
  );

  const capturedByBlack = moveHistory.filter(
    (move) => move.color === "b" && move.captured
  );

  const lastMove = moveHistory[moveHistory.length - 1];

  // King in check.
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

  // Legal moves.
  const legalMoves = selectedSquare
    ? currentGame.moves({
        square: selectedSquare,
        verbose: true,
      })
    : [];

  const customSquareStyles: Record<string, CSSProperties> = {};

  // Last move highlight.
  if (lastMove) {
    customSquareStyles[lastMove.from] = {
      backgroundColor: "rgba(250, 204, 21, 0.40)",
    };

    customSquareStyles[lastMove.to] = {
      ...customSquareStyles[lastMove.to],
      backgroundColor: "rgba(250, 204, 21, 0.55)",
    };
  }

  // Check highlight.
  if (checkedKingSquare) {
    customSquareStyles[checkedKingSquare] = {
      ...customSquareStyles[checkedKingSquare],
      backgroundColor: "rgba(239, 68, 68, 0.65)",
    };
  }

  // Selected piece highlight.
  if (selectedSquare) {
    customSquareStyles[selectedSquare] = {
      ...customSquareStyles[selectedSquare],
      backgroundColor: "rgba(59, 130, 246, 0.48)",
      boxShadow: "inset 0 0 0 3px rgba(37, 99, 235, 0.9)",
    };
  }

  // Legal destination indicators.
  for (const move of legalMoves) {
    const targetPiece = currentGame.get(move.to);

    customSquareStyles[move.to] = {
      ...customSquareStyles[move.to],
      backgroundImage: targetPiece
        ? "radial-gradient(transparent 56%, rgba(30, 41, 59, 0.68) 58%, rgba(30, 41, 59, 0.68) 66%, transparent 68%)"
        : "radial-gradient(rgba(30, 41, 59, 0.30) 18%, transparent 20%)",
    };
  }

  // Select a square OR play a move by clicking its destination.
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

    // FIX: Check for a legal move first.
    // This handles both empty destinations and captures.
    if (selectedSquare) {
      const possibleMoves = current.moves({
        square: selectedSquare,
        verbose: true,
      });

      const matchingMove = possibleMoves.find(
        (move) => move.to === square
      );

      if (matchingMove) {
        drop(
          selectedSquare,
          square,
          (matchingMove.promotion as PromotionPiece | undefined) ?? "q"
        );
        return;
      }
    }

    // If it wasn't a legal destination, select another
    // piece belonging to the player.
    const piece = current.get(square);

    if (piece && piece.color === side) {
      setSelectedSquare(square);
    } else {
      setSelectedSquare(null);
    }
  };

  const finished =
    currentGame.isGameOver() || timeExpired !== null;

  // Game status.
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

  return (
    <Box
      sx={{
        p: { xs: 1, sm: 2, md: 3 },
        maxWidth: 1240,
        mx: "auto",
        display: "grid",
        alignItems: "start",
        gap: { xs: 2, md: 3 },
        gridTemplateColumns: {
          xs: "minmax(0, 1fr)",
          md: "minmax(0, 1.15fr) minmax(300px, 0.85fr)",
        },
      }}
    >
      {/* Chessboard */}
      <Paper
        elevation={3}
        sx={{
          width: "100%",
          maxWidth: 680,
          mx: "auto",
          p: { xs: 1, sm: 1.5 },
          borderRadius: 1,
          border: "1px solid rgba(151, 183, 210, 0.16)",
          backgroundColor: "#12243a",
          boxShadow: "0 12px 35px rgba(32, 35, 31, 0.08)",
          overflow: "hidden",
        }}
      >
        <Stack spacing={1.25}>
          <Box sx={{ px: 0.5, pt: 0.25 }}>
            <Typography variant="h6" fontWeight={800}>
              Play vs Stockfish
            </Typography>

            <Typography variant="body2" color="text.secondary">
              Select a piece to see legal moves, or drag it to a square.
            </Typography>
          </Box>

          <Box
            sx={{
              width: "100%",
              mx: "auto",
              overflow: "hidden",
              borderRadius: 1,
            }}
          >
            <Chessboard
              position={fen}
              boardOrientation={side === "w" ? "white" : "black"}
              customSquareStyles={customSquareStyles}
              customLightSquareStyle={{
                backgroundColor: "#d8e7e8",
              }}
              customDarkSquareStyle={{
                backgroundColor: "#397d82",
              }}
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
                  promotion as PromotionPiece
                );
              }}
            />
          </Box>
        </Stack>
      </Paper>

      {/* Game controls */}
      <Paper
        elevation={2}
        sx={{
          p: { xs: 2, sm: 2.5 },
          minWidth: 0,
          borderRadius: 2,
          border: "1px solid rgba(151, 183, 210, 0.16)",
          backgroundColor: "#12243a",
        }}
      >
        <Stack spacing={2}>
          <Box>
            <Typography variant="h5" fontWeight={800}>
              BrilliMoves
            </Typography>

            <Typography variant="body2" color="text.secondary">
              Your personal chess training board
            </Typography>
          </Box>

          {/* Game status */}
          <Paper
            variant="outlined"
            sx={{
              p: 1.5,
              borderRadius: 2,
              borderColor:
                timeExpired ||
                currentGame.isCheckmate() ||
                currentGame.isCheck()
                  ? "error.light"
                  : "primary.light",
              bgcolor:
                timeExpired ||
                currentGame.isCheckmate() ||
                currentGame.isCheck()
                  ? "rgba(211, 47, 47, 0.07)"
                  : "action.hover",
            }}
          >
            <Typography
              aria-live="polite"
              fontWeight={700}
              color={
                timeExpired ||
                currentGame.isCheckmate() ||
                currentGame.isCheck()
                  ? "error.main"
                  : "text.primary"
              }
            >
              {status}
            </Typography>
          </Paper>

          {engineError && (
            <Typography color="error" role="alert">
              {engineError}
            </Typography>
          )}

          <Divider />

          {/* Chess clock settings */}
          <Typography variant="subtitle1" fontWeight={800}>
            Chess Clock
          </Typography>

          <Stack direction="row" spacing={2}>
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
            />
          </Stack>

          <Typography variant="caption" color="text.secondary">
            Increment is added to a player's clock after each completed
            move. Start a new game to change settings once play begins.
          </Typography>

          {/* Player clocks */}
          <Box
            sx={{
              display: "grid",
              gridTemplateColumns: "1fr 1fr",
              gap: 1,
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
                <Paper
                  key={color}
                  variant="outlined"
                  sx={{
                    p: { xs: 1.25, sm: 1.5 },
                    textAlign: "center",
                    borderRadius: 2,
                    borderColor: isActive
                      ? "primary.main"
                      : "divider",
                    borderWidth: isActive ? 2 : 1,
                    bgcolor: isActive
                      ? "action.selected"
                      : "background.paper",
                    transition:
                      "border-color 150ms ease, background-color 150ms ease",
                  }}
                >
                  <Typography variant="body2">
                    {label} ({color === "w" ? "White" : "Black"})
                  </Typography>

                  <Typography
                    variant="h4"
                    fontWeight="bold"
                    sx={{
                      fontVariantNumeric: "tabular-nums",
                      fontSize: {
                        xs: "1.8rem",
                        sm: "2.125rem",
                      },
                      color:
                        clocks[color] <= 10
                          ? "error.main"
                          : "text.primary",
                    }}
                  >
                    {formatTime(clocks[color])}
                  </Typography>

                  {isActive && (
                    <Typography
                      variant="caption"
                      color="primary.main"
                    >
                      Running
                    </Typography>
                  )}
                </Paper>
              );
            })}
          </Box>

          <Divider />

          {/* Stockfish difficulty */}
          <Box>
            <Typography variant="body2">
              Stockfish difficulty: Level {level} of 8
            </Typography>

            <Slider
              min={1}
              max={8}
              step={1}
              marks
              value={level}
              disabled={thinking}
              onChange={(_, value) => setLevel(value as number)}
              aria-label="Stockfish difficulty"
            />
          </Box>

          {/* Game buttons */}
          <Stack
            direction="row"
            spacing={1}
            flexWrap="wrap"
            useFlexGap
          >
            <Button
              variant="contained"
              disabled={thinking}
              onClick={() => start("w")}
            >
              New game as White
            </Button>

            <Button
              variant="outlined"
              disabled={thinking}
              onClick={() => start("b")}
            >
              Play as Black
            </Button>

            <Button
              variant="outlined"
              disabled={
                thinking ||
                moveHistory.length === 0 ||
                finished
              }
              onClick={undo}
            >
              Undo
            </Button>
          </Stack>

          <Divider />

          {/* Captured pieces */}
          <Box>
            <Typography variant="subtitle2">
              Captured by White
            </Typography>

            <Typography sx={{ fontSize: 28, minHeight: 36 }}>
              {capturedByWhite.length
                ? capturedByWhite
                    .map(
                      (move) =>
                        PIECE_SYMBOLS[move.captured!] ?? ""
                    )
                    .join(" ")
                : "—"}
            </Typography>

            <Typography variant="subtitle2">
              Captured by Black
            </Typography>

            <Typography sx={{ fontSize: 28, minHeight: 36 }}>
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

          <Divider />

          {/* Move history */}
          <Typography variant="subtitle1" fontWeight={800}>
            Move History
          </Typography>

          <Box
            sx={{
              maxHeight: 260,
              overflowY: "auto",
              bgcolor: "background.default",
              p: 1,
              borderRadius: 2,
              border: "1px solid",
              borderColor: "divider",
            }}
          >
            {moveHistory.length === 0 ? (
              <Typography variant="body2" color="text.secondary">
                No moves yet.
              </Typography>
            ) : (
              moveHistory.map((move, index) =>
                index % 2 === 0 ? (
                  <Stack
                    key={`${move.from}-${move.to}-${index}`}
                    direction="row"
                    spacing={2}
                    sx={{
                      py: 0.75,
                      px: 0.75,
                      borderRadius: 1,
                      bgcolor:
                        Math.floor(index / 2) % 2 === 0
                          ? "action.hover"
                          : "transparent",
                    }}
                  >
                    <Typography
                      sx={{ width: 32 }}
                      color="text.secondary"
                    >
                      {Math.floor(index / 2) + 1}.
                    </Typography>

                    <Typography sx={{ minWidth: 50 }}>
                      {move.san}
                    </Typography>

                    <Typography sx={{ minWidth: 50 }}>
                      {moveHistory[index + 1]?.san ?? ""}
                    </Typography>
                  </Stack>
                ) : null
              )
            )}
          </Box>

          {/* Play again */}
          {finished && (
            <Button
              variant="contained"
              onClick={() => start(side)}
            >
              Play Again
            </Button>
          )}

          {/* Instructions */}
          <Typography variant="caption" color="text.secondary">
            Yellow squares show the last move. Red marks a king in
            check. Select a piece to show legal moves: dots are empty
            destinations and rings mark captures. You can still drag
            pieces to move them.
          </Typography>
        </Stack>
      </Paper>
    </Box>
  );
}
