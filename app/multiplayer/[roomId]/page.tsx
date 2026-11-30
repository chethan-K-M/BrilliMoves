"use client";

import Link from "next/link";
import { useParams } from "next/navigation";
import { useEffect, useMemo, useState } from "react";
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
};

function formatClock(milliseconds: number) {
  const seconds = Math.max(0, Math.ceil(milliseconds / 1000));
  return `${String(Math.floor(seconds / 60)).padStart(2, "0")}:${String(seconds % 60).padStart(2, "0")}`;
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
        .from("games")
        .select("*")
        .eq("room_id", roomId)
        .single();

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
    return () => {
      mounted = false;
    };
  }, [roomId, supabase]);

  useEffect(() => {
    if (!roomId || !game?.id) return;

    const channel = supabase
      .channel(`game-state-${roomId}`)
      .on(
        "postgres_changes",
        {
          event: "*",
          schema: "public",
          table: "games",
          filter: `room_id=eq.${roomId}`,
        },
        (payload) => {
          if (payload.new && Object.keys(payload.new).length > 0) {
            setGame(payload.new as GameState);
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [roomId, game?.id, supabase]);

  const playerColor =
    room && userId
      ? room.host_player_id === userId
        ? "white"
        : "black"
      : "white";

  if (loading) {
    return <main className="bm-online-game"><p>Loading your game…</p></main>;
  }

  if (error || !room || !game) {
    return (
      <main className="bm-online-game">
        <section className="bm-online-panel">
          <h1>Unable to open game</h1>
          <p>{error || "Game data is unavailable."}</p>
          <Link href="/multiplayer">Back to multiplayer</Link>
        </section>
      </main>
    );
  }

  return (
    <main className="bm-online-game">
      <div className="bm-online-wrap">
        <header className="bm-online-header">
          <div>
            <span className="bm-online-eyebrow">BRILLIMOVES · ONLINE MATCH</span>
            <h1>Multiplayer <em>chess.</em></h1>
            <p>Room {room.room_code} · {room.game_mode.toUpperCase()} · {Math.floor(room.initial_time_seconds / 60)} + {room.increment_seconds}</p>
          </div>
          <Link href="/multiplayer">Leave game</Link>
        </header>

        {room.status !== "active" && (
          <div className="bm-online-notice">Waiting for your opponent to join. Keep this page open.</div>
        )}

        {room.status === "active" && (
          <div className="bm-online-layout">
            <section className="bm-online-board-panel">
              <div className={game.active_color === (playerColor === "white" ? "w" : "b") ? "bm-online-clock active" : "bm-online-clock"}>
                <span>{playerColor === "white" ? "You · White" : "Opponent · White"}</span>
                <strong>{formatClock(game.white_time_ms)}</strong>
              </div>

              <div className="bm-online-board">
                <Chessboard
                  position={game.fen}
                  boardOrientation={playerColor}
                  arePiecesDraggable={false}
                />
              </div>

              <div className={game.active_color === (playerColor === "black" ? "b" : "w") ? "bm-online-clock active" : "bm-online-clock"}>
                <span>{playerColor === "black" ? "You · Black" : "Opponent · Black"}</span>
                <strong>{formatClock(game.black_time_ms)}</strong>
              </div>
            </section>

            <aside className="bm-online-panel">
              <span className="bm-online-eyebrow">GAME STATUS</span>
              <h2>{game.result || "Ready to play"}</h2>
              <p>{game.result ? "This match has ended." : "The live board is connected. Move submission and server-authoritative clocks are the next implementation milestone."}</p>
              <div className="bm-online-turn">
                <span>Current turn</span>
                <strong>{game.active_color === "w" ? "White" : "Black"}</strong>
              </div>
              <div className="bm-online-turn">
                <span>Moves recorded</span>
                <strong>{Array.isArray(game.moves) ? game.moves.length : 0}</strong>
              </div>
            </aside>
          </div>
        )}
      </div>

      <style jsx>{`
        .bm-online-game{min-height:calc(100vh - 78px);padding:48px 22px 80px;background:radial-gradient(ellipse at 50% 0%,rgba(54,214,197,.09),transparent 48%),#07111f;color:#edf6ff}
        .bm-online-wrap{width:min(100%,1120px);margin:0 auto}
        .bm-online-header{display:flex;justify-content:space-between;align-items:center;gap:20px;margin-bottom:28px}
        .bm-online-eyebrow{color:#55e2d0;font-size:.68rem;font-weight:800;letter-spacing:.14em}
        .bm-online-header h1{font-family:"Playfair Display",Georgia,serif;font-size:clamp(2.2rem,5vw,3.5rem);font-weight:500;letter-spacing:-.04em;margin:10px 0}
        .bm-online-header h1 em{color:#36d6c5}
        .bm-online-header p,.bm-online-panel p{color:#9aacc2;line-height:1.7}
        .bm-online-header a,.bm-online-panel a{color:#55e2d0;text-decoration:none;font-weight:700}
        .bm-online-layout{display:grid;grid-template-columns:minmax(0, min(66%,680px)) minmax(240px,1fr);gap:22px;align-items:start}
        .bm-online-board-panel,.bm-online-panel{padding:20px;border:1px solid rgba(54,214,197,.18);border-radius:15px;background:linear-gradient(145deg,#102238,#0b192a);box-shadow:0 20px 55px rgba(0,0,0,.2)}
        .bm-online-board{width:100%;padding:7px;border:1px solid rgba(217,183,110,.2);border-radius:9px;background:#091626;line-height:0}
        .bm-online-clock{display:flex;justify-content:space-between;align-items:center;padding:11px 13px;color:#9aacc2}
        .bm-online-clock strong{font-size:1.5rem;font-variant-numeric:tabular-nums;color:#edf6ff}
        .bm-online-clock.active strong{color:#55e2d0}
        .bm-online-panel h2{margin:12px 0;font-size:1.5rem}
        .bm-online-turn{display:flex;justify-content:space-between;padding:14px 0;border-top:1px solid rgba(255,255,255,.09);color:#9aacc2;font-size:.85rem}
        .bm-online-turn strong{color:#edf6ff}
        .bm-online-notice,.bm-online-panel{padding:24px;border:1px solid rgba(54,214,197,.18);border-radius:12px;background:#102238}
        .bm-online-game>p{color:#edf6ff}
        @media(max-width:800px){.bm-online-layout{grid-template-columns:1fr}.bm-online-header{align-items:flex-start;flex-direction:column}}
      `}</style>
    </main>
  );
}
