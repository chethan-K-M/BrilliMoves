import { NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { createClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

type TimeoutBody = { roomId?: string };

export async function POST(request: Request) {
  try {
    const sessionClient = await createClient();
    const { data: authData, error: authError } = await sessionClient.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json({ error: "You must be signed in." }, { status: 401 });
    }

    const body = (await request.json()) as TimeoutBody;
    if (!body.roomId) {
      return NextResponse.json({ error: "A room ID is required." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: "The server game service is not configured." }, { status: 503 });
    }

    const admin = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: room, error: roomError } = await admin
      .from("game_rooms")
      .select("id, host_player_id, guest_player_id, status")
      .eq("id", body.roomId)
      .maybeSingle();

    if (roomError || !room) {
      return NextResponse.json({ error: "Game room not found." }, { status: 404 });
    }
    if (authData.user.id !== room.host_player_id && authData.user.id !== room.guest_player_id) {
      return NextResponse.json({ error: "You are not a player in this room." }, { status: 403 });
    }

    const { data: game, error: gameError } = await admin
      .from("games")
      .select("id, room_id, fen, white_time_ms, black_time_ms, active_color, last_move_at, result")
      .eq("room_id", body.roomId)
      .maybeSingle();

    if (gameError || !game) {
      return NextResponse.json({ error: "Game state could not be loaded." }, { status: 404 });
    }
    if (game.result) {
      return NextResponse.json({ game, room, alreadyFinished: true });
    }
    if (room.status !== "active") {
      return NextResponse.json({ error: "This game is not active." }, { status: 409 });
    }

    const now = Date.now();
    const elapsed = game.last_move_at
      ? Math.max(0, now - new Date(game.last_move_at).getTime())
      : 0;
    const whiteRemaining = Math.max(0, Number(game.white_time_ms) - (game.active_color === "w" ? elapsed : 0));
    const blackRemaining = Math.max(0, Number(game.black_time_ms) - (game.active_color === "b" ? elapsed : 0));
    const activeRemaining = game.active_color === "w" ? whiteRemaining : blackRemaining;

    if (activeRemaining > 0) {
      return NextResponse.json(
        { error: "The active player's clock has not expired.", remainingMs: activeRemaining, game },
        { status: 409 }
      );
    }

    const timeoutResult = game.active_color === "w" ? "Black wins on time" : "White wins on time";
    const { data: timedOut, error: timeoutError } = await admin
      .from("games")
      .update({
        white_time_ms: whiteRemaining,
        black_time_ms: blackRemaining,
        result: timeoutResult,
        updated_at: new Date(now).toISOString(),
      })
      .eq("id", game.id)
      .eq("fen", game.fen)
      .is("result", null)
      .select("*")
      .maybeSingle();

    if (timeoutError || !timedOut) {
      const { data: latestGame } = await admin.from("games").select("*").eq("id", game.id).maybeSingle();
      const { data: latestRoom } = await admin.from("game_rooms").select("*").eq("id", room.id).maybeSingle();
      if (latestGame?.result) return NextResponse.json({ game: latestGame, room: latestRoom, alreadyFinished: true });
      return NextResponse.json({ error: "The game changed while recording the timeout." }, { status: 409 });
    }

    const { data: finishedRoom } = await admin
      .from("game_rooms")
      .update({ status: "finished" })
      .eq("id", room.id)
      .select("*")
      .maybeSingle();

    return NextResponse.json({ game: timedOut, room: finishedRoom || { ...room, status: "finished" } });
  } catch (error) {
    console.error("Multiplayer timeout error:", error);
    return NextResponse.json({ error: "An unexpected error occurred while recording the timeout." }, { status: 500 });
  }
}
