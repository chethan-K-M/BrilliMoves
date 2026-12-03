import { NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { createClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

type ResignBody = { roomId?: string };

export async function POST(request: Request) {
  try {
    const sessionClient = await createClient();
    const { data: authData, error: authError } = await sessionClient.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json({ error: "You must be signed in to resign." }, { status: 401 });
    }

    const body = (await request.json()) as ResignBody;
    if (!body.roomId) return NextResponse.json({ error: "A room ID is required." }, { status: 400 });

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: "The server game service is not configured." }, { status: 503 });
    }

    const admin = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });
    const { data: room, error: roomError } = await admin
      .from("game_rooms").select("id, host_player_id, guest_player_id, status")
      .eq("id", body.roomId).maybeSingle();

    if (roomError || !room) return NextResponse.json({ error: "Game room not found." }, { status: 404 });

    const resigningWhite = authData.user.id === room.host_player_id;
    const resigningBlack = authData.user.id === room.guest_player_id;
    if (!resigningWhite && !resigningBlack) {
      return NextResponse.json({ error: "You are not a player in this room." }, { status: 403 });
    }

    const { data: game, error: gameError } = await admin
      .from("games").select("*").eq("room_id", body.roomId).maybeSingle();
    if (gameError || !game) return NextResponse.json({ error: "Game state could not be loaded." }, { status: 404 });

    if (game.result) {
      const { data: latestRoom } = await admin.from("game_rooms").select("*").eq("id", room.id).maybeSingle();
      return NextResponse.json({ game, room: latestRoom || room, alreadyFinished: true });
    }
    if (room.status !== "active") {
      return NextResponse.json({ error: "Only an active game can be resigned." }, { status: 409 });
    }

    const winner = resigningWhite ? "Black" : "White";
    const result = `${winner} wins by resignation`;
    const { data: finishedGame, error: updateError } = await admin
      .from("games")
      .update({ result, updated_at: new Date().toISOString() })
      .eq("id", game.id).eq("fen", game.fen).is("result", null)
      .select("*").maybeSingle();

    if (updateError || !finishedGame) {
      const { data: latestGame } = await admin.from("games").select("*").eq("id", game.id).maybeSingle();
      const { data: latestRoom } = await admin.from("game_rooms").select("*").eq("id", room.id).maybeSingle();
      if (latestGame?.result) {
        return NextResponse.json({ game: latestGame, room: latestRoom || room, alreadyFinished: true });
      }
      return NextResponse.json({ error: "The game changed while processing resignation. Please try again." }, { status: 409 });
    }

    const { data: finishedRoom } = await admin.from("game_rooms")
      .update({ status: "finished" }).eq("id", room.id).select("*").maybeSingle();

    return NextResponse.json({ game: finishedGame, room: finishedRoom || { ...room, status: "finished" } });
  } catch (error) {
    console.error("Multiplayer resignation error:", error);
    return NextResponse.json({ error: "An unexpected error occurred while resigning." }, { status: 500 });
  }
}
