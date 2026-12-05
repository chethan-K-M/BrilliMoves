"use client";

import Link from "next/link";
import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "../../lib/supabase/client";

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

type TimeControl = {
  label: string;
  mode: "bullet" | "blitz" | "rapid";
  minutes: number;
  increment: number;
};

const TIME_CONTROLS: TimeControl[] = [
  { label: "1 + 0", mode: "bullet", minutes: 1, increment: 0 },
  { label: "2 + 1", mode: "bullet", minutes: 2, increment: 1 },
  { label: "3 + 0", mode: "blitz", minutes: 3, increment: 0 },
  { label: "3 + 2", mode: "blitz", minutes: 3, increment: 2 },
  { label: "5 + 0", mode: "blitz", minutes: 5, increment: 0 },
  { label: "5 + 3", mode: "blitz", minutes: 5, increment: 3 },
  { label: "10 + 0", mode: "rapid", minutes: 10, increment: 0 },
  { label: "10 + 5", mode: "rapid", minutes: 10, increment: 5 },
  { label: "15 + 10", mode: "rapid", minutes: 15, increment: 10 },
];

const modeLabels = {
  bullet: "Bullet",
  blitz: "Blitz",
  rapid: "Rapid",
};

export default function MultiplayerPage() {
  const supabase = useMemo(() => createClient(), []);
  const [userId, setUserId] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [selectedControl, setSelectedControl] = useState("5 + 0");
  const [roomCode, setRoomCode] = useState("");
  const [room, setRoom] = useState<GameRoom | null>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [copied, setCopied] = useState(false);

  const selected = TIME_CONTROLS.find((item) => item.label === selectedControl)!;

  useEffect(() => {
    let mounted = true;

    async function loadUser() {
      const { data, error: authError } = await supabase.auth.getUser();
      if (!mounted) return;
      if (authError) setError(authError.message);
      setUserId(data.user?.id ?? null);
      setAuthLoading(false);
    }

    loadUser();
    return () => {
      mounted = false;
    };
  }, [supabase]);

  useEffect(() => {
    if (!room?.id || room.status !== "waiting") return;

    const channel = supabase
      .channel(`room-${room.id}`)
      .on(
        "postgres_changes",
        {
          event: "UPDATE",
          schema: "public",
          table: "game_rooms",
          filter: `id=eq.${room.id}`,
        },
        (payload) => {
          setRoom(payload.new as GameRoom);
          if ((payload.new as GameRoom).status === "active") {
            setMessage("Your opponent joined. The room is ready!");
          }
        }
      )
      .subscribe();

    return () => {
      void supabase.removeChannel(channel);
    };
  }, [room?.id, room?.status, supabase]);

  const createRoom = useCallback(async () => {
    setBusy(true);
    setError("");
    setMessage("");

    const { data, error: rpcError } = await supabase.rpc("create_game_room", {
      p_game_mode: selected.mode,
      p_initial_time_seconds: selected.minutes * 60,
      p_increment_seconds: selected.increment,
    });

    if (rpcError) {
      setError(rpcError.message);
      setBusy(false);
      return;
    }

    const created = (Array.isArray(data) ? data[0] : data) as GameRoom | null;
    if (!created?.id || !created.room_code) {
      setError("The room was created, but its details could not be loaded. Refresh and check your rooms.");
      setBusy(false);
      return;
    }

    setRoom(created);
    setMessage("Room created. Share the code with your opponent.");
    setBusy(false);
  }, [selected, supabase]);

  const joinRoom = useCallback(async () => {
    const code = roomCode.trim().toUpperCase();
    if (code.length !== 8) {
      setError("Enter the complete 8-character room code.");
      return;
    }

    setBusy(true);
    setError("");
    setMessage("");

    const { data, error: rpcError } = await supabase.rpc("join_game_room", {
      p_room_code: code,
    });

    if (rpcError) {
      setError(rpcError.message);
      setBusy(false);
      return;
    }

    const joined = (Array.isArray(data) ? data[0] : data) as GameRoom | null;
    if (!joined?.id) {
      setError("The room could not be loaded. Check the code and try again.");
      setBusy(false);
      return;
    }

    setRoom(joined);
    setMessage("You joined the room successfully. The live chessboard is the next step.");
    setBusy(false);
  }, [roomCode, supabase]);

  async function copyRoomCode() {
    if (!room?.room_code) return;
    try {
      await navigator.clipboard.writeText(room.room_code);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 1800);
    } catch {
      setError("Clipboard access was blocked. Select and copy the room code manually.");
    }
  }

  if (authLoading) {
    return <main className="bm-multiplayer"><div className="bm-mp-card">Checking your BrilliMoves account…</div></main>;
  }

  if (!userId) {
    return (
      <main className="bm-multiplayer">
        <section className="bm-mp-card bm-mp-auth">
          <span className="bm-mp-eyebrow">BRILLIMOVES ONLINE</span>
          <h1>Play with a real opponent.</h1>
          <p>Sign in to create a private room or join a friend using a room code.</p>
          <Link className="bm-mp-primary" href="/login">Sign in to continue <span>↗</span></Link>
        </section>
      </main>
    );
  }

  return (
    <main className="bm-multiplayer">
      <div className="bm-mp-wrap">
        <header className="bm-mp-heading">
          <span className="bm-mp-eyebrow">BRILLIMOVES · ONLINE CHESS</span>
          <h1>Find your <em>opponent.</em></h1>
          <p>Create a private room and invite a friend, or join a room with its code.</p>
        </header>

        <div className="bm-mp-grid">
          <section className="bm-mp-card">
            <div className="bm-mp-card-top">
              <span className="bm-mp-icon">♔</span>
              <span className="bm-mp-kicker">HOST A GAME</span>
            </div>
            <h2>Create a room</h2>
            <p className="bm-mp-muted">Choose your pace. Your opponent will use the same clock settings.</p>

            <label className="bm-mp-label" htmlFor="bm-time-control">Time control</label>
            <div className="bm-mp-controls" id="bm-time-control">
              {TIME_CONTROLS.map((control) => (
                <button
                  type="button"
                  key={control.label}
                  className={selectedControl === control.label ? "bm-mp-time is-selected" : "bm-mp-time"}
                  onClick={() => setSelectedControl(control.label)}
                  aria-pressed={selectedControl === control.label}
                  disabled={busy || !!room}
                >
                  <strong>{control.label}</strong>
                  <span>{modeLabels[control.mode]}</span>
                </button>
              ))}
            </div>

            <button className="bm-mp-primary bm-mp-full" type="button" onClick={createRoom} disabled={busy || !!room}>
              {busy ? "Please wait…" : room ? "Room created" : "Create private room"}
              <span>↗</span>
            </button>
          </section>

          <section className="bm-mp-card">
            <div className="bm-mp-card-top">
              <span className="bm-mp-icon">♞</span>
              <span className="bm-mp-kicker">JOIN A GAME</span>
            </div>
            <h2>Join a room</h2>
            <p className="bm-mp-muted">Have a room code from a friend? Enter it below to join their game.</p>

            <label className="bm-mp-label" htmlFor="bm-room-code">Room code</label>
            <input
              id="bm-room-code"
              className="bm-mp-code-input"
              value={roomCode}
              onChange={(event) => setRoomCode(event.target.value.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 8))}
              placeholder="ENTER 8-CHARACTER CODE"
              maxLength={8}
              autoComplete="off"
              spellCheck={false}
              disabled={busy || !!room}
            />
            <button className="bm-mp-secondary bm-mp-full" type="button" onClick={joinRoom} disabled={busy || !!room || roomCode.trim().length !== 8}>
              {busy ? "Please wait…" : "Join room"}
              <span>→</span>
            </button>
          </section>
        </div>

        {error && <div className="bm-mp-alert bm-mp-error" role="alert">{error}</div>}
        {message && <div className="bm-mp-alert bm-mp-success" role="status">{message}</div>}

        {room && (
          <section className="bm-mp-room">
            <div>
              <span className="bm-mp-kicker">YOUR PRIVATE ROOM</span>
              <h2>{room.status === "active" ? "Opponent connected" : "Waiting for opponent"}</h2>
              <p>Share this code with your friend. Keep this page open while they join.</p>
            </div>
            <div className="bm-mp-room-code">
              <span>{room.room_code}</span>
              <button type="button" onClick={copyRoomCode}>{copied ? "Copied!" : "Copy code"}</button>
            </div>
            <div className="bm-mp-room-meta">
              <span>{modeLabels[room.game_mode]}</span>
              <span>{Math.floor(room.initial_time_seconds / 60)} min + {room.increment_seconds} sec</span>
              <span>{room.status === "active" ? "Both players connected" : "Waiting for second player"}</span>
            </div>
            {room.status === "active" && (
              <div className="bm-mp-next">
                <p>Both players are connected. Open your multiplayer game.</p>
                <Link className="bm-mp-primary" href={`/multiplayer/${room.id}`}>Open chessboard <span>↗</span></Link>
              </div>
            )}
          </section>
        )}

        <p className="bm-mp-footnote">Online games require a BrilliMoves account. Never share your account password or Supabase keys.</p>
      </div>

      <style jsx>{`
        .bm-multiplayer{min-height:calc(100vh - 78px);padding:72px 24px 90px;background:radial-gradient(ellipse at 50% 0%,rgba(54,214,197,.10),transparent 48%),#07111f;color:#edf6ff}
        .bm-mp-wrap{width:min(100%,1050px);margin:0 auto}
        .bm-mp-heading{text-align:center;margin:0 auto 38px;max-width:680px}
        .bm-mp-eyebrow,.bm-mp-kicker{color:#55e2d0;font-size:.69rem;font-weight:800;letter-spacing:.14em}
        .bm-mp-heading h1,.bm-mp-auth h1{font-family: var(--font-playfair-display),Georgia,serif;font-size:clamp(2.5rem,6vw,4.2rem);font-weight:500;letter-spacing:-.045em;margin:14px 0}
        .bm-mp-heading h1 em{color:#36d6c5;font-weight:500}
        .bm-mp-heading p,.bm-mp-auth p{color:#9aacc2;line-height:1.8}
        .bm-mp-grid{display:grid;grid-template-columns:1fr 1fr;gap:20px}
        .bm-mp-card,.bm-mp-room{padding:28px;border:1px solid rgba(54,214,197,.19);border-radius:15px;background:linear-gradient(145deg,#102238,#0b192a);box-shadow:0 20px 55px rgba(0,0,0,.18)}
        .bm-mp-card-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:20px}
        .bm-mp-icon{display:grid;place-items:center;width:42px;height:42px;border:1px solid rgba(54,214,197,.22);border-radius:11px;color:#55e2d0;font-size:1.5rem;background:rgba(54,214,197,.08)}
        .bm-mp-card h2,.bm-mp-room h2{font-size:1.55rem;margin:0 0 8px;letter-spacing:-.03em}
        .bm-mp-muted{min-height:52px;color:#9aacc2;font-size:.9rem;line-height:1.7}
        .bm-mp-label{display:block;margin:22px 0 10px;color:#dce8f3;font-size:.78rem;font-weight:700}
        .bm-mp-controls{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:8px}
        .bm-mp-time{display:flex;flex-direction:column;align-items:flex-start;gap:3px;min-height:61px;padding:9px 11px;border:1px solid rgba(255,255,255,.11);border-radius:8px;background:#091626;color:#edf6ff;text-align:left}
        .bm-mp-time strong{font-size:.92rem}.bm-mp-time span{font-size:.67rem;color:#9aacc2}
        .bm-mp-time.is-selected{border-color:#36d6c5;background:rgba(54,214,197,.12);box-shadow:inset 0 0 0 1px rgba(54,214,197,.12)}
        .bm-mp-primary,.bm-mp-secondary{display:inline-flex;align-items:center;justify-content:center;gap:14px;min-height:48px;padding:12px 18px;border-radius:8px;font-weight:800;font-size:.86rem;transition:transform .18s ease,background .18s ease}
        .bm-mp-primary{border:1px solid transparent;background:linear-gradient(110deg,#20a99f,#55e2d0);color:#04151b}
        .bm-mp-secondary{border:1px solid rgba(54,214,197,.45);background:rgba(54,214,197,.07);color:#55e2d0}
        .bm-mp-primary:hover,.bm-mp-secondary:hover{transform:translateY(-2px)}
        .bm-mp-full{width:100%;margin-top:22px}
        .bm-mp-code-input{width:100%;min-height:52px;padding:12px 14px;border:1px solid rgba(255,255,255,.16);border-radius:8px;background:#091626;color:#edf6ff;font-size:.9rem;font-weight:800;letter-spacing:.12em;text-align:center}
        .bm-mp-code-input::placeholder{color:#71869e;font-size:.7rem;letter-spacing:.08em}
        .bm-mp-alert{margin-top:18px;padding:13px 16px;border-radius:9px;font-size:.85rem}
        .bm-mp-error{border:1px solid rgba(255,112,112,.3);background:rgba(255,90,90,.08);color:#ffb2b2}
        .bm-mp-success{border:1px solid rgba(54,214,197,.25);background:rgba(54,214,197,.08);color:#8ce9dc}
        .bm-mp-room{display:grid;grid-template-columns:1fr auto;gap:20px;align-items:center;margin-top:20px}
        .bm-mp-room p{margin:7px 0 0;color:#9aacc2;font-size:.85rem}
        .bm-mp-room-code{display:flex;align-items:center;gap:12px;padding:10px;border:1px solid rgba(54,214,197,.22);border-radius:10px;background:#091626}
        .bm-mp-room-code span{font-size:1.4rem;font-weight:800;letter-spacing:.16em;color:#55e2d0}
        .bm-mp-room-code button{padding:8px 11px;border:1px solid rgba(54,214,197,.35);border-radius:7px;background:rgba(54,214,197,.1);color:#55e2d0;font-size:.75rem;font-weight:700}
        .bm-mp-room-meta{grid-column:1/-1;display:flex;flex-wrap:wrap;gap:9px}
        .bm-mp-room-meta span{padding:6px 10px;border:1px solid rgba(255,255,255,.1);border-radius:20px;color:#b9c9d8;font-size:.72rem}
        .bm-mp-next{grid-column:1/-1!important;color:#55e2d0!important}
        .bm-mp-footnote{margin:24px 0 0;text-align:center;color:#71869e;font-size:.73rem}
        .bm-mp-auth{max-width:560px;margin:50px auto;text-align:center}
        .bm-mp-auth .bm-mp-primary{margin-top:12px}
        @media(max-width:760px){.bm-multiplayer{padding:48px 16px 65px}.bm-mp-grid{grid-template-columns:1fr}.bm-mp-card{padding:22px}.bm-mp-room{grid-template-columns:1fr}.bm-mp-room-code{justify-content:space-between}.bm-mp-room-meta{grid-column:auto}}
        @media(max-width:420px){.bm-mp-controls{grid-template-columns:repeat(2,minmax(0,1fr))}.bm-mp-room-code span{font-size:1.15rem}}
      `}</style>
    </main>
  );
}
