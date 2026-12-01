import { NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { createClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

type StartBody = { roomId?: string };

export async function POST(request: Request) {
  try {
    const sessionClient = await createClient();
    const { data: authData, error: authError } = await sessionClient.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json({ error: "You must be signed in to start this game." }, { status: 401 });
    }

    const body = (await request.json()) as StartBody;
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
      .select("*")
      .eq("id", body.roomId)
      .maybeSingle();

    if (roomError || !room) {
      return NextResponse.json({ error: "Game room not found." }, { status: 404 });
    }
    if (authData.user.id !== room.host_player_id && authData.user.id !== room.guest_player_id) {
      return NextResponse.json({ error: "You are not a player in this room." }, { status: 403 });
    }
    if (room.status === "active") {
      const { data: activeGame } = await admin.from("games").select("*").eq("room_id", room.id).maybeSingle();
      return NextResponse.json({ room, game: activeGame });
    }
    if (room.status !== "waiting") {
      return NextResponse.json({ error: "This room cannot be started." }, { status: 409 });
    }
    if (!room.guest_player_id) {
      return NextResponse.json({ error: "Waiting for the second player to join." }, { status: 409 });
    }

    const { data: game, error: gameError } = await admin
      .from("games")
      .select("*")
      .eq("room_id", room.id)
      .maybeSingle();

    if (gameError || !game) {
      return NextResponse.json({ error: "The game state could not be loaded." }, { status: 404 });
    }
    if (game.result) {
      return NextResponse.json({ error: "This game has already finished." }, { status: 409 });
    }

    const startedAt = new Date().toISOString();
    const initialTimeMs = Math.max(1, Number(room.initial_time_seconds) || 1) * 1000;

    const { data: resetGame, error: resetError } = await admin
      .from("games")
      .update({
        white_time_ms: initialTimeMs,
        black_time_ms: initialTimeMs,
        active_color: "w",
        last_move_at: startedAt,
        updated_at: startedAt,
      })
      .eq("id", game.id)
      .eq("fen", game.fen)
      .is("result", null)
      .select("*")
      .maybeSingle();

    if (resetError || !resetGame) {
      return NextResponse.json({ error: "The game changed while starting. Refresh and try again." }, { status: 409 });
    }

    const { data: startedRoom, error: startError } = await admin
      .from("game_rooms")
      .update({ status: "active" })
      .eq("id", room.id)
      .eq("status", "waiting")
      .not("guest_player_id", "is", null)
      .select("*")
      .maybeSingle();

    if (startError) {
      return NextResponse.json({ error: "The room could not be started. Please try again." }, { status: 500 });
    }

    if (!startedRoom) {
      const { data: latestRoom } = await admin.from("game_rooms").select("*").eq("id", room.id).maybeSingle();
      if (latestRoom?.status !== "active") {
        return NextResponse.json({ error: "The room is no longer waiting to start." }, { status: 409 });
      }
      const { data: latestGame } = await admin.from("games").select("*").eq("room_id", room.id).maybeSingle();
      return NextResponse.json({ room: latestRoom, game: latestGame });
    }

    return NextResponse.json({ room: startedRoom, game: resetGame });
  } catch (error) {
    console.error("Multiplayer start error:", error);
    return NextResponse.json({ error: "An unexpected error occurred while starting the game." }, { status: 500 });
  }
}
