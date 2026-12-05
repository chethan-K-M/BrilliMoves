import { NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { createClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

type DrawBody = { roomId?: string; action?: "offer" | "accept" | "decline" };

export async function POST(request: Request) {
  try {
    const sessionClient = await createClient();
    const { data: authData, error: authError } = await sessionClient.auth.getUser();
    if (authError || !authData.user) return NextResponse.json({ error: "You must be signed in to offer or accept a draw." }, { status: 401 });

    const body = (await request.json()) as DrawBody;
    if (!body.roomId || !["offer", "accept", "decline"].includes(body.action || "")) {
      return NextResponse.json({ error: "A room ID and valid draw action are required." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) return NextResponse.json({ error: "The server game service is not configured." }, { status: 503 });

    const admin = createSupabaseAdmin(supabaseUrl, serviceRoleKey, { auth: { autoRefreshToken: false, persistSession: false } });
    const { data: room, error: roomError } = await admin.from("game_rooms")
      .select("id, host_player_id, guest_player_id, status").eq("id", body.roomId).maybeSingle();
    if (roomError || !room) return NextResponse.json({ error: "Game room not found." }, { status: 404 });

    const userId = authData.user.id;
    if (userId !== room.host_player_id && userId !== room.guest_player_id) {
      return NextResponse.json({ error: "You are not a player in this room." }, { status: 403 });
    }
    if (room.status !== "active") return NextResponse.json({ error: "Draw offers are available only during an active game." }, { status: 409 });

    const { data: game, error: gameError } = await admin.from("games")
      .select("*").eq("room_id", body.roomId).maybeSingle();
    if (gameError || !game) return NextResponse.json({ error: "Game state could not be loaded." }, { status: 404 });
    if (game.result) return NextResponse.json({ error: "This game has already finished.", game }, { status: 409 });

    if (body.action === "offer") {
      if (game.draw_offer_by) return NextResponse.json({ error: "A draw offer is already pending." }, { status: 409 });
      const { data: updated, error } = await admin.from("games").update({ draw_offer_by: userId, updated_at: new Date().toISOString() })
        .eq("id", game.id).is("result", null).is("draw_offer_by", null).select("*").maybeSingle();
      if (error || !updated) return NextResponse.json({ error: "The game changed or another draw offer is already pending. Refresh and try again." }, { status: 409 });
      return NextResponse.json({ game: updated });
    }

    if (!game.draw_offer_by) return NextResponse.json({ error: "There is no pending draw offer." }, { status: 409 });
    if (game.draw_offer_by === userId) return NextResponse.json({ error: "You cannot respond to your own draw offer." }, { status: 403 });

    if (body.action === "decline") {
      const { data: updated, error } = await admin.from("games").update({ draw_offer_by: null, updated_at: new Date().toISOString() })
        .eq("id", game.id).eq("draw_offer_by", game.draw_offer_by).is("result", null).select("*").maybeSingle();
      if (error || !updated) return NextResponse.json({ error: "The draw offer changed. Refresh and try again." }, { status: 409 });
      return NextResponse.json({ game: updated });
    }

    const { data: finishedGame, error: finishError } = await admin.from("games")
      .update({ result: "Draw by agreement", draw_offer_by: null, updated_at: new Date().toISOString() })
      .eq("id", game.id).eq("draw_offer_by", game.draw_offer_by).is("result", null).select("*").maybeSingle();
    if (finishError || !finishedGame) {
      const { data: latest } = await admin.from("games").select("*").eq("id", game.id).maybeSingle();
      return NextResponse.json({ error: "The game changed while accepting the draw. Please refresh.", game: latest }, { status: 409 });
    }
    const { data: finishedRoom } = await admin.from("game_rooms").update({ status: "finished" })
      .eq("id", room.id).select("*").maybeSingle();
    return NextResponse.json({ game: finishedGame, room: finishedRoom || { ...room, status: "finished" } });
  } catch (error) {
    console.error("Multiplayer draw offer error:", error);
    return NextResponse.json({ error: "An unexpected error occurred while processing the draw offer." }, { status: 500 });
  }
}
