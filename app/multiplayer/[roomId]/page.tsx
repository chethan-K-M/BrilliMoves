"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { Chess, type Square } from "chess.js";
import { Chessboard } from "react-chessboard";
import { createClient } from "../../../lib/supabase/client";

type GameRoom = {
  id: string;
  room_code: string;
  host_player_id: string;
  guest_player_id: string | null;
  game_mode: "bullet" | "blitz" | "rapid";
  initial_time_seconds: number;
  increment_seconds: number;
  status: "waiting" | "active" | "finished" | "cancelled";
};

type GameState = {
  id: string;
  room_id: string;
  fen: string;
  pgn: string | null;
  moves: unknown;
  white_time_ms: number;
  black_time_ms: number;
  active_color: "w" | "b";
  last_move_at: string | null;
  result: string | null;
  draw_offer_by?: string | null;
};

function formatClock(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
}

function initials(name: string) {
  return name.split(" ").map((part) => part[0]).join("").slice(0, 2).toUpperCase();
}

function capturedPieces(fen: string) {
  const pieces = fen.split(" ")[0].replace(/\//g, "").replace(/[0-8]/g, "");
  const starting = { p: 8, n: 2, b: 2, r: 2, q: 1 };
  const current: Record<string, number> = { p: 0, n: 0, b: 0, r: 0, q: 0 };
  for (const piece of pieces) {
    const key = piece.toLowerCase();
    if (key in current) current[key] += 1;
  }
  const white: string[] = [];
  const black: string[] = [];
  const symbols: Record<string, string> = { q: "♛", r: "♜", b: "♝", n: "♞", p: "♟" };
  const counts: Record<string, { w: number; b: number }> = {
    p: { w: 0, b: 0 }, n: { w: 0, b: 0 }, b: { w: 0, b: 0 }, r: { w: 0, b: 0 }, q: { w: 0, b: 0 },
  };
  for (const piece of pieces) {
    const key = piece.toLowerCase();
    if (key in counts) counts[key][piece === piece.toUpperCase() ? "w" : "b"] += 1;
  }
  for (const key of Object.keys(starting) as Array<keyof typeof starting>) {
    const missingWhite = Math.max(0, starting[key] - counts[key].w);
    const missingBlack = Math.max(0, starting[key] - counts[key].b);
    for (let i = 0; i < missingWhite; i++) white.push(symbols[key]);
    for (let i = 0; i < missingBlack; i++) black.push(symbols[key]);
  }
  return { white, black };
}

export default function MultiplayerGamePage() {
  const params = useParams<{ roomId: string }>();
  const roomId = params.roomId;
  const supabase = useMemo(() => createClient(), []);
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [game, setGame] = useState<GameState | null>(null);
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");
  const [moveError, setMoveError] = useState("");
  const [submittingMove, setSubmittingMove] = useState(false);
  const moveInFlightRef = useRef(false);
  const [optimisticFen, setOptimisticFen] = useState<string | null>(null);
  const [selectedSquare, setSelectedSquare] = useState<string | null>(null);
  const [legalTargets, setLegalTargets] = useState<string[]>([]);
  const [captureTargets, setCaptureTargets] = useState<string[]>([]);
  const [timeoutSubmitting, setTimeoutSubmitting] = useState(false);
  const [startingGame, setStartingGame] = useState(false);
  const [startError, setStartError] = useState("");
  const [showResignConfirm, setShowResignConfirm] = useState(false);
  const [resigning, setResigning] = useState(false);
  const [resignError, setResignError] = useState("");
  const [drawSubmitting, setDrawSubmitting] = useState(false);
  const [drawError, setDrawError] = useState("");
  const [now, setNow] = useState(Date.now());
  const [matchRatings, setMatchRatings] = useState<Record<string, number>>({});

  useEffect(() => {
    // The clock is displayed to whole seconds; avoid re-rendering the entire chessboard four times per second.
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);

  useEffect(() => {
    let mounted = true;
    async function loadGame() {
      setLoading(true);
      setError("");
      const [{ data: authData, error: authError }, { data: roomData, error: roomError }] =
        await Promise.all([
          supabase.auth.getUser(),
          supabase.from("game_rooms").select("*").eq("id", roomId).single(),
        ]);
      if (!mounted) return;
      if (authError || !authData.user) {
        setError("Please sign in to view this game.");
        setLoading(false);
        return;
      }
      if (roomError || !roomData) {
        setError(roomError?.message || "This room could not be found, or you do not have access.");
        setLoading(false);
        return;
      }
      const currentRoom = roomData as GameRoom;
      if (authData.user.id !== currentRoom.host_player_id && authData.user.id !== currentRoom.guest_player_id) {
        setError("You are not a participant in this room.");
        setLoading(false);
        return;
      }
      const { data: gameData, error: gameError } = await supabase
        .from("games").select("*").eq("room_id", roomId).single();
      if (!mounted) return;
      if (gameError || !gameData) {
        setError(gameError?.message || "The game record could not be loaded.");
        setLoading(false);
        return;
      }
      setUserId(authData.user.id);
      setRoom(currentRoom);
      setGame(gameData as GameState);
      setLoading(false);
    }
    void loadGame();
    return () => { mounted = false; };
  }, [roomId, supabase]);

  useEffect(() => {
    if (!roomId) return;
    const roomChannel = supabase.channel(`room-state-${roomId}`)
      .on("postgres_changes", {
        event: "UPDATE", schema: "public", table: "game_rooms", filter: `id=eq.${roomId}`,
      }, (payload) => {
        if (payload.new && Object.keys(payload.new).length > 0) {
          setRoom((current) => current ? ({ ...current, ...payload.new } as GameRoom) : (payload.new as GameRoom));
        }
      }).subscribe();
    return () => { void supabase.removeChannel(roomChannel); };
  }, [roomId, supabase]);

  useEffect(() => {
    if (!roomId || !game?.id) return;
    const channel = supabase.channel(`game-state-${roomId}`)
      .on("postgres_changes", {
        event: "*", schema: "public", table: "games", filter: `room_id=eq.${roomId}`,
      }, (payload) => {
        if (payload.new && Object.keys(payload.new).length > 0) {
          const incomingGame = payload.new as GameState;
          console.info("[BrilliMoves Realtime] Game update received", {
            roomId,
            eventType: payload.eventType,
            activeColor: incomingGame.active_color,
            fen: incomingGame.fen,
            lastMoveAt: incomingGame.last_move_at,
            receivedAt: new Date().toISOString(),
          });
          setGame(payload.new as GameState);
        }
      }).subscribe((status, err) => {
        console.info("[BrilliMoves Realtime] Game channel status:", status, err ?? "");
      });
    return () => { void supabase.removeChannel(channel); };
  }, [roomId, game?.id, supabase]);

  // Realtime delivery can be missed by a client; poll only for the terminal result as a fallback.
  useEffect(() => {
    if (!roomId || !game?.id || game.result) return;
    let active = true;
    const pollResult = async () => {
      const { data, error: pollError } = await supabase
        .from("games").select("*").eq("room_id", roomId).maybeSingle();
      if (!active || pollError || !data?.result) return;
      setGame(data as GameState);
      const { data: latestRoom } = await supabase
        .from("game_rooms").select("*").eq("id", roomId).maybeSingle();
      if (active && latestRoom) setRoom(latestRoom as GameRoom);
    };
    const timer = window.setInterval(() => { void pollResult(); }, 1500);
    void pollResult();
    return () => { active = false; window.clearInterval(timer); };
  }, [roomId, game?.id, game?.result, supabase]);

  useEffect(() => {
    if (!room?.guest_player_id || !room.game_mode) {
      setMatchRatings({});
      return;
    }
    let active = true;
    async function loadMatchRatings() {
      const { data } = await supabase
        .from("player_ratings")
        .select("user_id, rating")
        .eq("game_mode", room!.game_mode)
        .in("user_id", [room!.host_player_id, room!.guest_player_id!]);
      if (!active) return;
      const next: Record<string, number> = {};
      for (const row of data ?? []) next[row.user_id] = Number(row.rating);
      setMatchRatings(next);
    }
    void loadMatchRatings();
    return () => { active = false; };
  }, [room?.id, room?.game_mode, room?.host_player_id, room?.guest_player_id, game?.result, supabase]);

  const playerColor = room && userId
    ? room.host_player_id === userId ? "white" : "black"
    : "white";
  const moveHistory = useMemo(() => {
    if (!game?.pgn) return [];
    try {
      const chess = new Chess();
      chess.loadPgn(game.pgn);
      return chess.history();
    } catch {
      return [];
    }
  }, [game?.pgn]);
  const captures = useMemo(() => game ? capturedPieces(game.fen) : { white: [], black: [] }, [game?.fen]);
  const isMyTurn = game?.active_color === (playerColor === "white" ? "w" : "b");
  const canMove = room?.status === "active" && !game?.result && isMyTurn && !submittingMove;
  const clockWhite = game ? game.white_time_ms - (game.active_color === "w" && game.last_move_at && !game.result ? Math.max(0, now - new Date(game.last_move_at).getTime()) : 0) : 0;
  const clockBlack = game ? game.black_time_ms - (game.active_color === "b" && game.last_move_at && !game.result ? Math.max(0, now - new Date(game.last_move_at).getTime()) : 0) : 0;
  const activeClock = game?.active_color === "w" ? clockWhite : clockBlack;

  useEffect(() => {
    if (!game || room?.status !== "active" || game.result || timeoutSubmitting || activeClock > 0) return;
    setTimeoutSubmitting(true);
    let retryScheduled = false;
    void fetch("/api/multiplayer/timeout", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomId: room.id }),
    })
      .then(async (response) => {
        const payload = await response.json();
        if (payload.game) setGame(payload.game as GameState);
        if (payload.room) setRoom(payload.room as GameRoom);
        if (response.status === 409 && typeof payload.remainingMs === "number") {
          retryScheduled = true;
          window.setTimeout(() => setTimeoutSubmitting(false), Math.max(100, Math.min(1000, payload.remainingMs + 50)));
          return;
        }
        if (!response.ok && !payload.game) {
          setMoveError(payload.error || "Could not confirm the timeout result.");
        }
      })
      .catch(() => setMoveError("Could not confirm the timeout result. Please refresh the game."))
      .finally(() => {
        if (!retryScheduled) setTimeoutSubmitting(false);
      });
  }, [activeClock, game, room, timeoutSubmitting]);

  useEffect(() => {
    setSelectedSquare(null);
    setLegalTargets([]);
    setCaptureTargets([]);
    setOptimisticFen(null);
  }, [game?.fen]);

  async function startGame() {
    if (!room || startingGame || room.status !== "waiting") return;
    setStartingGame(true);
    setStartError("");
    try {
      const response = await fetch("/api/multiplayer/start", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: room.id }),
      });
      const payload = await response.json();
      if (!response.ok) throw new Error(payload.error || "The game could not be started.");
      if (payload.room) setRoom(payload.room as GameRoom);
      if (payload.game) setGame(payload.game as GameState);
    } catch (startError: unknown) {
      setStartError(startError instanceof Error ? startError.message : "The game could not be started.");
    } finally {
      setStartingGame(false);
    }
  }

  async function handleDraw(action: "offer" | "accept" | "decline") {
    if (!room || !game || game.result || drawSubmitting || room.status !== "active") return;
    setDrawSubmitting(true);
    setDrawError("");
    try {
      const response = await fetch("/api/multiplayer/draw", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: room.id, action }),
      });
      const payload = await response.json();
      if (payload.game) setGame(payload.game as GameState);
      if (payload.room) setRoom(payload.room as GameRoom);
      if (!response.ok) throw new Error(payload.error || "Could not process the draw offer.");
    } catch (drawError: unknown) {
      setDrawError(drawError instanceof Error ? drawError.message : "Could not process the draw offer.");
    } finally {
      setDrawSubmitting(false);
    }
  }

  async function resignGame() {
    if (!room || resigning || game?.result || room.status !== "active") return;
    setResigning(true);
    setResignError("");
    try {
      const response = await fetch("/api/multiplayer/resign", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ roomId: room.id }),
      });
      const payload = await response.json();
      if (payload.game) setGame(payload.game as GameState);
      if (payload.room) setRoom(payload.room as GameRoom);
      if (!response.ok) throw new Error(payload.error || "Could not resign from this game.");
      setShowResignConfirm(false);
    } catch (resignError: unknown) {
      setResignError(resignError instanceof Error ? resignError.message : "Could not resign from this game.");
    } finally {
      setResigning(false);
    }
  }

  function submitMove(from: string, to: string): boolean {
    if (!canMove || !room || !game || moveInFlightRef.current) return false;

    // Validate locally and move the displayed piece immediately while the server confirms the move.
    const localChess = new Chess(game.fen);
    try {
      const localMove = localChess.move({ from, to, promotion: "q" });
      if (!localMove) return false;
    } catch {
      return false;
    }

    moveInFlightRef.current = true;
    setOptimisticFen(localChess.fen());
    setSelectedSquare(null);
    setLegalTargets([]);
    setSubmittingMove(true);
    setMoveError("");
    void fetch("/api/multiplayer/move", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ roomId: room.id, from, to, promotion: "q" }),
    })
      .then(async (response) => {
        const payload = await response.json();
        if (!response.ok) {
          if (payload.game) setGame(payload.game as GameState);
          throw new Error(payload.error || "Your move could not be saved.");
        }
        if (payload.game) setGame(payload.game as GameState);
        setOptimisticFen(null);
      })
      .catch((submitError: unknown) => {
        setOptimisticFen(null);
        setMoveError(submitError instanceof Error ? submitError.message : "Your move could not be saved.");
      })
      .finally(() => {
        moveInFlightRef.current = false;
        setSubmittingMove(false);
      });
    return true;
  }

  function handleSquareClick(square: string) {
    if (!canMove || !game) return;
    const chess = new Chess(game.fen);
    if (selectedSquare && legalTargets.includes(square)) {
      submitMove(selectedSquare, square);
      setSelectedSquare(null);
      setLegalTargets([]);
      setCaptureTargets([]);
      return;
    }

    const piece = chess.get(square as Square);
    if (piece && piece.color === chess.turn()) {
      const moves = chess.moves({ square: square as Square, verbose: true });
      setSelectedSquare(square);
      setLegalTargets(moves.map((move) => move.to));
      setCaptureTargets(moves.filter((move) => Boolean(move.captured) || move.flags.includes("e")).map((move) => move.to));
      return;
    }

    setSelectedSquare(null);
    setLegalTargets([]);
    setCaptureTargets([]);
  }

  function handlePieceDragBegin(sourceSquare: string) {
    if (!canMove || !game) return;
    const chess = new Chess(game.fen);
    const piece = chess.get(sourceSquare as Square);
    if (!piece || piece.color !== chess.turn()) return;
    const moves = chess.moves({ square: sourceSquare as Square, verbose: true });
    setSelectedSquare(sourceSquare);
    setLegalTargets(moves.map((move) => move.to));
    setCaptureTargets(moves.filter((move) => Boolean(move.captured) || move.flags.includes("e")).map((move) => move.to));
  }

  const customSquareStyles = useMemo(() => {
    const styles: Record<string, CSSProperties> = {};
    if (selectedSquare) {
      styles[selectedSquare] = {
        boxShadow: "inset 0 0 0 999px rgba(85, 226, 208, 0.30)",
      };
    }
    for (const square of legalTargets) {
      styles[square] = {
        ...(styles[square] || {}),
        backgroundImage: captureTargets.includes(square)
          ? "radial-gradient(transparent 52%, rgba(225, 83, 83, 0.95) 55%, rgba(225, 83, 83, 0.95) 64%, transparent 67%)"
          : "radial-gradient(circle, rgba(7, 17, 31, 0.42) 19%, transparent 21%)",
      };
    }
    return styles;
  }, [captureTargets, legalTargets, selectedSquare]);


  if (loading) return <main className="bm-online-game"><div className="bm-loading">Preparing your board…</div></main>;
  if (error || !room || !game) {
    return <main className="bm-online-game"><section className="bm-online-panel bm-error"><h1>Unable to open game</h1><p>{error || "Game data is unavailable."}</p><Link href="/multiplayer">Back to multiplayer</Link></section></main>;
  }

  const topIsWhite = playerColor === "black";
  const bottomIsWhite = !topIsWhite;
  const topClock = topIsWhite ? clockWhite : clockBlack;
  const bottomClock = bottomIsWhite ? clockWhite : clockBlack;
  const topName = topIsWhite ? "White player" : "Black player";
  const bottomName = topIsWhite ? "Black player" : "White player";
  const whiteRating = matchRatings[room.host_player_id] ?? 1200;
  const blackRating = room.guest_player_id
    ? matchRatings[room.guest_player_id] ?? 1200
    : undefined;
  const topRating = topIsWhite ? whiteRating : blackRating;
  const bottomRating = bottomIsWhite ? whiteRating : blackRating;
  const topActive = game.active_color === (topIsWhite ? "w" : "b");
  const bottomActive = game.active_color === (topIsWhite ? "b" : "w");
  const resultIsDraw = Boolean(game.result && /draw|stalemate/i.test(game.result));
  const winnerColor = game.result?.startsWith("White wins") ? "white" : game.result?.startsWith("Black wins") ? "black" : null;
  const resultTitle = resultIsDraw ? "DRAW" : winnerColor === playerColor ? "YOU WIN!" : winnerColor ? "YOU LOSE" : "GAME OVER";
  const resultReason = game.result || "The game has finished.";
  const gameModeLabel = typeof room.game_mode === "string" ? room.game_mode.toUpperCase() : "ONLINE";

  return (
    <main className="bm-online-game">
      <div className="bm-online-wrap">
        <header className="bm-online-header">
          <div><span className="bm-online-eyebrow">BRILLIMOVES · LIVE ARENA</span><h1>Make your <em>move.</em></h1><p>Room {room.room_code} <i /> {gameModeLabel} <i /> {Math.floor(room.initial_time_seconds / 60)} min + {room.increment_seconds}s</p></div>
          <div className="bm-header-actions"><span className={room.status === "active" ? "bm-connection online" : "bm-connection"}><b />{room.status === "active" ? "Room connected" : "Waiting for opponent"}</span>{room.status === "active" && !game.result ? <button type="button" className="bm-resign-button" onClick={() => { setResignError(""); setShowResignConfirm(true); }}>Exit game ↗</button> : <Link href="/multiplayer">Exit game ↗</Link>}</div>
        </header>

        {room.status === "waiting" && <div className="bm-waiting"><span className="bm-pulse" />Waiting for both players to press Play. The clocks have not started.</div>}

        <div className="bm-online-layout">
          <section className="bm-play-area">
            <div className={topActive ? "bm-playerbar active" : "bm-playerbar"}>
              <div className="bm-playeridentity"><div className="bm-avatar">{initials(topName)}</div><div><strong>{topName}</strong><small>{topIsWhite ? "White pieces" : "Black pieces"} · {topIsWhite ? "Opponent" : "You"}{topRating !== undefined ? ` · ${gameModeLabel} rating · ${topRating.toLocaleString("en-US")}` : ""}</small></div></div>
              <div className="bm-player-meta"><span className="bm-captures">{(topIsWhite ? captures.black : captures.white).join(" ") || " "}</span><span className={topActive ? "bm-clock active" : "bm-clock"}>{formatClock(topClock)}</span></div>
            </div>
            <div style={{ color: room.status === "active" && !game.result ? "#36d6c5" : "#9aacc2", fontSize: 12, marginBottom: 8 }} role="status">
              {room.status === "active" && !game.result ? "● Board open" : game.result ? "○ Game finished" : "○ Board waiting"}
            </div>
            <div className="bm-board-shell" style={room.status === "active" && !game.result
              ? { outline: "2px solid #36d6c5", boxShadow: "0 0 16px rgba(54,214,197,.25)", borderRadius: 8 }
              : undefined}><div className="bm-board-frame"><Chessboard
              position={optimisticFen || game.fen}
              boardOrientation={playerColor as "white" | "black"}
              arePiecesDraggable={canMove}
              animationDuration={120}
              customSquareStyles={customSquareStyles}
              onSquareClick={handleSquareClick}
              onPieceDragBegin={(_piece, sourceSquare) => handlePieceDragBegin(sourceSquare)}
              onPieceDrop={(sourceSquare, targetSquare) => {
                const moved = submitMove(sourceSquare, targetSquare);
                setSelectedSquare(null);
                setLegalTargets([]);
                setCaptureTargets([]);
                return moved;
              }}
            /></div></div>
            {room.status === "waiting" && (
              <div className="bm-start-area">
                <button type="button" className="bm-start-button" onClick={startGame} disabled={startingGame || !room.guest_player_id}>
                  {startingGame ? "STARTING…" : !room.guest_player_id ? "WAITING FOR OPPONENT" : "▶  PLAY"}
                </button>
                <p>{room.guest_player_id ? "Both players are here. Press Play to start the clocks and begin the match." : "The Play button will be enabled when your opponent joins."}</p>
              </div>
            )}
            {startError && <div className="bm-move-error" role="alert">{startError}</div>}
            <div className={bottomActive ? "bm-playerbar active" : "bm-playerbar"}>
              <div className="bm-playeridentity"><div className="bm-avatar self">{initials(bottomName)}</div><div><strong>{bottomName}</strong><small>{bottomIsWhite ? "White pieces" : "Black pieces"} · {bottomIsWhite ? "Opponent" : "You"}{bottomRating !== undefined ? ` · ${gameModeLabel} rating · ${bottomRating.toLocaleString("en-US")}` : ""}</small></div></div>
              <div className="bm-player-meta"><span className="bm-captures">{(bottomIsWhite ? captures.black : captures.white).join(" ") || " "}</span><span className={bottomActive ? "bm-clock active" : "bm-clock"}>{formatClock(bottomClock)}</span></div>
            </div>
            <div className="bm-board-footer"><span>{submittingMove ? "Sending move…" : isMyTurn && room.status === "active" ? "Your turn · click a piece and destination, or drag to move" : "Waiting for opponent's move"}</span><span>Rated-style online match <b>·</b> {room.room_code}</span></div>{moveError && <div className="bm-move-error" role="alert">{moveError}</div>}
          </section>

          <aside className="bm-online-panel">
            <div className="bm-panel-heading"><div><span className="bm-online-eyebrow">MATCH CENTER</span><h2>{game.result || (room.status === "active" ? "Game in progress" : "Waiting room")}</h2></div><span className="bm-live-tag"><b /> LIVE</span></div>
            <div className="bm-turn-card"><span className="bm-turn-icon">♟</span><div><small>TO MOVE</small><strong>{game.result ? "Game finished" : game.active_color === "w" ? "White" : "Black"}</strong></div><span className={isMyTurn ? "bm-turn-pill your-turn" : "bm-turn-pill"}>{isMyTurn ? "YOUR TURN" : "OPPONENT"}</span></div>
            <div className="bm-stats"><div><small>Moves played</small><strong>{moveHistory.length || (Array.isArray(game.moves) ? game.moves.length : 0)}</strong></div><div><small>Time control</small><strong>{Math.floor(room.initial_time_seconds / 60)}+{room.increment_seconds}</strong></div></div>
            <section className="bm-move-section"><div className="bm-section-title"><h3>Move history</h3><span>{moveHistory.length} plies</span></div><div className="bm-move-list">{moveHistory.length ? moveHistory.map((move, index) => index % 2 === 0 ? <div className="bm-move-row" key={index}><span>{Math.floor(index / 2) + 1}.</span><strong>{move}</strong><strong>{moveHistory[index + 1] || "…"}</strong></div> : null) : <div className="bm-empty-moves"><span>♜</span><p>Your match moves will appear here.</p><small>Make the first move to begin the battle.</small></div>}</div></section>
            {room.status === "active" && !game.result && <section className="bm-draw-actions">{game.draw_offer_by ? <><p>{game.draw_offer_by === userId ? "Draw offer sent. Waiting for your opponent." : "Your opponent has offered a draw."}</p>{game.draw_offer_by !== userId && <div className="bm-confirm-actions"><button type="button" className="bm-cancel-button" onClick={() => handleDraw("decline")} disabled={drawSubmitting}>DECLINE</button><button type="button" className="bm-confirm-resign" onClick={() => handleDraw("accept")} disabled={drawSubmitting}>{drawSubmitting ? "PROCESSING…" : "ACCEPT DRAW"}</button></div>}</> : <button type="button" className="bm-draw-button" onClick={() => handleDraw("offer")} disabled={drawSubmitting}>{drawSubmitting ? "SENDING…" : "OFFER DRAW"}</button>}{drawError && <p className="bm-resign-error" role="alert">{drawError}</p>}</section>}
            <div className="bm-game-actions"><Link href="/multiplayer">Back to lobby</Link>{room.status === "active" && !game.result ? <button type="button" className="bm-resign-button" onClick={() => { setResignError(""); setShowResignConfirm(true); }}>Resign</button> : <span>Moves sync automatically</span>}</div>
          </aside>
        </div>
        <footer className="bm-online-foot"><span>BRILLIMOVES</span><span>Play sharp. Think ahead. Enjoy the game.</span></footer>
      </div>

      {game.result && (
        <div className="bm-result-backdrop" role="dialog" aria-modal="true" aria-labelledby="bm-result-title">
          <section className="bm-result-modal">
            <span className="bm-result-kicker">BRILLIMOVES · MATCH RESULT</span>
            <h2 id="bm-result-title">{resultTitle}</h2>
            <p>{resultReason}</p>
            <Link href="/multiplayer" className="bm-result-button">BACK TO MULTIPLAYER</Link>
          </section>
        </div>
      )}
      {showResignConfirm && !game.result && (
        <div className="bm-result-backdrop" role="dialog" aria-modal="true" aria-labelledby="bm-resign-title">
          <section className="bm-result-modal bm-confirm-modal">
            <span className="bm-result-kicker">END THIS MATCH?</span>
            <h2 id="bm-resign-title">Resign game?</h2>
            <p>Your opponent will immediately be declared the winner. This cannot be undone.</p>
            {resignError && <p className="bm-resign-error" role="alert">{resignError}</p>}
            <div className="bm-confirm-actions">
              <button type="button" className="bm-cancel-button" onClick={() => setShowResignConfirm(false)} disabled={resigning}>KEEP PLAYING</button>
              <button type="button" className="bm-confirm-resign" onClick={resignGame} disabled={resigning}>{resigning ? "RESIGNING…" : "CONFIRM RESIGN"}</button>
            </div>
          </section>
        </div>
      )}

      <style jsx>{`
        .bm-draw-actions{display:grid;gap:10px;margin:16px 0;padding:14px;border:1px solid rgba(85,226,208,.2);border-radius:12px;background:rgba(85,226,208,.045)}.bm-draw-actions p{margin:0;color:#b9cbd9;font-size:.8rem;line-height:1.5}.bm-draw-button{justify-self:start;border:1px solid rgba(85,226,208,.4);background:rgba(85,226,208,.1);color:#75eadb;border-radius:8px;padding:9px 14px;font-size:.72rem;font-weight:850;cursor:pointer}.bm-draw-button:disabled{opacity:.55;cursor:wait}
        .bm-online-game{min-height:calc(100vh - 78px);padding:38px 22px 54px;background:radial-gradient(ellipse at 48% 0%,rgba(54,214,197,.12),transparent 44%),radial-gradient(ellipse at 100% 65%,rgba(46,91,139,.12),transparent 38%),#07111f;color:#edf6ff}
        .bm-online-wrap{width:min(100%,1240px);margin:0 auto}.bm-online-header{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:25px}
        .bm-online-eyebrow{color:#55e2d0;font-size:.66rem;font-weight:850;letter-spacing:.16em}.bm-online-header h1{font-family: var(--font-playfair-display),Georgia,serif;font-size:clamp(2.25rem,5vw,3.3rem);font-weight:500;letter-spacing:-.045em;margin:7px 0}.bm-online-header h1 em{color:#36d6c5}.bm-online-header p{color:#91a5bb;margin:0;font-size:.88rem}.bm-online-header p i{display:inline-block;width:4px;height:4px;border-radius:50%;background:#55e2d0;margin:0 9px 3px}
        .bm-header-actions{display:flex;align-items:center;gap:22px}.bm-header-actions>a,.bm-game-actions>a{color:#55e2d0;text-decoration:none;font-size:.85rem;font-weight:750}.bm-connection{display:flex;align-items:center;gap:8px;padding:9px 12px;border:1px solid rgba(255,255,255,.1);border-radius:30px;color:#aab9ca;font-size:.75rem}.bm-connection b,.bm-live-tag b{width:7px;height:7px;background:#e7b65f;border-radius:50%;display:inline-block}.bm-connection.online b,.bm-live-tag b{background:#55e2a5;box-shadow:0 0 10px #55e2a5}
        .bm-online-layout{display:grid;grid-template-columns:minmax(0,1.55fr) minmax(300px,.82fr);gap:20px;align-items:start}.bm-play-area,.bm-online-panel{border:1px solid rgba(89,174,190,.17);border-radius:18px;background:linear-gradient(145deg,rgba(17,38,59,.97),rgba(9,24,40,.98));box-shadow:0 24px 65px rgba(0,0,0,.24);overflow:hidden}
        .bm-playerbar{min-height:78px;display:flex;align-items:center;justify-content:space-between;padding:12px 18px;gap:12px;border-bottom:1px solid rgba(255,255,255,.055)}.bm-playerbar:last-of-type{border-top:1px solid rgba(255,255,255,.055);border-bottom:0}.bm-playerbar.active{background:linear-gradient(90deg,rgba(54,214,197,.09),transparent 70%)}
        .bm-playeridentity,.bm-player-meta{display:flex;align-items:center;gap:12px}.bm-avatar{width:39px;height:39px;border-radius:12px;display:grid;place-items:center;background:linear-gradient(145deg,#d8bd82,#8d7045);color:#172234;font-size:.78rem;font-weight:900}.bm-avatar.self{background:linear-gradient(145deg,#4ddbc9,#167f80)}.bm-playeridentity strong{display:block;font-size:.88rem}.bm-playeridentity small{display:block;color:#8fa4b9;font-size:.7rem;margin-top:3px}.bm-captures{color:#d5dfeb;letter-spacing:2px;font-size:1rem;min-width:22px}.bm-clock{min-width:104px;text-align:center;padding:9px 13px;border-radius:9px;background:#071321;border:1px solid rgba(255,255,255,.08);font-size:1.25rem;font-weight:850;font-variant-numeric:tabular-nums;color:#eaf2fa}.bm-clock.active{color:#071b24;background:#55e2d0;border-color:#55e2d0}
        .bm-board-shell{padding:14px 18px;background:linear-gradient(135deg,#0b1b2c,#0a1726)}.bm-start-area{padding:18px 18px 20px;text-align:center;border-top:1px solid rgba(255,255,255,.06)}.bm-start-button{width:min(100%,320px);min-height:54px;border:0;border-radius:12px;background:linear-gradient(110deg,#55e2d0,#2bb8ae);color:#061a24;font-size:1rem;font-weight:950;letter-spacing:.13em;cursor:pointer;box-shadow:0 9px 25px rgba(54,214,197,.2);transition:transform .18s,filter .18s}.bm-start-button:hover:not(:disabled){transform:translateY(-2px);filter:brightness(1.06)}.bm-start-button:disabled{opacity:.55;cursor:not-allowed;box-shadow:none}.bm-start-area p{margin:10px 0 0;color:#8fa4b9;font-size:.75rem}.bm-board-frame{width:min(100%,690px);margin:0 auto;padding:7px;border:1px solid rgba(214,184,119,.28);border-radius:11px;background:#071321;box-shadow:0 12px 35px rgba(0,0,0,.3);line-height:0}.bm-board-footer{display:flex;justify-content:space-between;gap:10px;padding:12px 18px;color:#8fa4b9;font-size:.7rem}.bm-board-footer span:first-child{color:#55e2d0;font-weight:800}.bm-board-footer b{color:#55e2d0;margin:0 4px}
        .bm-online-panel{padding:21px}.bm-panel-heading{display:flex;justify-content:space-between;align-items:center;gap:10px}.bm-panel-heading h2{font-size:1.35rem;margin:8px 0 0;letter-spacing:-.025em}.bm-live-tag{display:flex;align-items:center;gap:6px;color:#8fa4b9;font-size:.64rem;letter-spacing:.12em;font-weight:800}.bm-turn-card{display:flex;align-items:center;gap:12px;padding:15px;margin:20px 0 14px;border:1px solid rgba(54,214,197,.17);border-radius:12px;background:rgba(54,214,197,.055)}.bm-turn-icon{width:37px;height:37px;display:grid;place-items:center;border-radius:10px;background:rgba(54,214,197,.12);font-size:1.25rem}.bm-turn-card small,.bm-stats small{display:block;color:#8fa4b9;font-size:.62rem;letter-spacing:.1em;font-weight:800}.bm-turn-card strong{display:block;margin-top:4px;font-size:.95rem}.bm-turn-pill{margin-left:auto;color:#aab9ca;font-size:.59rem;letter-spacing:.08em;font-weight:850}.bm-turn-pill.your-turn{color:#55e2d0}
        .bm-stats{display:grid;grid-template-columns:1fr 1fr;gap:10px}.bm-stats>div{padding:13px;border-radius:10px;background:rgba(255,255,255,.035);border:1px solid rgba(255,255,255,.055)}.bm-stats strong{display:block;margin-top:6px;font-size:1.12rem;font-variant-numeric:tabular-nums}
        .bm-move-section{margin-top:22px}.bm-section-title{display:flex;justify-content:space-between;align-items:center;border-bottom:1px solid rgba(255,255,255,.08);padding-bottom:11px}.bm-section-title h3{font-size:.9rem;margin:0}.bm-section-title span{color:#8297ac;font-size:.68rem}.bm-move-list{min-height:245px;max-height:330px;overflow:auto;padding:8px 2px}.bm-move-row{display:grid;grid-template-columns:34px 1fr 1fr;gap:10px;padding:9px 8px;border-radius:7px;font-size:.82rem}.bm-move-row:nth-child(odd){background:rgba(255,255,255,.035)}.bm-move-row span{color:#7890a7}.bm-move-row strong{font-weight:650}.bm-empty-moves{min-height:220px;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center;color:#8fa4b9}.bm-empty-moves>span{font-size:2rem;color:#55e2d0;opacity:.7}.bm-empty-moves p{margin:12px 0 4px;color:#d8e4ef;font-size:.85rem}.bm-empty-moves small{font-size:.72rem}
        .bm-resign-button{border:1px solid rgba(255,120,120,.4);background:rgba(150,45,45,.16);color:#ffb4b4;border-radius:8px;padding:8px 13px;font-size:.75rem;font-weight:800;cursor:pointer}.bm-resign-button:hover{background:rgba(150,45,45,.28)}
        .bm-result-backdrop{position:fixed;inset:0;z-index:1000;display:grid;place-items:center;padding:20px;background:rgba(2,8,16,.78);backdrop-filter:blur(8px)}.bm-result-modal{width:min(100%,430px);padding:34px 28px;border:1px solid rgba(85,226,208,.3);border-radius:20px;background:linear-gradient(145deg,#142d43,#091827);box-shadow:0 25px 90px rgba(0,0,0,.55);text-align:center}.bm-result-kicker{color:#55e2d0;font-size:.65rem;font-weight:900;letter-spacing:.16em}.bm-result-modal h2{margin:13px 0 8px;color:#f2f8ff;font-size:clamp(2rem,7vw,2.8rem);letter-spacing:-.04em}.bm-result-modal p{margin:0 0 23px;color:#a8bbcd;line-height:1.6;font-size:.9rem}.bm-result-button{display:inline-flex;justify-content:center;align-items:center;min-height:46px;padding:0 22px;border-radius:10px;background:#55e2d0;color:#071b24;text-decoration:none;font-size:.75rem;font-weight:950;letter-spacing:.08em}.bm-confirm-actions{display:flex;justify-content:center;gap:10px;flex-wrap:wrap}.bm-cancel-button,.bm-confirm-resign{min-height:43px;padding:0 15px;border-radius:9px;font-size:.7rem;font-weight:900;letter-spacing:.05em;cursor:pointer}.bm-cancel-button{border:1px solid rgba(255,255,255,.16);background:transparent;color:#dce8f2}.bm-confirm-resign{border:0;background:#d85f69;color:white}.bm-cancel-button:disabled,.bm-confirm-resign:disabled{opacity:.55;cursor:wait}.bm-result-modal .bm-resign-error{margin:0 0 14px;color:#ffb4b4;font-size:.78rem}
        .bm-game-actions{display:flex;justify-content:space-between;align-items:center;gap:10px;margin-top:17px;padding-top:15px;border-top:1px solid rgba(255,255,255,.08)}.bm-game-actions span{color:#7f94a9;font-size:.68rem}.bm-online-foot{display:flex;justify-content:space-between;gap:10px;padding:20px 4px 0;color:#657d94;font-size:.65rem}.bm-online-foot span:first-child{letter-spacing:.15em;font-weight:900;color:#55e2d0}.bm-move-error{margin:0 18px 14px;padding:10px 12px;border:1px solid rgba(255,120,120,.28);border-radius:8px;background:rgba(150,45,45,.12);color:#ffb4b4;font-size:.78rem}.bm-waiting,.bm-loading,.bm-error{padding:18px 20px;border:1px solid rgba(54,214,197,.18);border-radius:13px;background:#102238;color:#dceaf5;margin-bottom:18px}.bm-pulse{display:inline-block;width:8px;height:8px;border-radius:50%;background:#55e2a5;margin-right:10px;box-shadow:0 0 12px #55e2a5}.bm-error{max-width:600px;margin:50px auto}.bm-error p{color:#9aacc2}.bm-error a{color:#55e2d0}
        @media(max-width:900px){.bm-online-layout{grid-template-columns:1fr}.bm-online-panel{order:2}.bm-move-list{min-height:160px}.bm-online-header{align-items:flex-start}.bm-header-actions{align-items:flex-end;flex-direction:column;gap:10px}}
        @media(max-width:560px){.bm-online-game{padding:25px 12px 40px}.bm-online-header{flex-direction:column}.bm-header-actions{width:100%;align-items:flex-start;flex-direction:row;justify-content:space-between}.bm-playerbar{padding:10px}.bm-board-shell{padding:8px}.bm-clock{min-width:86px;font-size:1.05rem;padding:8px}.bm-captures{display:none}.bm-online-panel{padding:16px}.bm-board-footer{padding:10px;font-size:.62rem}}
      `}</style>
    </main>
  );
}
