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
        { error: "The active player's clock has not expired.", remainingMs: activeRemaining },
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
      // A move may have been committed between reading the clock and saving the timeout.
      // Re-read the authoritative state instead of showing a stale "game changed" error.
      const { data: latestGame } = await admin
        .from("games")
        .select("*")
        .eq("id", game.id)
        .maybeSingle();
      const { data: latestRoom } = await admin
        .from("game_rooms")
        .select("*")
        .eq("id", room.id)
        .maybeSingle();

      if (!latestGame) {
        return NextResponse.json({ error: "The latest game state could not be loaded." }, { status: 500 });
      }
      if (latestGame.result) {
        if (latestRoom?.status === "active") {
          await admin.from("game_rooms").update({ status: "finished" }).eq("id", room.id);
        }
        return NextResponse.json({ game: latestGame, room: latestRoom, alreadyFinished: true });
      }

      const latestNow = Date.now();
      const latestElapsed = latestGame.last_move_at
        ? Math.max(0, latestNow - new Date(latestGame.last_move_at).getTime())
        : 0;
      const latestWhiteRemaining = Math.max(
        0,
        Number(latestGame.white_time_ms) - (latestGame.active_color === "w" ? latestElapsed : 0)
      );
      const latestBlackRemaining = Math.max(
        0,
        Number(latestGame.black_time_ms) - (latestGame.active_color === "b" ? latestElapsed : 0)
      );
      const latestActiveRemaining =
        latestGame.active_color === "w" ? latestWhiteRemaining : latestBlackRemaining;

      // The opponent's move may have just started their clock. Ask the client to
      // retry when that clock reaches zero rather than treating the race as an error.
      if (latestActiveRemaining > 0) {
        return NextResponse.json(
          { game: latestGame, room: latestRoom, remainingMs: latestActiveRemaining, retry: true },
          { status: 409 }
        );
      }

      const latestTimeoutResult =
        latestGame.active_color === "w" ? "Black wins on time" : "White wins on time";
      const { data: retriedTimeout, error: retryError } = await admin
        .from("games")
        .update({
          white_time_ms: latestWhiteRemaining,
          black_time_ms: latestBlackRemaining,
          result: latestTimeoutResult,
          updated_at: new Date(latestNow).toISOString(),
        })
        .eq("id", latestGame.id)
        .eq("fen", latestGame.fen)
        .is("result", null)
        .select("*")
        .maybeSingle();

      if (retryError || !retriedTimeout) {
        const { data: finalGame } = await admin
          .from("games")
          .select("*")
          .eq("id", game.id)
          .maybeSingle();
        const { data: finalRoom } = await admin
          .from("game_rooms")
          .select("*")
          .eq("id", room.id)
          .maybeSingle();
        if (finalGame?.result) {
          return NextResponse.json({ game: finalGame, room: finalRoom, alreadyFinished: true });
        }
        return NextResponse.json(
          { error: "The timeout could not be confirmed. The latest board has been refreshed.", game: finalGame || undefined, room: finalRoom || undefined },
          { status: 409 }
        );
      }

      const { data: retryFinishedRoom } = await admin
        .from("game_rooms")
        .update({ status: "finished" })
        .eq("id", room.id)
        .select("*")
        .maybeSingle();
      return NextResponse.json({
        game: retriedTimeout,
        room: retryFinishedRoom || { ...room, status: "finished" },
      });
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
