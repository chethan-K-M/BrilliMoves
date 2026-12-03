import { NextResponse } from "next/server";
import { createClient as createSupabaseAdmin } from "@supabase/supabase-js";
import { Chess } from "chess.js";
import { createClient } from "../../../../lib/supabase/server";

export const dynamic = "force-dynamic";

type MoveBody = {
  roomId?: string;
  from?: string;
  to?: string;
  promotion?: string;
};

export async function POST(request: Request) {
  try {
    const sessionClient = await createClient();
    const { data: authData, error: authError } = await sessionClient.auth.getUser();
    if (authError || !authData.user) {
      return NextResponse.json({ error: "You must be signed in to make a move." }, { status: 401 });
    }

    const body = (await request.json()) as MoveBody;
    if (!body.roomId || !body.from || !body.to) {
      return NextResponse.json({ error: "Room, source square and destination square are required." }, { status: 400 });
    }
    if (!/^[a-h][1-8]$/.test(body.from) || !/^[a-h][1-8]$/.test(body.to)) {
      return NextResponse.json({ error: "Invalid chess square." }, { status: 400 });
    }
    if (body.promotion && !["q", "r", "b", "n"].includes(body.promotion)) {
      return NextResponse.json({ error: "Invalid promotion piece." }, { status: 400 });
    }

    const supabaseUrl = process.env.NEXT_PUBLIC_SUPABASE_URL;
    const serviceRoleKey = process.env.SUPABASE_SERVICE_ROLE_KEY;
    if (!supabaseUrl || !serviceRoleKey) {
      return NextResponse.json({ error: "Server move service is not configured. Add SUPABASE_SERVICE_ROLE_KEY to the server environment." }, { status: 503 });
    }

    const admin = createSupabaseAdmin(supabaseUrl, serviceRoleKey, {
      auth: { autoRefreshToken: false, persistSession: false },
    });

    const { data: room, error: roomError } = await admin
      .from("game_rooms")
      .select("id, host_player_id, guest_player_id, status, initial_time_seconds, increment_seconds")
      .eq("id", body.roomId)
      .maybeSingle();

    if (roomError) {
      console.error("Multiplayer move room lookup failed:", {
        roomId: body.roomId,
        code: roomError.code,
        message: roomError.message,
        details: roomError.details,
        hint: roomError.hint,
      });

      return NextResponse.json(
        { error: "Room lookup failed. Check the server terminal." },
        { status: 500 }
      );
    }

    if (!room) {
      console.error("Multiplayer move room not found for ID:", body.roomId);

      return NextResponse.json(
        { error: "Game room not found." },
        { status: 404 }
      );
    }
    if (authData.user.id !== room.host_player_id && authData.user.id !== room.guest_player_id) {
      return NextResponse.json({ error: "You are not a player in this room." }, { status: 403 });
    }
    if (room.status !== "active") {
      return NextResponse.json({ error: "This game is not active." }, { status: 409 });
    }

    const { data: game, error: gameError } = await admin
      .from("games")
      .select("id, room_id, fen, pgn, moves, white_time_ms, black_time_ms, active_color, last_move_at, result")
      .eq("room_id", body.roomId)
      .maybeSingle();

    if (gameError || !game) {
      return NextResponse.json({ error: "Game state could not be loaded." }, { status: 404 });
    }
    if (game.result) {
      return NextResponse.json({ error: "This game has already finished." }, { status: 409 });
    }

    const playerColor = authData.user.id === room.host_player_id ? "w" : "b";
    if (playerColor !== game.active_color) {
      return NextResponse.json({ error: "It is not your turn." }, { status: 409 });
    }

    const now = Date.now();
    const elapsed = game.last_move_at
      ? Math.max(0, now - new Date(game.last_move_at).getTime())
      : 0;
    const whiteRemaining = Math.max(0, Number(game.white_time_ms) - (game.active_color === "w" ? elapsed : 0));
    const blackRemaining = Math.max(0, Number(game.black_time_ms) - (game.active_color === "b" ? elapsed : 0));

    if (game.active_color === "w" ? whiteRemaining <= 0 : blackRemaining <= 0) {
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
        return NextResponse.json({ error: "The game changed. Refresh and try again." }, { status: 409 });
      }
      await admin.from("game_rooms").update({ status: "finished" }).eq("id", room.id);
      return NextResponse.json({ game: timedOut, error: "Your clock ran out." }, { status: 409 });
    }

    const chess = new Chess();
    if (game.pgn) {
      try {
        chess.loadPgn(game.pgn);
      } catch {
        chess.load(game.fen);
      }
    } else {
      chess.load(game.fen);
    }
    if (chess.fen() !== game.fen) {
      chess.load(game.fen);
    }

    let played;
    try {
      played = chess.move({
        from: body.from,
        to: body.to,
        ...(body.promotion ? { promotion: body.promotion } : {}),
      });
    } catch {
      return NextResponse.json({ error: "That is not a legal chess move." }, { status: 400 });
    }
    if (!played) {
      return NextResponse.json({ error: "That is not a legal chess move." }, { status: 400 });
    }

    const increment = Math.max(0, Number(room.increment_seconds) || 0) * 1000;
    const nextWhite = game.active_color === "w" ? whiteRemaining + increment : whiteRemaining;
    const nextBlack = game.active_color === "b" ? blackRemaining + increment : blackRemaining;
    const nextActive = chess.turn();
    let result: string | null = null;
    if (chess.isCheckmate()) result = game.active_color === "w" ? "White wins by checkmate" : "Black wins by checkmate";
    else if (chess.isStalemate()) result = "Draw by stalemate";
    else if (chess.isThreefoldRepetition()) result = "Draw by threefold repetition";
    else if (chess.isInsufficientMaterial()) result = "Draw by insufficient material";
    else if (chess.isDraw()) result = "Draw";

    const nextGame = {
      fen: chess.fen(),
      pgn: chess.pgn(),
      moves: chess.history(),
      white_time_ms: nextWhite,
      black_time_ms: nextBlack,
      active_color: nextActive,
      last_move_at: new Date(now).toISOString(),
      result,
      updated_at: new Date(now).toISOString(),
    };

    const { data: updated, error: updateError } = await admin
      .from("games")
      .update(nextGame)
      .eq("id", game.id)
      .eq("fen", game.fen)
      .is("result", null)
      .select("*")
      .maybeSingle();

    if (updateError || !updated) {
      const { data: latestGame, error: latestGameError } = await admin
        .from("games")
        .select("*")
        .eq("id", game.id)
        .maybeSingle();

      console.error("Multiplayer move save conflict:", {
        roomId: body.roomId,
        gameId: game.id,
        playerId: authData.user.id,
        from: body.from,
        to: body.to,
        attemptedFen: nextGame.fen,
        expectedPreviousFen: game.fen,
        updateError: updateError ? {
          code: updateError.code,
          message: updateError.message,
          details: updateError.details,
          hint: updateError.hint,
        } : null,
        latestGameError: latestGameError ? {
          code: latestGameError.code,
          message: latestGameError.message,
        } : null,
        latestFen: latestGame?.fen ?? null,
        latestResult: latestGame?.result ?? null,
      });

      return NextResponse.json(
        {
          error: updateError
            ? "The database could not save this move. Check the server terminal for details."
            : "The game state changed while this move was being saved. The latest board has been loaded.",
          game: latestGame || undefined,
          conflict: true,
        },
        { status: 409 }
      );
    }

    if (result) {
      await admin.from("game_rooms").update({ status: "finished" }).eq("id", room.id);
    }

    return NextResponse.json({ game: updated });
  } catch (error) {
    console.error("Multiplayer move error:", error);
    return NextResponse.json({ error: "An unexpected error occurred while saving the move." }, { status: 500 });
  }
}
